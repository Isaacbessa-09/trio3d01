// Fileiras de produtos (uma por categoria) que andam sozinhas para o lado.
// - Só andam se os cartões não couberem na tela.
// - Param com o mouse em cima, com o dedo na fileira (e um tempinho depois) ou com o foco do teclado.
// - Dá para arrastar com o mouse e deslizar com o dedo; as setas pulam alguns cartões.
// - Com "reduzir movimento" ligado, não andam: viram uma fileira normal de rolar.

import { html, reduzirMovimento } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { cartaoProduto, ligarCartoes } from "./cartao.js";

const VELOCIDADE = 32; // px por segundo
const ESPERA_TOQUE = 3500; // ms parada depois de soltar o dedo

let pausaGeral = false;
const todas = new Set();

/** HTML de uma fileira. `id` vira a âncora (#cat-id). */
export function fileira({ id, titulo, descricao, produtos, nomeCategoria }) {
  return html`<section id="cat-${id}" class="scroll-mt-24 md:scroll-mt-28" aria-labelledby="titulo-cat-${id}">
    <div class="mx-auto flex max-w-7xl items-end justify-between gap-4 px-4 md:px-6">
      <div class="min-w-0">
        <h3 id="titulo-cat-${id}" class="text-xl font-semibold md:text-2xl">${titulo} <span class="numeros ml-1 align-middle text-sm font-normal text-texto-3">${produtos.length}</span></h3>
        ${descricao ? html`<p class="mt-1 line-clamp-1 text-sm text-texto-2">${descricao}</p>` : ""}
      </div>
      <div class="flex shrink-0 gap-1.5" data-setas hidden>
        <button type="button" class="botao-icone h-10 w-10 border border-borda" data-seta="-1" aria-label="Voltar na fileira ${titulo}">${icone("esquerda", 18)}</button>
        <button type="button" class="botao-icone h-10 w-10 border border-borda" data-seta="1" aria-label="Avançar na fileira ${titulo}">${icone("direita", 18)}</button>
      </div>
    </div>
    <div class="fileira sem-barra mt-3 overflow-x-auto" data-fileira>
      <ul class="flex w-max items-start gap-3 px-4 py-4 sm:gap-4 md:px-[max(1.5rem,calc((100vw-80rem)/2+1.5rem))]" data-lista>
        ${produtos.map((p) => html`<li>${cartaoProduto(p, nomeCategoria?.(p) ?? "", { compacto: true, eixo: "x" })}</li>`)}
      </ul>
    </div>
  </section>`;
}

/** Liga o movimento das fileiras dentro de `raiz` (chamar depois de desenhar). */
export function ligarFileiras(raiz, { sentidoAlternado = true } = {}) {
  [...raiz.querySelectorAll("[data-fileira]")].forEach((el, i) => ligarUma(el, sentidoAlternado && i % 2 ? -1 : 1));
}

/** Para ou solta todas as fileiras (botão "Pausar"). */
export function pausarTodas(pausar) {
  pausaGeral = pausar;
  todas.forEach((f) => f.acordar());
}

