// Função pública da loja (sem login de admin).
// GET  /api/loja                 → catálogo (produtos visíveis, categorias e contatos)
// GET  /api/loja?link=codigo     → só os produtos de um link de catálogo (ou {fechado:true})
// POST /api/loja {acao:"entrar"} → dados do cliente pelo celular
// POST /api/loja {acao:"pedido"} → registra o pedido e devolve o link do WhatsApp
// POST /api/loja (multipart)     → pedido de orçamento com imagens

import { alterar, ler, novoId, paraPublico } from "../servidor/banco.js";
import { arquivosDoForm, salvarArquivo } from "../servidor/arquivos.js";
import { corpoJson, erro, json, origem } from "../servidor/http.js";
import { formatarTelefone, linkWhatsapp, validarCelular } from "../public/js/comum/telefone.js";
import { enderecoEmLinha, moeda } from "../public/js/comum/formato.js";

export async function GET(request) {
  try {
    const banco = await ler();
    const categorias = [...banco.categorias].sort((a, b) => a.ordem - b.ordem);
    const { whatsappPadrao, whatsappPersonalizados, instagram } = banco.config;
    const contato = { whatsappPadrao, whatsappPersonalizados, instagram };

    const codigo = new URL(request.url).searchParams.get("link");
    if (codigo) {
      const l = (banco.links ?? []).find((x) => x.codigo === codigo.toLowerCase());
      if (!l || l.status !== "aberto") return json({ fechado: true });
      // no link vale até produto escondido do site: quem montou o link escolheu
      const produtos = l.produtoIds.map((id) => banco.produtos.find((p) => p.id === id)).filter(Boolean).map(paraPublico);
      return json({ link: { codigo: l.codigo, nome: l.nome }, produtos, categorias, contato });
    }

    const ordem = new Map(categorias.map((c, i) => [c.id, i]));
    const produtos = banco.produtos
      .filter((p) => p.ativo)
      .sort((a, b) => (ordem.get(a.categoriaId) ?? 99) - (ordem.get(b.categoriaId) ?? 99) || Number(b.destaque) - Number(a.destaque))
      .map(paraPublico);
    return json(
      { produtos, categorias, contato },
      200,
      // a Vercel guarda por alguns segundos e atualiza em segundo plano
      { "Cache-Control": "public, max-age=0, s-maxage=20, stale-while-revalidate=300" },
    );
  } catch (e) {
    console.error(e);
    return erro("Não consegui carregar o catálogo.", 500);
  }
}

export async function POST(request) {
  try {
    const tipo = request.headers.get("content-type") ?? "";
    if (tipo.includes("multipart/form-data")) return json(await enviarOrcamento(await request.formData(), origem(request)));
    const d = await corpoJson(request);
    if (d.acao === "entrar") return json(await entrarComTelefone(d.telefone));
    if (d.acao === "pedido") return json(await criarPedido(d));
    return erro("Ação desconhecida.");
  } catch (e) {
    console.error(e);
    return erro(e instanceof Error ? e.message : "Algo deu errado.");
  }
}

// ---------------------------------------------------------------------------

async function entrarComTelefone(telefone) {
  const v = validarCelular(String(telefone ?? ""));
  if (!v.ok) return v;
  const banco = await ler();
  const c = banco.clientes.find((x) => x.telefone === v.telefone);
  const pedidos = banco.pedidos
    .filter((p) => p.clienteTelefone === v.telefone)
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    .slice(0, 10)
    .map((p) => ({ numero: p.numero, criadoEm: p.criadoEm, total: p.total, status: p.status, itens: p.itens.reduce((s, i) => s + i.quantidade, 0) }));
  return {
    ok: true,
    novo: !c,
    perfil: { telefone: v.telefone, nome: c?.nome ?? "", endereco: c?.endereco ?? null, pedidos },
  };
}

const limpar = (s, max = 200) => String(s ?? "").trim().slice(0, max);

function limparEndereco(e) {
  return {
    cep: limpar(e.cep, 9),
    rua: limpar(e.rua, 120),
    numero: limpar(e.numero, 12),
    complemento: limpar(e.complemento, 80),
    bairro: limpar(e.bairro, 80),
    cidade: limpar(e.cidade, 80),
    uf: limpar(e.uf, 2).toUpperCase(),
  };
}

