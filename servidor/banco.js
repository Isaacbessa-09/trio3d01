import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { criarBancoInicial } from "./semente.js";

// Camada de dados. Duas formas, com as mesmas funções ler() e alterar():
// - Postgres (Neon): quando DATABASE_URL existe. É o que roda na Vercel.
// - Arquivo JSON em /dados: quando não tem DATABASE_URL (rodando no computador).

export const PASTA_DADOS = path.join(process.cwd(), "dados");
const ARQUIVO = path.join(PASTA_DADOS, "banco.json");

export const usaPostgres = () => Boolean(process.env.DATABASE_URL);

/** Coleções do banco e o campo que identifica cada linha. */
export const COLECOES = {
  categorias: "id",
  produtos: "id",
  clientes: "telefone",
  pedidos: "id",
  orcamentos: "id",
  movimentos: "id",
  precificacoes: "id",
  usuarios: "id",
  links: "id",
};

/** Banco antigo (de antes de uma coleção existir) ganha a lista vazia. */
function completar(banco) {
  for (const nome of Object.keys(COLECOES)) banco[nome] ??= [];
  return banco;
}

const g = globalThis;

// ---------------------------------------------------------------------------
// Postgres (Neon)
// ---------------------------------------------------------------------------

function conexao() {
  // prepare:false porque a conexão com pooler do Neon (-pooler no endereço) roda em modo transação
  g.__trio3dSql ??= postgres(process.env.DATABASE_URL, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 15, onnotice: () => {} });
  return g.__trio3dSql;
}

const doJson = (v) => (typeof v === "string" ? JSON.parse(v) : v);

/** Cria as tabelas que faltam (ex.: usuarios e links, que vieram depois). Roda uma vez por processo. */
function garantirTabelas(sql) {
  g.__trio3dTabelas ??= (async () => {
    // banco novo e vazio: cria tudo sozinho (não precisa rodar o schema.sql)
    await sql.unsafe(`create table if not exists config (id int primary key check (id = 1), dados jsonb not null, atualizado_em timestamptz not null default now())`);
    for (const nome of Object.keys(COLECOES))
      await sql.unsafe(`create table if not exists "${nome}" (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now())`);
  })().catch((e) => {
    g.__trio3dTabelas = null;
    throw e;
  });
  return g.__trio3dTabelas;
}

async function carregarPg(sql) {
  const [cfg] = await sql`select dados from config where id = 1`;
  if (!cfg) return null;
  const banco = { ...doJson(cfg.dados) };
  for (const nome of Object.keys(COLECOES)) {
    const linhas = await sql`select dados from ${sql(nome)}`;
    banco[nome] = linhas.map((l) => doJson(l.dados));
  }
  banco.precificacoes.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  banco.categorias.sort((a, b) => a.ordem - b.ordem);
  return banco;
}

async function gravarPg(sql, antes, depois) {
  const cfgAntes = antes ? JSON.stringify({ config: antes.config, contadores: antes.contadores, versao: antes.versao }) : "";
  const cfgDepois = JSON.stringify({ config: depois.config, contadores: depois.contadores, versao: depois.versao });
  if (cfgAntes !== cfgDepois)
    await sql`insert into config (id, dados) values (1, ${cfgDepois}::jsonb)
              on conflict (id) do update set dados = excluded.dados, atualizado_em = now()`;

  for (const nome of Object.keys(COLECOES)) {
    const chave = COLECOES[nome];
    const velhos = new Map((antes?.[nome] ?? []).map((x) => [String(x[chave]), JSON.stringify(x)]));
    const novos = new Map(depois[nome].map((x) => [String(x[chave]), JSON.stringify(x)]));
    for (const [id, json] of novos) {
      if (velhos.get(id) === json) continue;
      await sql`insert into ${sql(nome)} (id, dados) values (${id}, ${json}::jsonb)
                on conflict (id) do update set dados = excluded.dados, atualizado_em = now()`;
    }
    const removidos = [...velhos.keys()].filter((id) => !novos.has(id));
    if (removidos.length) await sql`delete from ${sql(nome)} where id = any(${removidos}::text[])`;
  }
}