function ligarUma(el, sentido) {
  if (el.dataset.ligada) return;
  el.dataset.ligada = "1";
  const lista = el.querySelector("[data-lista]");
  const secao = el.closest("section");
  const setas = secao?.querySelector("[data-setas]");

  let largura = 0; // largura de uma cópia da lista (para dar a volta sem pulo)
  let pos = 0;
  let anda = false;
  let visivel = false;
  let mouseEmCima = false;
  let comFoco = false;
  let paradaAte = 0;
  let ultimo = 0;
  let quadro = 0;

  function medir() {
    // volta para uma cópia só e vê se cabe
    lista.querySelectorAll("[data-copia]").forEach((x) => x.remove());
    const originais = [...lista.children];
    const sobra = lista.scrollWidth - el.clientWidth;
    // com 3 peças ou mais, a fileira anda mesmo que caiba (repete as peças); com 1 ou 2 fica parada
    anda = (sobra > 8 || originais.length >= 3) && !reduzirMovimento();
    if (setas) setas.hidden = sobra <= 8 && !anda;
    if (anda) {
      // cópias, para a fileira dar a volta sem pulo (somem para leitores de tela e para o Tab)
      const copiar = () => {
        for (const li of originais) {
          const c = li.cloneNode(true);
          c.dataset.copia = "1";
          c.setAttribute("aria-hidden", "true");
          c.querySelectorAll("[data-ligado]").forEach((x) => delete x.dataset.ligado);
          c.querySelectorAll("button, a").forEach((x) => x.setAttribute("tabindex", "-1"));
          lista.append(c);
        }
      };
      const antes = lista.scrollWidth;
      copiar();
      const umaVolta = lista.scrollWidth - antes;
      // cada "volta" precisa ser mais larga que a tela
      const vezes = Math.max(1, Math.ceil(el.clientWidth / umaVolta));
      for (let k = 2; k < vezes * 2; k++) copiar();
      largura = umaVolta * vezes;
      pos = sentido > 0 ? 0 : largura;
      el.scrollLeft = pos;
      ligarCartoes(lista);
    }
    acordar();
  }

  const parada = () => pausaGeral || mouseEmCima || comFoco || arrastando || Date.now() < paradaAte;

  function passo(t) {
    quadro = 0;
    if (!anda || !visivel) return;
    const dt = ultimo ? Math.min(64, t - ultimo) : 0;
    ultimo = t;
    if (!parada()) {
      pos += (sentido * VELOCIDADE * dt) / 1000;
      if (pos >= largura) pos -= largura;
      if (pos < 0) pos += largura;
      el.scrollLeft = pos;
    }
    quadro = requestAnimationFrame(passo);
  }

  function acordar() {
    if (quadro || !anda || !visivel) return;
    ultimo = 0;
    quadro = requestAnimationFrame(passo);
  }

  // rolagem feita pela pessoa (dedo, roda do mouse, setas): segue dali e dá a volta sem pulo
  el.addEventListener(
    "scroll",
    () => {
      if (Math.abs(el.scrollLeft - pos) < 2) return;
      pos = el.scrollLeft;
      if (anda && largura) {
        if (pos >= largura) el.scrollLeft = pos -= largura;
        else if (pos <= 0) el.scrollLeft = pos += largura;
      }
    },
    { passive: true },
  );

  el.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && (mouseEmCima = true));
  el.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    mouseEmCima = false;
    acordar();
  });
  el.addEventListener("touchstart", () => (paradaAte = Date.now() + 60_000), { passive: true });
  el.addEventListener("touchend", () => (paradaAte = Date.now() + ESPERA_TOQUE), { passive: true });
  el.addEventListener("focusin", () => (comFoco = true));
  el.addEventListener("focusout", () => {
    comFoco = false;
    acordar();
  });

  // arrastar com o mouse
  let arrastando = false;
  let inicioX = 0;
  let inicioScroll = 0;
  let moveu = false;
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    arrastando = true;
    moveu = false;
    inicioX = e.clientX;
    inicioScroll = el.scrollLeft;
  });
  window.addEventListener("pointermove", (e) => {
    if (!arrastando) return;
    const dx = e.clientX - inicioX;
    if (!moveu && Math.abs(dx) > 6) {
      moveu = true;
      el.classList.add("arrastando");
    }
    if (moveu) el.scrollLeft = inicioScroll - dx;
  });
  window.addEventListener("pointerup", () => {
    if (!arrastando) return;
    arrastando = false;
    el.classList.remove("arrastando");
    acordar();
  });
  // depois de arrastar, o clique não abre o produto
  el.addEventListener(
    "click",
    (e) => {
      if (!moveu) return;
      e.preventDefault();
      e.stopPropagation();
      moveu = false;
    },
    true,
  );

  setas?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-seta]");
    if (!b) return;
    paradaAte = Date.now() + ESPERA_TOQUE;
    el.scrollBy({ left: Number(b.dataset.seta) * el.clientWidth * 0.75, behavior: reduzirMovimento() ? "auto" : "smooth" });
  });

  new IntersectionObserver(([x]) => {
    visivel = x.isIntersecting;
    acordar();
  }).observe(el);

  let espera;
  window.addEventListener("resize", () => {
    clearTimeout(espera);
    espera = setTimeout(medir, 200);
  });
  todas.add({ acordar });
  medir();
  document.fonts?.ready.then(medir);
}
