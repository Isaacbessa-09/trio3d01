// Janela (centro no desktop, folha de baixo no celular) ou gaveta lateral.
// Fecha com Esc, clique fora ou botão, com animação de saída. Prende o foco e trava a rolagem.

import { html, reduzirMovimento } from "./dom.js";
import { icone } from "./icones.js";

export function botaoFechar(classe = "", acao = "fechar") {
  return html`<button type="button" data-acao="${acao}" class="botao-icone ${classe}" aria-label="Fechar">${icone("fechar")}</button>`;
}

/**
 * Abre uma janela. Devolve { caixa, fechar }. Coloque o conteúdo em `caixa`.
 * Qualquer botão com data-acao="fechar" dentro dela fecha a janela.
 */
export function abrirModal({ rotulo, tipo = "janela", largura = "max-w-3xl", aoFechar } = {}) {
  const anterior = document.activeElement;
  const raiz = document.createElement("div");
  raiz.className = "sobreposicao fixed inset-0 z-[70]";
  const caixaClasse =
    tipo === "gaveta"
      ? "gaveta absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-borda-forte bg-fundo-2 shadow-[-30px_0_80px_-20px_rgba(31,139,255,.25)] outline-none"
      : `janela pointer-events-auto relative flex max-h-[92dvh] w-full ${largura} flex-col overflow-hidden rounded-t-[28px] border border-borda-forte bg-fundo-2 shadow-[0_40px_120px_-30px_rgba(31,139,255,.45)] outline-none md:rounded-[28px]`;
  raiz.innerHTML =
    `<div class="absolute inset-0 bg-[#02040a]/75 backdrop-blur-sm" data-fundo aria-hidden="true"></div>` +
    (tipo === "gaveta"
      ? `<div role="dialog" aria-modal="true" tabindex="-1" class="${caixaClasse}"></div>`
      : `<div class="pointer-events-none absolute inset-0 flex items-end justify-center md:items-center md:p-6"><div role="dialog" aria-modal="true" tabindex="-1" class="${caixaClasse}"></div></div>`);
  const caixa = raiz.querySelector("[role=dialog]");
  caixa.setAttribute("aria-label", rotulo ?? "");
  document.body.appendChild(raiz);

  const largBarra = window.innerWidth - document.documentElement.clientWidth;
  document.body.style.overflow = "hidden";
  document.body.style.paddingRight = `${largBarra}px`;

  let fechado = false;
  function fechar() {
    if (fechado) return;
    fechado = true;
    raiz.classList.add("saindo");
    document.removeEventListener("keydown", tecla);
    setTimeout(
      () => {
        raiz.remove();
        // o menu do celular do painel também é uma ".sobreposicao" (escondida): só conta o que está aberto
        if (!document.querySelector(".sobreposicao:not([hidden])")) {
          document.body.style.overflow = "";
          document.body.style.paddingRight = "";
        }
        anterior?.focus?.({ preventScroll: true });
        aoFechar?.();
      },
      reduzirMovimento() ? 0 : 200,
    );
  }

  function tecla(e) {
    if (raiz !== [...document.querySelectorAll(".sobreposicao")].pop()) return; // só a janela de cima
    if (e.key === "Escape") fechar();
    if (e.key === "Tab") {
      const focaveis = caixa.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
      if (!focaveis.length) return;
      const primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
  }
  document.addEventListener("keydown", tecla);
  raiz.querySelector("[data-fundo]").addEventListener("click", fechar);
  caixa.addEventListener("click", (e) => {
    if (e.target.closest('[data-acao="fechar"]')) fechar();
  });

  /** Põe o foco no elemento marcado com data-foco-inicial (ou na própria caixa). */
  const focar = () => (caixa.querySelector("[data-foco-inicial]") ?? caixa).focus({ preventScroll: true });
  requestAnimationFrame(focar);

  return { caixa, fechar, focar };
}
