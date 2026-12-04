// Função do painel administrativo. Tudo aqui exige login, menos entrar / esqueci a senha / primeiro acesso.
// GET  /api/admin?acao=dados      → banco inteiro para o painel (sem hashes de senha)
// GET  /api/admin?acao=novidades  → pedidos e orçamentos ainda não vistos (alertas)
// POST /api/admin {acao, ...}     → alterações (produtos, pedidos, financeiro, precificação, usuários, links…)
// POST /api/admin (multipart)     → envio de arquivo quando o site roda no computador (sem Vercel Blob)

import { randomBytes } from "node:crypto";
import { alterar, ler, novoId } from "../servidor/banco.js";
import { PASTA_BLOB, arquivosDoForm, ehUrlNossa, extensaoPermitida, salvarArquivo, usaStorage } from "../servidor/arquivos.js";
import {
  DONO_INICIAL,
  conferirHash,
  cookieSair,
  cookieSessao,
  credenciaisDeEmergencia,
  prepararSessao,
  gerarHash,
  hashToken,
  novoToken,
  usuarioDaSessao,
  validarSenhaNova,
} from "../servidor/auth.js";
import { consultarGeracao3d, iaDisponivel, iniciarGeracao3d } from "../servidor/ia3d.js";
import { corpoJson, erro, json, origem } from "../servidor/http.js";
import { calcularPreco } from "../public/js/comum/precificacao.js";
import { NOMES_STATUS_PEDIDO, dataCurta, moeda, slugificar } from "../public/js/comum/formato.js";
import { normalizarTelefone, validarCelular } from "../public/js/comum/telefone.js";
import { ORIGENS_PEDIDO, STATUS_ORCAMENTO, STATUS_PEDIDO } from "../public/js/comum/tipos.js";

const SEM_SESSAO = "Sessão expirada. Entre de novo no painel.";
const SO_DONO = "Só o dono pode fazer isso.";
const VALIDADE_LINK_ACESSO = 7 * 24 * 3600 * 1000;

/** Garante que o dono existe (primeira vez que o painel roda). Devolve o banco atualizado. */
async function comDono(b) {
  const dono = b.usuarios.find((u) => u.papel === "dono");
  // senha de uma versão antiga (não foi o dono que criou): apaga uma vez, para ele criar a dele no primeiro acesso
  const senhaAntiga = dono?.senhaHash && !dono.senhaPropria;
  if (dono && !senhaAntiga) return b;
  await alterar((x) => {
    const d = x.usuarios.find((u) => u.papel === "dono");
    if (!d) x.usuarios.push({ ...DONO_INICIAL, ativo: true, versao: 1, convite: null, pedidoSenha: null, criadoEm: new Date().toISOString() });
    else if (d.senhaHash && !d.senhaPropria) Object.assign(d, { senhaHash: null, versao: (d.versao ?? 1) + 1 });
  });
  return ler();
}

/** Usuário como o painel vê: sem hash de senha nem código de convite. Pedido de senha só aparece para o dono. */
function usuarioPublico(u, eu) {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    papel: u.papel,
    ativo: u.ativo,
    temSenha: Boolean(u.senhaHash),
    acessoPendente: u.convite && Date.parse(u.convite.expira) > Date.now() ? { tipo: u.convite.tipo, expira: u.convite.expira } : null,
    pedidoSenha: eu.papel === "dono" ? (u.pedidoSenha ?? null) : null,
    ultimoAcesso: u.ultimoAcesso ?? null,
  };
}

export async function GET(request) {
  const acao = new URL(request.url).searchParams.get("acao");
  try {
    await prepararSessao();
    const b = await comDono(await ler());
    const eu = usuarioDaSessao(request, b);
    if (!eu) return erro(SEM_SESSAO, 401);
    if (acao === "novidades")
      return json({
        pedidos: b.pedidos.filter((p) => !p.visto).map((p) => ({ id: p.id, numero: p.numero, nome: p.clienteNome, total: p.total, criadoEm: p.criadoEm })),
        orcamentos: b.orcamentos
          .filter((o) => !o.visto)
          .map((o) => ({ id: o.id, numero: o.numero, nome: o.nome, descricao: o.descricao.slice(0, 80), criadoEm: o.criadoEm })),
        pedidosSenha: eu.papel === "dono" ? b.usuarios.filter((u) => u.pedidoSenha).length : 0,
      });
    const banco = { ...b, usuarios: b.usuarios.map((u) => usuarioPublico(u, eu)) };
    return json({ banco, eu: { id: eu.id, nome: eu.nome, email: eu.email, papel: eu.papel }, iaAtiva: iaDisponivel(), envioDireto: usaStorage() });
  } catch (e) {
    console.error(e);
    return erro("Não consegui ler o banco de dados.", 500);
  }
}

