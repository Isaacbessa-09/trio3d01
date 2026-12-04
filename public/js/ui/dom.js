// Pequenas ferramentas para montar HTML com segurança (sem framework).
// html`...` escapa tudo que é interpolado, a não ser que venha de cru() ou de outro html`...`.

class Cru {
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}

export const cru = (s) => new Cru(String(s ?? ""));

export function escapar(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function emTexto(v) {
  if (v == null || v === false || v === true) return "";
  if (v instanceof Cru) return v.s;
  if (Array.isArray(v)) return v.map(emTexto).join("");
  return escapar(v);
}

export function html(partes, ...valores) {
  let r = partes[0];
  valores.forEach((v, i) => (r += emTexto(v) + partes[i + 1]));
  return new Cru(r);
}

/** Troca o conteúdo de um elemento. */
export function desenhar(el, conteudo) {
  el.innerHTML = emTexto(conteudo);
  return el;
}

/** Cria um elemento a partir de HTML. */
export function criar(conteudo) {
  const t = document.createElement("template");
  t.innerHTML = emTexto(conteudo).trim();
  return t.content.firstElementChild;
}

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

/** Clique (ou outro evento) em elementos com data-acao, delegado a partir de `raiz`. */
export function aoAcao(raiz, acoes, evento = "click") {
  raiz.addEventListener(evento, (e) => {
    const alvo = e.target.closest("[data-acao]");
    if (!alvo || !raiz.contains(alvo)) return;
    const fn = acoes[alvo.dataset.acao];
    if (fn) fn(alvo, e);
  });
}

export const reduzirMovimento = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches && !document.documentElement.classList.contains("movimento-total");

/** Chama a API do site. Devolve o JSON; lança erro com a mensagem do servidor. */
export async function api(rota, dados, opcoes = {}) {
  const init = { method: dados === undefined ? "GET" : "POST", headers: {}, credentials: "same-origin", ...opcoes };
  if (dados instanceof FormData) init.body = dados;
  else if (dados !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(dados);
  }
  const r = await fetch(rota, init);
  let j = {};
  try {
    j = await r.json();
  } catch {
    /* resposta sem JSON */
  }
  if (!r.ok && !("ok" in j)) {
    const e = new Error(j.erro || `Erro ${r.status}`);
    e.status = r.status;
    throw e;
  }
  if (r.status === 401) {
    const e = new Error(j.erro || "Não autorizado");
    e.status = 401;
    throw e;
  }
  return j;
}
