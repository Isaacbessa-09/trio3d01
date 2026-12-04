// Cartão de produto com inclinação 3D, borda neon e brilho que segue o mouse.
// No celular (sem hover), o cartão acende quando passa pelo centro da tela.

import { html } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { moeda } from "../comum/formato.js";

export function imagemProduto(p, classe = "", prioridade = false, src = p.imagens[0]) {
  if (!src) return html`<div class="grid place-items-center text-azul-claro/70 ${classe}">${icone("cubo", 56, "", 'stroke-width="1.2"')}</div>`;
  return html`<img src="${src}" alt="${p.nome}" width="480" height="480" loading="${prioridade ? "eager" : "lazy"}" decoding="async" draggable="false" class="object-contain ${classe}" />`;
}

/** Preço do cartão: o de verdade grande e, se tiver, o "de" (mais alto) pequeno e riscado embaixo. */
export function precoCartao(p) {
  const de = p.precoDe > p.preco ? p.precoDe : 0;
  return html`<div class="mt-2 pr-11 sm:pr-12">
    <p class="numeros font-display text-[13px] leading-tight text-white sm:text-[17px]">${moeda(p.preco)}</p>
    ${de ? html`<p class="numeros mt-0.5 text-xs text-texto-3"><span class="sr-only">Antes: </span><s>${moeda(de)}</s></p>` : ""}
  </div>`;
}

export function cartaoProduto(p, categoria, { compacto = false, eixo = "y" } = {}) {
  return html`
    <div class="cartao-3d group rounded-[22px] bg-gradient-to-b from-superficie-2 to-superficie ${compacto ? "w-[230px] sm:w-[260px]" : ""}" data-cartao="${p.id}" data-eixo="${eixo}">
      <div class="moldura"></div>
      <div class="moldura-neon"></div>
      <div class="reflexo"></div>
      <div class="varredura"></div>
      <button type="button" data-acao="abrir" data-id="${p.id}" class="block w-full cursor-pointer rounded-[22px] text-left" aria-label="Ver detalhes de ${p.nome}">
        <div class="relative aspect-square overflow-hidden rounded-t-[22px]" style="transform-style: preserve-3d">
          <div class="brilho-base absolute left-1/2 top-[58%] h-2/3 w-2/3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(31,139,255,.38),transparent_65%)] blur-md"></div>
          <div class="absolute inset-x-[18%] bottom-[12%] h-3 rounded-[50%] bg-black/60 blur-md"></div>
          <div class="flutua absolute inset-[9%]" data-imagem>${imagemProduto(p, "h-full w-full")}</div>
          ${p.personalizavel ? html`<span class="selo absolute right-3 top-3 border-roxo/50 bg-fundo/75 text-[10px] uppercase tracking-wider text-[#c3baff] backdrop-blur">${icone("editar", 12)} Personalizável</span>` : ""}
          ${p.modelo3d ? html`<span class="selo absolute left-3 top-3 border-azul/40 bg-fundo/70 text-[10px] uppercase tracking-wider text-azul-claro backdrop-blur">${icone("ar", 13)} 3D · AR</span>` : ""}
        </div>
        <div class="px-3 pb-4 pt-1 sm:px-4">
          ${categoria ? html`<p class="truncate text-[11px] font-medium uppercase tracking-[0.14em] text-texto-3">${categoria}</p>` : ""}
          ${p.resumo
            ? html`<h3 class="mt-1 line-clamp-1 text-[15px] font-semibold text-texto">${p.nome}</h3>
                <p class="mt-1 line-clamp-2 text-[13px] leading-5 text-texto-2">${p.resumo}</p>`
            : html`<h3 class="mt-1 line-clamp-2 text-base font-semibold leading-snug text-texto sm:text-[17px]">${p.nome}</h3>`}
          ${precoCartao(p)}
        </div>
      </button>
      <button type="button" data-acao="adicionar" data-id="${p.id}" class="absolute bottom-2.5 right-2.5 grid h-10 w-10 cursor-pointer sm:bottom-3 sm:right-3 sm:h-11 sm:w-11 place-items-center rounded-xl border border-azul/50 bg-azul-forte/90 text-white shadow-[0_0_24px_-6px_#1f8bff] transition-transform duration-200 hover:scale-110 active:scale-95" aria-label="Adicionar ${p.nome} ao carrinho">
        ${icone("mais", 20)}
      </button>
    </div>`;
}

const semHover = window.matchMedia("(hover: none)").matches;

/** Liga os efeitos dos cartões dentro de `raiz` (chamar depois de desenhar). */
export function ligarCartoes(raiz) {
  for (const el of raiz.querySelectorAll("[data-cartao]")) {
    if (el.dataset.ligado) continue;
    el.dataset.ligado = "1";
    el.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(x - 0.5) * 16}deg`);
      el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`);
      el.style.setProperty("--mx", `${x * 100}%`);
      el.style.setProperty("--my", `${y * 100}%`);
      el.style.setProperty("--luz", "1");
      el.classList.add("movendo", "ativo");
    });
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--luz", "0");
      el.classList.remove("movendo", "ativo");
    });
    if (semHover) {
      const eixoY = el.dataset.eixo !== "x";
      const obs = new IntersectionObserver(([e]) => el.classList.toggle("ativo", e.isIntersecting), {
        rootMargin: eixoY ? "-38% 0px -38% 0px" : "0px -38% 0px -38%",
        threshold: 0,
      });
      obs.observe(el);
    }
  }
}
