// Cria as tabelas no Postgres (Neon) e copia os dados atuais (dados/banco.json + dados/uploads) para lá.
// Uso: npm run migrar (lê .env.vercel). Ou: node --env-file=.env.local scripts/migrar-banco.mjs
// Pode rodar de novo: só atualiza o que mudou.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { put } from "@vercel/blob";

const { DATABASE_URL, BLOB_READ_WRITE_TOKEN } = process.env;
const faltando = Object.entries({ DATABASE_URL, BLOB_READ_WRITE_TOKEN }).filter(([, v]) => !v).map(([k]) => k);
if (faltando.length) {
  console.error(`Faltam no .env.local: ${faltando.join(", ")}`);
  process.exit(1);
}

const sql = postgres(DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", glb: "model/gltf-binary" };

try {
  console.log("1/3 Criando tabelas…");
  await sql.unsafe(readFileSync(path.join("banco", "schema.sql"), "utf8"));

  const arquivoBanco = path.join("dados", "banco.json");
  if (!existsSync(arquivoBanco)) {
    console.log("Sem dados/banco.json: o banco será criado com os dados iniciais no primeiro acesso ao site.");
  } else {
    let texto = readFileSync(arquivoBanco, "utf8");

    console.log("2/3 Enviando arquivos para o Vercel Blob…");
    const pasta = path.join("dados", "uploads");
    const nomes = existsSync(pasta) ? readdirSync(pasta) : [];
    let enviados = 0;
    for (const nome of nomes) {
      if (!texto.includes(`"/arquivos/${nome}"`)) continue; // arquivo que nenhum registro usa
      const ext = nome.split(".").pop();
      const blob = await put(`arquivos/${nome}`, readFileSync(path.join(pasta, nome)), {
        access: "public", contentType: MIME[ext], addRandomSuffix: false, allowOverwrite: true,
      });
      texto = texto.replaceAll(`"/arquivos/${nome}"`, `"${blob.url}"`);
      enviados++;
      console.log(`   ✓ ${nome}`);
    }
    if (!enviados) console.log("   (nenhum arquivo)");

    console.log("3/3 Copiando registros…");
    const banco = JSON.parse(texto);
    const colecoes = { categorias: "id", produtos: "id", clientes: "telefone", pedidos: "id", orcamentos: "id", movimentos: "id", precificacoes: "id" };
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(733003)`;
      const cfg = JSON.stringify({ config: banco.config, contadores: banco.contadores, versao: banco.versao });
      await tx`insert into config (id, dados) values (1, ${cfg}::jsonb) on conflict (id) do update set dados = excluded.dados, atualizado_em = now()`;
      for (const [nome, chave] of Object.entries(colecoes)) {
        for (const item of banco[nome] ?? []) {
          await tx`insert into ${tx(nome)} (id, dados) values (${String(item[chave])}, ${JSON.stringify(item)}::jsonb)
                   on conflict (id) do update set dados = excluded.dados, atualizado_em = now()`;
        }
        console.log(`   ✓ ${nome}: ${(banco[nome] ?? []).length}`);
      }
    });
  }
  console.log("Pronto! Dados no banco.");
} catch (e) {
  console.error("Erro:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