async function lerPg() {
  await garantirTabelas(conexao());
  const banco = await carregarPg(conexao());
  if (banco) return banco;
  await alterarPg((b) => b);
  return lerPg();
}

async function alterarPg(fn) {
  await garantirTabelas(conexao());
  return conexao().begin(async (tx) => {
    // trava global: uma alteração por vez, mesmo com várias funções da Vercel rodando juntas
    await tx`select pg_advisory_xact_lock(733003)`;
    const antes = await carregarPg(tx);
    const copia = completar(antes ? structuredClone(antes) : criarBancoInicial());
    const resultado = await fn(copia);
    await gravarPg(tx, antes, copia);
    return resultado;
  });
}

// ---------------------------------------------------------------------------
// Arquivo JSON (no computador)
// ---------------------------------------------------------------------------

const estado = (g.__trio3dArquivo ??= { cache: null, fila: Promise.resolve() });

async function carregarArquivo() {
  if (estado.cache) return estado.cache;
  try {
    estado.cache = completar(JSON.parse(await fs.readFile(ARQUIVO, "utf8")));
  } catch {
    estado.cache = criarBancoInicial();
    await gravarArquivo(estado.cache);
  }
  return estado.cache;
}

async function gravarArquivo(banco) {
  await fs.mkdir(PASTA_DADOS, { recursive: true });
  const tmp = `${ARQUIVO}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(banco, null, 1), "utf8");
  await fs.rename(tmp, ARQUIVO);
}

// ---------------------------------------------------------------------------
// API usada pelo resto do sistema
// ---------------------------------------------------------------------------

/** Lê o banco inteiro (cópia). */
export async function ler() {
  if (usaPostgres()) return lerPg();
  await estado.fila;
  return structuredClone(await carregarArquivo());
}

/** Altera o banco: uma alteração por vez, tudo ou nada. */
export function alterar(fn) {
  if (usaPostgres()) return alterarPg(fn);
  const tarefa = estado.fila.then(async () => {
    const copia = structuredClone(await carregarArquivo());
    const resultado = await fn(copia);
    await gravarArquivo(copia);
    estado.cache = copia;
    return resultado;
  });
  estado.fila = tarefa.catch(() => undefined);
  return tarefa;
}

/**
 * Segredo que assina o login, gerado uma vez e guardado (tabela "segredos" no Neon ou dados/segredo.txt no PC).
 * Nunca sai do servidor: não faz parte do banco que o painel recebe.
 */
export async function segredoDoSite() {
  const novo = randomBytes(32).toString("base64url");
  if (usaPostgres()) {
    const sql = conexao();
    await sql.unsafe(`create table if not exists segredos (id text primary key, valor text not null)`);
    await sql`insert into segredos (id, valor) values ('sessao', ${novo}) on conflict (id) do nothing`;
    const [l] = await sql`select valor from segredos where id = 'sessao'`;
    return l.valor;
  }
  const arquivo = path.join(PASTA_DADOS, "segredo.txt");
  try {
    const s = (await fs.readFile(arquivo, "utf8")).trim();
    if (s.length >= 16) return s;
  } catch {
    /* ainda não existe */
  }
  await fs.mkdir(PASTA_DADOS, { recursive: true });
  await fs.writeFile(arquivo, novo, "utf8");
  return novo;
}

export const novoId = () => randomUUID().replace(/-/g, "").slice(0, 12);

export { completar };

/** Produto sem os campos internos (custo, preço de lojista, fotos de ângulos…). */
export function paraPublico(p) {
  // eslint-disable-next-line no-unused-vars
  const { custo, precoLojista, fotosAngulos, modeloTarefa, modeloErro, ...resto } = p;
  return resto;
}
