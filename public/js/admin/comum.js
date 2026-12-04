// Peças compartilhadas do painel: estado (banco), chamadas ao servidor, avisos e selos.

import { api, html } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { NOMES_STATUS_ORCAMENTO, NOMES_STATUS_PEDIDO } from "../comum/formato.js";

/** Dados do painel. `banco` é o banco inteiro vindo de /api/admin?acao=dados. */
export const estado = { banco: null, eu: null, iaAtiva: false, envioDireto: false };
const ouvintes = new Set();

/** Chamado sempre que os dados mudam (a página aberta redesenha). */
export const aoMudarDados = (fn) => (ouvintes.add(fn), () => ouvintes.delete(fn));

function semSessao() {
  location.replace("/admin/entrar");
}

export async function carregarDados() {
  try {
    const r = await api("/api/admin?acao=dados");
    // erro do servidor (ex.: banco fora do ar) vem como {ok:false}: não abre o painel vazio
    if (r.ok === false || !r.banco) throw Object.assign(new Error(r.erro || "Não consegui carregar os dados."), { status: 500 });
    Object.assign(estado, r);
    ouvintes.forEach((o) => o());
    return r;
  } catch (e) {
    if (e.status === 401) semSessao();
    throw e;
  }
}

/**
 * Executa uma ação do painel no servidor e recarrega os dados.
 * Devolve a resposta ({ok:true,...}) ou mostra o erro e devolve null.
 */
export async function executar(acao, dados = {}, { mensagem, recarregar = true } = {}) {
  try {
    const r = await api("/api/admin", { acao, ...dados });
    if (!r.ok) {
      avisar(r.erro, "erro");
      return null;
    }
    if (recarregar) await carregarDados();
    if (mensagem) avisar(mensagem);
    return r;
  } catch (e) {
    if (e.status === 401) return semSessao();
    avisar(e.message || "Sem conexão. Tente de novo.", "erro");
    return null;
  }
}

/** Botão ocupado enquanto uma ação roda. */
export async function comBotao(botao, fn, textoOcupado) {
  if (!botao) return fn();
  const antes = botao.innerHTML;
  botao.disabled = true;
  if (textoOcupado) botao.textContent = textoOcupado;
  try {
    return await fn();
  } finally {
    if (botao.isConnected) {
      botao.disabled = false;
      botao.innerHTML = antes;
    }
  }
}

// ---------- Avisos (toasts) ----------
let caixaAvisos = null;
export function avisar(texto, tipo = "ok", link) {
  if (!caixaAvisos) {
    caixaAvisos = document.createElement("div");
    caixaAvisos.className = "pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2";
    caixaAvisos.setAttribute("aria-live", "polite");
    document.body.appendChild(caixaAvisos);
  }
  const el = document.createElement("div");
  el.className = `aviso-entra pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur ${
    tipo === "erro" ? "border-erro/40 bg-[#2a0d14]/95 text-[#ffc2ca]" : tipo === "info" ? "border-azul/50 bg-[#0b1a33]/95 text-texto" : "border-sucesso/40 bg-[#0b2418]/95 text-[#b6f5d2]"
  }`;
  el.setAttribute("role", tipo === "erro" ? "alert" : "status");
  el.innerHTML = String(
    html`${icone(tipo === "erro" ? "fechar" : tipo === "info" ? "sino" : "check", 18, "mt-0.5 shrink-0")}
      <div class="flex-1"><p>${texto}</p>${link ? html`<a href="${link}" class="mt-1 inline-block font-semibold text-azul-claro hover:underline">Ver agora</a>` : ""}</div>`,
  );
  caixaAvisos.appendChild(el);
  while (caixaAvisos.children.length > 4) caixaAvisos.firstElementChild.remove();
  setTimeout(() => el.remove(), tipo === "info" ? 9000 : 4000);
}

// ---------- Selos de situação (sempre com texto, nunca só cor) ----------
const COR_PEDIDO = {
  novo: "border-azul/50 bg-azul/15 text-azul-claro",
  confirmado: "border-roxo/40 bg-roxo/15 text-[#c3baff]",
  producao: "border-alerta/40 bg-alerta/15 text-alerta",
  pronto: "border-[#38d0e0]/40 bg-[#38d0e0]/12 text-[#8be7f0]",
  entregue: "border-sucesso/40 bg-sucesso/12 text-sucesso",
  cancelado: "border-borda-forte bg-superficie-3 text-texto-3 line-through",
};
const COR_ORCAMENTO = {
  novo: "border-azul/50 bg-azul/15 text-azul-claro",
  respondido: "border-alerta/40 bg-alerta/15 text-alerta",
  aprovado: "border-sucesso/40 bg-sucesso/12 text-sucesso",
  recusado: "border-borda-forte bg-superficie-3 text-texto-3",
};

export const seloPedido = (status) =>
  html`<span class="selo ${COR_PEDIDO[status]}">${status === "novo" ? html`<span class="h-1.5 w-1.5 animate-pulse rounded-full bg-azul-claro"></span>` : ""}${NOMES_STATUS_PEDIDO[status]}</span>`;

export const seloOrcamento = (status) => html`<span class="selo ${COR_ORCAMENTO[status]}">${NOMES_STATUS_ORCAMENTO[status]}</span>`;

export function tituloPagina(titulo, descricao, acoes = "") {
  return html`<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <h1 class="text-2xl font-semibold md:text-3xl">${titulo}</h1>
      ${descricao ? html`<p class="mt-1 text-sm text-texto-2">${descricao}</p>` : ""}
    </div>
    ${acoes ? html`<div class="flex flex-wrap gap-2">${acoes}</div>` : ""}
  </div>`;
}

/** Endereço do painel: #/pagina?chave=valor */
export function irPara(pagina, params = {}) {
  const q = new URLSearchParams(params).toString();
  location.hash = `#/${pagina}${q ? `?${q}` : ""}`;
}