export async function POST(request) {
  try {
    await prepararSessao();
    const tipo = request.headers.get("content-type") ?? "";

    if (tipo.includes("multipart/form-data")) {
      if (!usuarioDaSessao(request, await ler())) return erro(SEM_SESSAO, 401);
      const f = arquivosDoForm(await request.formData(), "arquivo")[0];
      if (!f) return erro("Arquivo vazio.");
      return json({ ok: true, url: await salvarArquivo(f, f.name.toLowerCase().endsWith(".glb") ? "modelo" : "imagem") });
    }

    const d = await corpoJson(request);
    if (PUBLICAS[d.acao]) return await PUBLICAS[d.acao](d, request);

    const b = await ler();
    const eu = usuarioDaSessao(request, b);
    if (!eu) return erro(SEM_SESSAO, 401);
    const fn = ACOES[d.acao];
    if (!fn) return erro("Ação desconhecida.");
    if (fn.soDono && eu.papel !== "dono") return erro(SO_DONO, 403);
    const { cookie, ...r } = (await fn(d, request, { id: eu.id, nome: eu.nome, papel: eu.papel })) ?? {};
    return json({ ok: true, ...r }, 200, cookie ? { "Set-Cookie": cookie } : {});
  } catch (e) {
    console.error(e);
    return erro(e instanceof Error ? e.message : "Algo deu errado.");
  }
}

// ---------------------------------------------------------------------------
// Sem login: entrar, sair, esqueci a senha e primeiro acesso
// ---------------------------------------------------------------------------

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const emailLimpo = (v) => String(v ?? "").trim().toLowerCase().slice(0, 120);

const PUBLICAS = {
  async entrar(d, request) {
    const b = await comDono(await ler());
    const email = emailLimpo(d.email ?? d.usuario);
    let u = b.usuarios.find((x) => x.email === email && x.ativo);
    // conta sem senha: o dono cria a dele aqui mesmo; sócio usa o link que o dono mandou
    if (u && !u.senhaHash) {
      if (u.papel === "dono") return json({ ok: false, primeiroAcesso: true, nome: u.nome });
      return erro("Você ainda não criou sua senha. Abra o link de primeiro acesso que o dono te mandou.", 401);
    }
    let ok = u ? conferirHash(d.senha, u.senhaHash) : (conferirHash(d.senha, ""), false);
    // login antigo (variáveis ADMIN_USUARIO / ADMIN_SENHA) entra como dono: serve de emergência
    if (!ok && credenciaisDeEmergencia(email, d.senha)) {
      u = b.usuarios.find((x) => x.papel === "dono");
      ok = Boolean(u);
    }
    if (!ok) {
      await esperar(500);
      return erro("E-mail ou senha incorretos.", 401);
    }
    await alterar((x) => {
      const y = x.usuarios.find((z) => z.id === u.id);
      if (y) y.ultimoAcesso = new Date().toISOString();
    });
    return json({ ok: true }, 200, { "Set-Cookie": cookieSessao(request, u) });
  },

  /** Primeiro acesso do dono: o e-mail dele já está cadastrado, sem senha. Ele cria a senha e já entra. */
  async primeiroAcesso(d, request) {
    const problema = validarSenhaNova(d.senha);
    if (problema) return erro(problema);
    const email = emailLimpo(d.email);
    const hash = gerarHash(d.senha);
    const u = await alterar((b) => {
      const x = b.usuarios.find((y) => y.email === email && y.ativo && y.papel === "dono");
      if (!x || x.senhaHash) throw new Error("Essa conta já tem senha. Volte e entre normalmente.");
      Object.assign(x, { senhaHash: hash, senhaPropria: true, convite: null, pedidoSenha: null, versao: (x.versao ?? 1) + 1, ultimoAcesso: new Date().toISOString() });
      return { ...x };
    });
    return json({ ok: true }, 200, { "Set-Cookie": cookieSessao(request, u) });
  },

  async sair(d, request) {
    return json({ ok: true }, 200, { "Set-Cookie": cookieSair(request) });
  },

  /** Registra o pedido; só o dono vê e gera o link para a pessoa criar uma senha nova. */
  async esqueciSenha(d) {
    const email = emailLimpo(d.email);
    await alterar((b) => {
      const u = b.usuarios.find((x) => x.email === email && x.ativo);
      if (u && u.papel !== "dono") u.pedidoSenha = new Date().toISOString();
    });
    await esperar(300);
    // mesma resposta sempre, para não mostrar quais e-mails existem
    return json({ ok: true });
  },

  /** Dados do link de primeiro acesso / nova senha (para mostrar o nome na página). */
  async verAcesso(d) {
    const b = await ler();
    const u = acharPorToken(b, d.token);
    if (!u) return erro("Esse link não vale mais. Peça um novo para o dono.", 404);
    return json({ ok: true, nome: u.nome, email: u.email, tipo: u.convite.tipo });
  },

  async definirSenha(d, request) {
    const problema = validarSenhaNova(d.senha);
    if (problema) return erro(problema);
    const hash = gerarHash(d.senha);
    const u = await alterar((b) => {
      const x = acharPorToken(b, d.token);
      if (!x) throw new Error("Esse link não vale mais. Peça um novo para o dono.");
      Object.assign(x, { senhaHash: hash, senhaPropria: true, convite: null, pedidoSenha: null, versao: (x.versao ?? 1) + 1, ultimoAcesso: new Date().toISOString() });
      return { ...x };
    });
    return json({ ok: true }, 200, { "Set-Cookie": cookieSessao(request, u) });
  },
};