async function criarPedido(d) {
  const v = validarCelular(String(d.telefone ?? ""));
  if (!v.ok) return v;
  const nome = limpar(d.nome, 80);
  if (nome.length < 2) return { ok: false, erro: "Informe seu nome." };
  const endereco = limparEndereco(d.endereco ?? {});
  if (!endereco.rua || !endereco.numero || !endereco.cidade) return { ok: false, erro: "Preencha rua, número e cidade." };
  if (!Array.isArray(d.itens) || d.itens.length === 0) return { ok: false, erro: "Seu carrinho está vazio." };
  const observacoes = limpar(d.observacoes, 600);

  try {
    const r = await alterar((banco) => {
      // pedido feito por um link de catálogo: vale para os produtos do link (mesmo escondidos) e o cliente fica com quem criou o link
      const link = d.link ? (banco.links ?? []).find((x) => x.codigo === String(d.link).toLowerCase() && x.status === "aberto") : null;
      const pode = (p) => p.ativo || Boolean(link?.produtoIds.includes(p.id));

      // preço sempre vem do banco, nunca do navegador
      const itens = [];
      for (const it of d.itens.slice(0, 50)) {
        const p = banco.produtos.find((x) => x.id === it.produtoId && pode(x));
        if (!p) throw new Error("Um dos produtos não está mais disponível. Atualize a página.");
        const qtd = Math.min(999, Math.max(1, Math.round(Number(it.quantidade) || 1)));
        const cor = p.cores.includes(it.cor) ? it.cor : (p.cores[0] ?? "");
        const personalizacao = p.personalizavel ? limpar(it.personalizacao, 400) : "";
        itens.push({ produtoId: p.id, nome: p.nome, preco: p.preco, custo: p.custo, quantidade: qtd, cor, ...(personalizacao ? { personalizacao } : {}) });
      }
      const total = Math.round(itens.reduce((s, i) => s + i.preco * i.quantidade, 0) * 100) / 100;
      const custoTotal = Math.round(itens.reduce((s, i) => s + i.custo * i.quantidade, 0) * 100) / 100;
      const agora = new Date().toISOString();

      const existente = banco.clientes.find((c) => c.telefone === v.telefone);
      if (existente) Object.assign(existente, { nome, endereco, atualizadoEm: agora });
      else banco.clientes.push({ telefone: v.telefone, nome, endereco, criadoEm: agora, atualizadoEm: agora, anotacoes: "" });

      banco.contadores.pedido += 1;
      const numero = banco.contadores.pedido;
      banco.pedidos.push({
        id: novoId(),
        numero,
        clienteTelefone: v.telefone,
        clienteNome: nome,
        endereco,
        itens,
        total,
        custoTotal,
        observacoes,
        origem: link ? "link" : "site",
        ...(link ? { link: { codigo: link.codigo, nome: link.nome }, clienteDe: link.criadoPor ?? null } : {}),
        status: "novo",
        visto: false,
        criadoEm: agora,
        atualizadoEm: agora,
        historico: [{ quando: agora, por: "Site", texto: link ? `Pedido feito pelo link “${link.nome}” (${link.codigo})` : "Pedido feito pelo site" }],
      });
      return { numero, itens, total, destino: banco.config.whatsappPadrao };
    });

    const linhas = [
      `*Novo pedido #${r.numero} · Trio3D*`,
      "",
      ...r.itens.flatMap((i) => [
        `• ${i.quantidade}x ${i.nome}${i.cor ? ` (${i.cor})` : ""} · ${moeda(i.preco * i.quantidade)}`,
        ...(i.personalizacao ? [`   ✏️ Personalização: ${i.personalizacao}`] : []),
      ]),
      "",
      `*Total: ${moeda(r.total)}*`,
      "",
      `*Nome:* ${nome}`,
      `*WhatsApp:* ${formatarTelefone(v.telefone)}`,
      `*Endereço:* ${enderecoEmLinha(endereco)}`,
      ...(observacoes ? [`*Observações:* ${observacoes}`] : []),
    ];
    return { ok: true, numero: r.numero, link: linkWhatsapp(r.destino, linhas.join("\n")) };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não foi possível registrar o pedido." };
  }
}

async function enviarOrcamento(form, site) {
  const v = validarCelular(String(form.get("telefone") ?? ""));
  if (!v.ok) return v;
  const nome = limpar(form.get("nome"), 80);
  const descricao = limpar(form.get("descricao"), 1500);
  if (nome.length < 2) return { ok: false, erro: "Informe seu nome." };
  if (descricao.length < 10) return { ok: false, erro: "Descreva um pouco mais o que você precisa." };
  const arquivos = arquivosDoForm(form, "imagens").slice(0, 5);

  try {
    const imagens = await Promise.all(arquivos.map((f) => salvarArquivo(f, "imagem")));
    const medidas = limpar(form.get("medidas"), 120);
    const cor = limpar(form.get("cor"), 60);
    const quantidade = Math.min(10000, Math.max(1, Math.round(Number(form.get("quantidade")) || 1)));

    const r = await alterar((banco) => {
      banco.contadores.orcamento += 1;
      const numero = banco.contadores.orcamento;
      banco.orcamentos.push({
        id: novoId(),
        numero,
        nome,
        telefone: v.telefone,
        descricao,
        medidas,
        quantidade,
        cor,
        imagens,
        status: "novo",
        valor: null,
        visto: false,
        criadoEm: new Date().toISOString(),
      });
      return { numero, destino: banco.config.whatsappPersonalizados };
    });

    const linhas = [
      `*Orçamento #${r.numero} · Peça personalizada*`,
      "",
      `*O que preciso:* ${descricao}`,
      ...(medidas ? [`*Medidas:* ${medidas}`] : []),
      `*Quantidade:* ${quantidade}`,
      ...(cor ? [`*Cor:* ${cor}`] : []),
      ...(imagens.length ? ["", "*Referências:*", ...imagens.map((u) => (u.startsWith("http") ? u : `${site}${u}`))] : []),
      "",
      `*Nome:* ${nome}`,
      `*WhatsApp:* ${formatarTelefone(v.telefone)}`,
    ];
    return { ok: true, numero: r.numero, link: linkWhatsapp(r.destino, linhas.join("\n")) };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não foi possível enviar o orçamento." };
  }
}