function acharPorToken(b, token) {
  if (!token || typeof token !== "string") return null;
  const h = hashToken(token);
  return b.usuarios.find((u) => u.ativo && u.convite?.hash === h && Date.parse(u.convite.expira) > Date.now()) ?? null;
}

// ---------------------------------------------------------------------------

const txt = (v, max = 300) => String(v ?? "").trim().slice(0, max);
const num = (v) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const r2 = (x) => Math.round(x * 100) / 100;

const ACOES = {
  // ---------- Produtos ----------
  async salvarProduto(d) {
    const nome = txt(d.nome, 90);
    if (nome.length < 2) throw new Error("Dê um nome ao produto.");
    const preco = num(d.preco);
    if (preco <= 0) throw new Error("Informe o preço de venda.");
    // os arquivos já foram enviados pelo navegador; aqui chegam só os endereços
    const urls = (lista) => (Array.isArray(lista) ? lista.filter(ehUrlNossa) : []);
    const modelo = ehUrlNossa(d.modeloUrl) && d.modeloUrl.endsWith(".glb") ? d.modeloUrl : null;

    const dados = {
      nome,
      categoriaId: txt(d.categoriaId, 40),
      resumo: txt(d.resumo, 160),
      descricao: txt(d.descricao, 2000),
      preco,
      // preço "de" (riscado): só vale se for maior que o preço de venda
      precoDe: num(d.precoDe) > preco ? r2(num(d.precoDe)) : 0,
      personalizavel: Boolean(d.personalizavel),
      precoLojista: num(d.precoLojista),
      custo: num(d.custo),
      dimensoes: { largura: num(d.largura), altura: num(d.altura), profundidade: num(d.profundidade) },
      material: txt(d.material, 40),
      cores: txt(d.cores, 300).split(",").map((c) => c.trim()).filter(Boolean),
      prazoDias: Math.max(0, Math.round(num(d.prazoDias))),
      destaque: Boolean(d.destaque),
      ativo: Boolean(d.ativo),
    };

    const id = await alterar((banco) => {
      let p = banco.produtos.find((x) => x.id === d.id);
      if (!p) {
        let slug = slugificar(nome) || novoId();
        while (banco.produtos.some((x) => x.slug === slug)) slug = `${slug}-${novoId().slice(0, 4)}`;
        p = { id: novoId(), slug, imagens: [], fotosAngulos: [], modelo3d: "", modeloStatus: "nenhum", modeloTarefa: "", modeloErro: "", criadoEm: new Date().toISOString(), ...dados };
        banco.produtos.push(p);
      }
      Object.assign(p, dados);
      p.imagens = urls(d.imagens);
      p.fotosAngulos = urls(d.fotosAngulos);
      if (modelo) Object.assign(p, { modelo3d: modelo, modeloStatus: "pronto", modeloErro: "" });
      else if (d.removerModelo) Object.assign(p, { modelo3d: "", modeloStatus: "nenhum" });
      return p.id;
    });
    return { id };
  },

  async excluirProduto(d) {
    await alterar((b) => {
      b.produtos = b.produtos.filter((p) => p.id !== d.id);
    });
  },

  async alternarProduto(d) {
    if (!["ativo", "destaque"].includes(d.campo)) throw new Error("Campo inválido.");
    await alterar((b) => {
      const p = b.produtos.find((x) => x.id === d.id);
      if (p) p[d.campo] = !p[d.campo];
    });
  },

  /** Diz ao navegador como enviar um arquivo: direto ao Vercel Blob ou para cá (no computador). */
  async prepararEnvio(d) {
    const ext = txt(d.ext, 5);
    if (!extensaoPermitida(ext, "imagem") && !extensaoPermitida(ext, "modelo")) throw new Error("Formato não aceito.");
    if (!usaStorage()) return { modo: "local" };
    return { modo: "blob", caminho: `${PASTA_BLOB}/${novoId()}.${ext}` };
  },

  async salvarCapa(d) {
    if (!ehUrlNossa(d.url)) throw new Error("Capa inválida.");
    await alterar((b) => {
      const p = b.produtos.find((x) => x.id === d.id);
      if (p) p.imagens = [d.url, ...p.imagens];
    });
    return { url: d.url };
  },

  async gerarModeloIA(d, request) {
    if (!iaDisponivel()) throw new Error("A geração com IA ainda não está ligada. Coloque a chave MESHY_API_KEY nas variáveis do projeto.");
    const p = (await ler()).produtos.find((x) => x.id === d.id);
    if (!p) throw new Error("Produto não encontrado.");
    const tarefa = await iniciarGeracao3d(p.fotosAngulos.length ? p.fotosAngulos : p.imagens, origem(request));
    await alterar((b) => {
      const x = b.produtos.find((y) => y.id === d.id);
      if (x) Object.assign(x, { modeloStatus: "gerando", modeloTarefa: tarefa, modeloErro: "" });
    });
  },

  async consultarModeloIA(d) {
    const p = (await ler()).produtos.find((x) => x.id === d.id);
    if (!p || !p.modeloTarefa) throw new Error("Nenhuma geração em andamento.");
    const s = await consultarGeracao3d(p.modeloTarefa);
    if (s.estado === "gerando") return { estado: "gerando", progresso: s.progresso };
    await alterar((b) => {
      const x = b.produtos.find((y) => y.id === d.id);
      if (!x) return;
      if (s.estado === "pronto") Object.assign(x, { modelo3d: s.url, modeloStatus: "pronto", modeloErro: "" });
      else Object.assign(x, { modeloStatus: "erro", modeloErro: s.mensagem });
    });
    return { estado: s.estado, progresso: 100 };
  },

  // ---------- Pedidos e orçamentos ----------
  async mudarStatusPedido(d, _r, eu) {
    if (!STATUS_PEDIDO.includes(d.status)) throw new Error("Situação inválida.");
    await alterar((b) => {
      const p = b.pedidos.find((x) => x.id === d.id);
      if (!p || p.status === d.status) return;
      anotar(p, eu, `Situação: ${NOMES_STATUS_PEDIDO[p.status]} → ${NOMES_STATUS_PEDIDO[d.status]}`);
      Object.assign(p, { status: d.status, visto: true, atualizadoEm: new Date().toISOString() });
    });
  },

  /** "Cliente de": de qual sócio é esse cliente (vale também para pedidos do site). */
  async definirClienteDe(d, _r, eu) {
    await alterar((b) => {
      const p = b.pedidos.find((x) => x.id === d.id);
      if (!p) throw new Error("Pedido não encontrado.");
      const novo = pessoa(b, d.clienteDe);
      if ((p.clienteDe?.id ?? "") === (novo?.id ?? "")) return;
      anotar(p, eu, `Cliente de: ${p.clienteDe?.nome ?? "ninguém"} → ${novo?.nome ?? "ninguém"}`);
      p.clienteDe = novo;
      p.atualizadoEm = new Date().toISOString();
    });
  },

  async marcarVistos(d) {
    if (!["pedidos", "orcamentos"].includes(d.tipo)) throw new Error("Tipo inválido.");
    const ids = Array.isArray(d.ids) ? d.ids : [];
    await alterar((b) => {
      for (const x of b[d.tipo]) if (ids.includes(x.id)) x.visto = true;
    });
  },

  async excluirPedido(d) {
    await alterar((b) => {
      b.pedidos = b.pedidos.filter((p) => p.id !== d.id);
    });
  },

  async atualizarOrcamento(d) {
    if (!STATUS_ORCAMENTO.includes(d.status)) throw new Error("Situação inválida.");
    const valor = d.valor == null || d.valor === "" ? null : num(d.valor);
    await alterar((b) => {
      const o = b.orcamentos.find((x) => x.id === d.id);
      if (o) Object.assign(o, { status: d.status, valor, visto: true });
    });
  },

  async excluirOrcamento(d) {
    await alterar((b) => {
      b.orcamentos = b.orcamentos.filter((o) => o.id !== d.id);
    });
  },

  // ---------- Clientes ----------
  async salvarCliente(d) {
    const tel = normalizarTelefone(String(d.telefone ?? ""));
    await alterar((b) => {
      const c = b.clientes.find((x) => x.telefone === tel);
      if (c) Object.assign(c, { nome: txt(d.nome, 80) || c.nome, anotacoes: String(d.anotacoes ?? "").slice(0, 2000), atualizadoEm: new Date().toISOString() });
    });
  },

  // ---------- Financeiro ----------
  async salvarMovimento(d) {
    if (!["entrada", "despesa", "investimento"].includes(d.tipo)) throw new Error("Tipo inválido.");
    const valor = num(d.valor);
    if (!(valor > 0)) throw new Error("Informe um valor maior que zero.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.data))) throw new Error("Data inválida.");
    await alterar((b) => {
      b.movimentos.push({ id: novoId(), tipo: d.tipo, descricao: txt(d.descricao, 140) || "Sem descrição", valor, data: d.data, criadoEm: new Date().toISOString() });
    });
  },

  /** Pedido que não veio pelo site (Instagram, WhatsApp, conhecido, feira…). */
  async lancarPedido(d, _r, eu) {
    return alterar((b) => {
      const dados = montarPedido(b, d);
      salvarClienteDoPedido(b, dados);
      b.contadores.pedido += 1;
      const numero = b.contadores.pedido;
      const agora = new Date().toISOString();
      b.pedidos.push({
        id: novoId(),
        numero,
        ...dados,
        endereco: dados.endereco ?? b.clientes.find((c) => c.telefone === dados.clienteTelefone)?.endereco ?? null,
        manual: true,
        visto: true,
        lancadoPor: { id: eu.id, nome: eu.nome },
        historico: [{ quando: agora, por: eu.nome, texto: `Pedido lançado (${moeda(dados.total)})` }],
        atualizadoEm: agora,
      });
      return { numero };
    });
  },

  /** Edita qualquer pedido (data, itens, cliente, situação, cliente de…). Cada mudança vai para o histórico. */
  async editarPedido(d, _r, eu) {
    return alterar((b) => {
      const p = b.pedidos.find((x) => x.id === d.id);
      if (!p) throw new Error("Pedido não encontrado.");
      const novo = montarPedido(b, d, p);
      const mudancas = diferencas(p, novo);
      if (!mudancas.length) return { numero: p.numero, mudou: false };
      salvarClienteDoPedido(b, novo);
      const agora = new Date().toISOString();
      anotar(p, eu, mudancas.join(" · "));
      Object.assign(p, novo, { endereco: novo.endereco ?? p.endereco ?? null, visto: true, atualizadoEm: agora });
      return { numero: p.numero, mudou: true };
    });
  },

  async excluirMovimento(d) {
    await alterar((b) => {
      b.movimentos = b.movimentos.filter((m) => m.id !== d.id);
    });
  },

  // ---------- Precificação ----------
  async salvarValoresFixos(d) {
    const v = d.fixos ?? {};
    const limpo = {
      potenciaW: Math.max(0, num(v.potenciaW)),
      tarifaKwh: Math.max(0, num(v.tarifaKwh)),
      valorImpressora: Math.max(0, num(v.valorImpressora)),
      vidaUtilHoras: Math.max(0, num(v.vidaUtilHoras)),
      taxaFalha: Math.min(100, Math.max(0, num(v.taxaFalha))),
      fatorLojista: Math.min(100, Math.max(0, num(v.fatorLojista))),
    };
    await alterar((b) => {
      b.config.valoresFixos = limpo;
    });
  },

  /**
   * Salva uma precificação. Pode ter várias peças (ex.: um pedido inteiro de 3 peças): d.itens = [entradas, …].
   * Com uma peça só, d.entradas também funciona (e pode aplicar o preço num produto).
   */
  async salvarPrecificacao(d, _r, eu) {
    const tipo = d.tipo === "orcamento" ? "orcamento" : "produto";
    const lista = Array.isArray(d.itens) && d.itens.length ? d.itens.slice(0, 30) : [d.entradas ?? {}];
    const todas = lista.map(limparEntradas);
    todas.forEach((e) => {
      if (!e.nome) throw new Error("Dê um nome para cada peça.");
    });
    await alterar((b) => {
      const fixos = b.config.valoresFixos;
      const itens = todas.map((entradas) => ({ entradas, resultado: calcularPreco(entradas, fixos) }));
      const um = itens.length === 1;
      b.precificacoes.unshift({
        id: novoId(),
        tipo,
        nome: um ? itens[0].entradas.nome : txt(d.nome, 120) || `${itens.length} peças`,
        // uma peça: mesmo formato de antes (entradas + resultado); várias: lista em "itens"
        ...(um ? { entradas: itens[0].entradas, resultado: itens[0].resultado } : { itens }),
        fixos,
        produtoId: tipo === "produto" && um ? txt(d.produtoId, 40) : "",
        clienteNome: txt(d.clienteNome, 80),
        clienteTelefone: normalizarTelefone(String(d.clienteTelefone ?? "")),
        criadoPor: { id: eu.id, nome: eu.nome },
        criadoEm: new Date().toISOString(),
      });
      if (um && tipo === "produto" && d.aplicarNoProduto && d.produtoId) {
        const p = b.produtos.find((x) => x.id === d.produtoId);
        if (!p) throw new Error("Escolha o produto que vai receber o preço.");
        const r = itens[0].resultado;
        p.custo = r2(r.custoUnitario);
        p.preco = r2(r.precoConsumidor);
        p.precoLojista = r2(r.precoLojista);
      }
    });
  },

  async excluirPrecificacao(d) {
    await alterar((b) => {
      b.precificacoes = b.precificacoes.filter((p) => p.id !== d.id);
    });
  },

  // ---------- Usuários (só o dono) ----------
  async salvarUsuario(d, request) {
    const nome = txt(d.nome, 60);
    const email = emailLimpo(d.email);
    if (nome.length < 2) throw new Error("Informe o nome.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("E-mail inválido.");
    const { token, hash } = novoToken();
    await alterar((b) => {
      if (d.id) {
        const u = b.usuarios.find((x) => x.id === d.id);
        if (!u) throw new Error("Usuário não encontrado.");
        if (b.usuarios.some((x) => x.email === email && x.id !== u.id)) throw new Error("Já existe alguém com esse e-mail.");
        Object.assign(u, { nome, email });
        return;
      }
      if (b.usuarios.some((x) => x.email === email)) throw new Error("Já existe alguém com esse e-mail.");
      b.usuarios.push({
        id: novoId(),
        nome,
        email,
        papel: "socio",
        senhaHash: "",
        ativo: true,
        versao: 1,
        convite: { hash, tipo: "convite", expira: new Date(Date.now() + VALIDADE_LINK_ACESSO).toISOString() },
        pedidoSenha: null,
        criadoEm: new Date().toISOString(),
      });
    });
    return d.id ? {} : { link: `${origem(request)}/admin/acesso?t=${token}` };
  },

  /** Link novo de primeiro acesso ou de nova senha (o dono copia e manda para a pessoa). */
  async gerarAcesso(d, request) {
    const { token, hash } = novoToken();
    await alterar((b) => {
      const u = b.usuarios.find((x) => x.id === d.id);
      if (!u) throw new Error("Usuário não encontrado.");
      if (u.papel === "dono") throw new Error("Para trocar a sua senha, use “Trocar minha senha”.");
      u.convite = { hash, tipo: u.senhaHash ? "senha" : "convite", expira: new Date(Date.now() + VALIDADE_LINK_ACESSO).toISOString() };
      u.pedidoSenha = null;
    });
    return { link: `${origem(request)}/admin/acesso?t=${token}` };
  },

  async dispensarPedidoSenha(d) {
    await alterar((b) => {
      const u = b.usuarios.find((x) => x.id === d.id);
      if (u) u.pedidoSenha = null;
    });
  },

  async alternarUsuario(d) {
    await alterar((b) => {
      const u = b.usuarios.find((x) => x.id === d.id);
      if (!u) throw new Error("Usuário não encontrado.");
      if (u.papel === "dono") throw new Error("O dono não pode ser desativado.");
      u.ativo = !u.ativo;
      u.versao = (u.versao ?? 1) + 1; // derruba quem estiver logado
    });
  },

  async excluirUsuario(d) {
    await alterar((b) => {
      const u = b.usuarios.find((x) => x.id === d.id);
      if (u?.papel === "dono") throw new Error("O dono não pode ser excluído.");
      b.usuarios = b.usuarios.filter((x) => x.id !== d.id);
    });
  },

  // ---------- Minha conta ----------
  async trocarSenha(d, request, eu) {
    const problema = validarSenhaNova(d.nova);
    if (problema) throw new Error(problema);
    const atual = (await ler()).usuarios.find((x) => x.id === eu.id);
    if (!atual || !conferirHash(d.atual, atual.senhaHash)) throw new Error("A senha atual está errada.");
    const hash = gerarHash(d.nova);
    const u = await alterar((b) => {
      const x = b.usuarios.find((y) => y.id === eu.id);
      Object.assign(x, { senhaHash: hash, senhaPropria: true, versao: (x.versao ?? 1) + 1 });
      return { ...x };
    });
    // as outras sessões caem; esta continua com um cookie novo
    return { cookie: cookieSessao(request, u) };
  },

  // ---------- Links de catálogo para clientes ----------
  async criarLink(d, _r, eu) {
    const ids = Array.isArray(d.produtoIds) ? [...new Set(d.produtoIds.map(String))].slice(0, 100) : [];
    if (!ids.length) throw new Error("Escolha pelo menos um produto.");
    return alterar((b) => {
      const validos = ids.filter((id) => b.produtos.some((p) => p.id === id));
      if (!validos.length) throw new Error("Os produtos escolhidos não existem mais.");
      let codigo;
      do codigo = randomBytes(5).toString("base64url").replace(/[-_]/g, "").slice(0, 6).toLowerCase();
      while (codigo.length < 5 || b.links.some((l) => l.codigo === codigo));
      b.links.unshift({
        id: novoId(),
        codigo,
        nome: txt(d.nome, 80) || "Seleção de produtos",
        produtoIds: validos,
        criadoPor: { id: eu.id, nome: eu.nome },
        status: "aberto",
        criadoEm: new Date().toISOString(),
        fechadoEm: null,
      });
      return { codigo };
    });
  },

  async editarLink(d, _r, eu) {
    const ids = Array.isArray(d.produtoIds) ? [...new Set(d.produtoIds.map(String))].slice(0, 100) : [];
    if (!ids.length) throw new Error("Escolha pelo menos um produto.");
    await alterar((b) => {
      const l = b.links.find((x) => x.id === d.id);
      if (!l) throw new Error("Link não encontrado.");
      if (eu.papel !== "dono" && l.criadoPor?.id !== eu.id) throw new Error("Só quem criou o link (ou o dono) pode mudar.");
      l.nome = txt(d.nome, 80) || l.nome;
      l.produtoIds = ids.filter((id) => b.produtos.some((p) => p.id === id));
    });
  },

  async alternarLink(d) {
    await alterar((b) => {
      const l = b.links.find((x) => x.id === d.id);
      if (!l) throw new Error("Link não encontrado.");
      l.status = l.status === "aberto" ? "fechado" : "aberto";
      l.fechadoEm = l.status === "fechado" ? new Date().toISOString() : null;
    });
  },

  async excluirLink(d) {
    await alterar((b) => {
      b.links = b.links.filter((x) => x.id !== d.id);
    });
  },

  // ---------- Configurações ----------
  async salvarConfig(d) {
    const a = normalizarTelefone(String(d.whatsappPadrao ?? "")), c = normalizarTelefone(String(d.whatsappPersonalizados ?? ""));
    if (a.length < 10 || c.length < 10) throw new Error("Os dois WhatsApp precisam ter DDD + número.");
    await alterar((b) => {
      b.config.whatsappPadrao = a;
      b.config.whatsappPersonalizados = c;
      b.config.instagram = txt(d.instagram, 61).replace(/^@/, "");
    });
  },

  async salvarCategoria(d) {
    const nome = txt(d.nome, 50);
    if (!nome) throw new Error("Dê um nome à categoria.");
    const descricao = txt(d.descricao, 140);
    await alterar((b) => {
      const c = b.categorias.find((x) => x.id === d.id);
      if (c) Object.assign(c, { nome, descricao });
      else {
        let id = slugificar(nome) || novoId();
        while (b.categorias.some((x) => x.id === id)) id = `${id}-${novoId().slice(0, 3)}`;
        b.categorias.push({ id, nome, descricao, ordem: b.categorias.length + 1 });
      }
    });
  },

  async moverCategoria(d) {
    const direcao = d.direcao === -1 ? -1 : 1;
    await alterar((b) => {
      const lista = [...b.categorias].sort((x, y) => x.ordem - y.ordem);
      const i = lista.findIndex((c) => c.id === d.id);
      const j = i + direcao;
      if (i < 0 || j < 0 || j >= lista.length) return;
      [lista[i], lista[j]] = [lista[j], lista[i]];
      lista.forEach((c, k) => (c.ordem = k + 1));
      b.categorias = lista;
    });
  },

  async excluirCategoria(d) {
    await alterar((b) => {
      if (b.produtos.some((p) => p.categoriaId === d.id)) throw new Error("Mova os produtos dessa categoria antes de excluí-la.");
      b.categorias = b.categorias.filter((c) => c.id !== d.id);
    });
  },

  async limparDadosExemplo() {
    await alterar((b) => {
      const telDemo = new Set(b.pedidos.filter((p) => p.id.startsWith("demo-")).map((p) => p.clienteTelefone));
      b.pedidos = b.pedidos.filter((p) => !p.id.startsWith("demo-"));
      b.movimentos = b.movimentos.filter((m) => !m.id.startsWith("demo-"));
      b.clientes = b.clientes.filter((c) => !telDemo.has(c.telefone) || b.pedidos.some((p) => p.clienteTelefone === c.telefone));
    });
  },
};

// ações que só o dono pode fazer
for (const nome of ["salvarUsuario", "gerarAcesso", "dispensarPedidoSenha", "alternarUsuario", "excluirUsuario", "alternarLink", "excluirLink"]) ACOES[nome].soDono = true;

// ---------------------------------------------------------------------------
// Pedidos: montar, comparar e anotar no histórico
// ---------------------------------------------------------------------------

/** Linha do histórico do pedido. */
function anotar(p, eu, texto) {
  p.historico ??= [];
  p.historico.push({ quando: new Date().toISOString(), por: eu?.nome ?? "Site", texto });
  if (p.historico.length > 200) p.historico = p.historico.slice(-200);
}

/** { id, nome } de um usuário pelo id (para "cliente de"), ou null. */
function pessoa(b, id) {
  if (!id) return null;
  const u = b.usuarios.find((x) => x.id === id);
  if (!u) throw new Error("Essa pessoa não está mais cadastrada.");
  return { id: u.id, nome: u.nome };
}

/**
 * Lê o formulário de pedido (lançar ou editar) e devolve os dados limpos.
 * Itens: "catalogo" (produto do banco, preço pode mudar), "precificacao" (nome e custo de uma precificação salva)
 * ou "personalizado" (descrição, preço e custo digitados). `antes` é o pedido que está sendo editado.
 */
function montarPedido(b, d, antes = null) {
  const origemPedido = antes && !antes.manual ? antes.origem ?? "site" : ORIGENS_PEDIDO.includes(d.origem) ? d.origem : "outro";
  const v = validarCelular(String(d.telefone ?? ""));
  if (!v.ok) throw new Error(v.erro);
  const nome = txt(d.nome, 80);
  if (nome.length < 2) throw new Error("Informe o nome do cliente.");
  const status = STATUS_PEDIDO.includes(d.status) ? d.status : "confirmado";
  if (!Array.isArray(d.itens) || d.itens.length === 0) throw new Error("Adicione pelo menos um item.");

  let endereco = null;
  if (d.endereco && typeof d.endereco === "object") {
    const e = d.endereco;
    const limpo = { cep: txt(e.cep, 9), rua: txt(e.rua, 120), numero: txt(e.numero, 12), complemento: txt(e.complemento, 80), bairro: txt(e.bairro, 80), cidade: txt(e.cidade, 80), uf: txt(e.uf, 2).toUpperCase() };
    if (Object.values(limpo).some(Boolean)) {
      if (!limpo.rua || !limpo.cidade) throw new Error("No endereço, preencha pelo menos a rua e a cidade (ou tire o endereço).");
      endereco = limpo;
    }
  }

  // data do pedido: hoje usa o horário de agora; outro dia, meio-dia (horário de Brasília). Editando sem mudar o dia, fica como estava.
  const hojeBR = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(d.data)) ? String(d.data) : hojeBR;
  const diaAntes = antes ? new Date(antes.criadoEm).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : "";
  const criadoEm = antes && dia === diaAntes ? antes.criadoEm : dia === hojeBR && !antes ? new Date().toISOString() : new Date(`${dia}T12:00:00-03:00`).toISOString();
  if (Number.isNaN(Date.parse(criadoEm))) throw new Error("Data inválida.");

  const itens = d.itens.slice(0, 50).map((it) => {
    const quantidade = Math.min(999, Math.max(1, Math.round(num(it.quantidade) || 1)));
    const preco = r2(num(it.preco));
    if (!(preco >= 0)) throw new Error("Valor do item inválido.");
    const personalizacao = txt(it.personalizacao, 400);
    const extra = personalizacao ? { personalizacao } : {};
    if (it.tipo === "catalogo") {
      const p = b.produtos.find((x) => x.id === it.produtoId);
      if (!p) throw new Error("Um dos produtos escolhidos não existe mais.");
      return { produtoId: p.id, nome: p.nome, preco, custo: p.custo, quantidade, cor: txt(it.cor, 40), ...extra };
    }
    if (it.tipo === "precificacao") {
      const achado = itemDePrecificacao(b, it.precificacaoId);
      if (!achado) throw new Error("Uma das precificações escolhidas não existe mais.");
      return { produtoId: "", nome: txt(it.descricao, 120) || achado.entradas.nome, preco, custo: r2(achado.resultado.custoUnitario), quantidade, cor: "", personalizado: true, precificacaoId: it.precificacaoId, ...extra };
    }
    const descricao = txt(it.descricao, 120);
    if (descricao.length < 2) throw new Error("Descreva a peça personalizada.");
    return { produtoId: "", nome: descricao, preco, custo: r2(Math.max(0, num(it.custo))), quantidade, cor: "", personalizado: true, ...extra };
  });

  return {
    clienteTelefone: v.telefone,
    clienteNome: nome,
    endereco,
    itens,
    total: r2(itens.reduce((s, i) => s + i.preco * i.quantidade, 0)),
    custoTotal: r2(itens.reduce((s, i) => s + i.custo * i.quantidade, 0)),
    observacoes: txt(d.observacoes, 600),
    origem: origemPedido,
    status,
    clienteDe: pessoa(b, d.clienteDe),
    criadoEm,
  };
}

/** Uma peça de uma precificação salva. O id é "idDaPrecificacao" ou "idDaPrecificacao:indice" (quando tem várias peças). */
function itemDePrecificacao(b, id) {
  const [pid, i] = String(id ?? "").split(":");
  const h = b.precificacoes.find((x) => x.id === pid);
  if (!h) return null;
  if (h.itens) return h.itens[Number(i) || 0] ?? null;
  return { entradas: h.entradas, resultado: h.resultado };
}

/** Cria ou atualiza o cliente pelo telefone; endereço novo fica salvo para os próximos pedidos. */
function salvarClienteDoPedido(b, dados) {
  const agora = new Date().toISOString();
  const c = b.clientes.find((x) => x.telefone === dados.clienteTelefone);
  if (c) Object.assign(c, { nome: dados.clienteNome, atualizadoEm: agora, ...(dados.endereco ? { endereco: dados.endereco } : {}) });
  else b.clientes.push({ telefone: dados.clienteTelefone, nome: dados.clienteNome, endereco: dados.endereco, criadoEm: agora, atualizadoEm: agora, anotacoes: "" });
}

/** O que mudou entre o pedido salvo e o editado, em frases curtas para o histórico. */
function diferencas(a, n) {
  const r = [];
  const dia = (iso) => dataCurta(iso);
  if (dia(a.criadoEm) !== dia(n.criadoEm)) r.push(`Data: ${dia(a.criadoEm)} → ${dia(n.criadoEm)}`);
  if (a.clienteNome !== n.clienteNome) r.push(`Cliente: ${a.clienteNome} → ${n.clienteNome}`);
  if (a.clienteTelefone !== n.clienteTelefone) r.push("WhatsApp do cliente mudou");
  if (a.status !== n.status) r.push(`Situação: ${NOMES_STATUS_PEDIDO[a.status]} → ${NOMES_STATUS_PEDIDO[n.status]}`);
  if ((a.clienteDe?.id ?? "") !== (n.clienteDe?.id ?? "")) r.push(`Cliente de: ${a.clienteDe?.nome ?? "ninguém"} → ${n.clienteDe?.nome ?? "ninguém"}`);
  const linha = (i) => `${i.quantidade}x ${i.nome}${i.cor ? ` (${i.cor})` : ""} ${moeda(i.preco)}${i.personalizacao ? ` [${i.personalizacao}]` : ""}`;
  const antes = a.itens.map(linha), depois = n.itens.map(linha);
  const saiu = antes.filter((x) => !depois.includes(x)), entrou = depois.filter((x) => !antes.includes(x));
  if (entrou.length) r.push(`Entrou: ${entrou.join("; ")}`);
  if (saiu.length) r.push(`Saiu: ${saiu.join("; ")}`);
  if (a.total !== n.total) r.push(`Total: ${moeda(a.total)} → ${moeda(n.total)}`);
  if ((a.observacoes ?? "") !== n.observacoes) r.push("Observações mudaram");
  if (n.endereco && JSON.stringify(a.endereco) !== JSON.stringify(n.endereco)) r.push("Endereço mudou");
  if (a.manual && a.origem !== n.origem) r.push(`Origem: ${a.origem} → ${n.origem}`);
  return r;
}

function limparEntradas(e = {}) {
  return {
    nome: txt(e.nome, 120),
    precoFilamento: num(e.precoFilamento),
    pesoRoloKg: num(e.pesoRoloKg),
    pesoUsadoG: num(e.pesoUsadoG),
    horas: num(e.horas),
    minutos: num(e.minutos),
    quantidade: num(e.quantidade),
    acabamento: num(e.acabamento),
    embalagem: num(e.embalagem),
    extras: num(e.extras),
    depreciacao: { modo: e.depreciacao?.modo === "reais" ? "reais" : "percentual", valor: num(e.depreciacao?.valor) },
    margem: num(e.margem),
  };
}
