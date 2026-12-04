// Ações da loja usadas na página principal e na página de link (/l/codigo):
// contador e barra do carrinho, produto aberto, "+" rápido e o item voando até o carrinho.

import { $, desenhar, html, reduzirMovimento } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { moeda } from "../comum/formato.js";
import { adicionarAoCarrinho, carrinho, catalogo } from "./estado.js";
import { abrirProduto } from "./produto.js";
import { abrirCarrinho } from "./carrinho.js";

// ---------- Carrinho (contador, barra no celular, animação) ----------
export function atualizarContadores() {
  const itens = carrinho.obter();
  const qtd = itens.reduce((s, i) => s + i.quantidade, 0);
  const total = itens.reduce((s, i) => s + (catalogo.mapa.get(i.produtoId)?.preco ?? 0) * i.quantidade, 0);
  const contador = $("#contador-carrinho");
  contador.textContent = qtd;
  contador.hidden = qtd === 0;
  $("#botao-carrinho").setAttribute("aria-label", `Carrinho, ${qtd} ${qtd === 1 ? "item" : "itens"}`);

  const barra = $("#barra-carrinho");
  const gavetaAberta = Boolean(document.querySelector(".gaveta"));
  barra.hidden = qtd === 0 || gavetaAberta;
  if (!barra.hidden)
    desenhar(
      barra,
      html`<button type="button" data-abrir-carrinho class="aviso-entra vidro flex h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 shadow-[0_10px_40px_-10px_rgba(31,139,255,.7)]">
        <span class="grid h-9 w-9 place-items-center rounded-xl bg-azul-forte text-white">${icone("carrinho", 18)}</span>
        <span class="flex-1 text-left text-sm">
          <span class="font-semibold">${qtd} ${qtd === 1 ? "item" : "itens"}</span>
          <span class="numeros block text-xs text-texto-2">${moeda(total)}</span>
        </span>
        <span class="text-sm font-semibold text-azul-claro">Ver carrinho</span>
        ${icone("direita", 18, "text-azul-claro")}
      </button>`,
    );
}

export function abrirCarrinhoComBarra() {
  abrirCarrinho({ aoFechar: atualizarContadores });
  atualizarContadores();
}

/** Item voando até o ícone do carrinho. `origem` é um elemento ou um retângulo (getBoundingClientRect). */
export function voar(origem, imagem) {
  const alvo = $("#botao-carrinho");
  alvo.classList.remove("pulsar");
  void alvo.offsetWidth;
  if (!origem || reduzirMovimento()) return alvo.classList.add("pulsar");
  const a = origem instanceof Element ? origem.getBoundingClientRect() : origem, b = alvo.getBoundingClientRect();
  const voo = document.createElement("div");
  voo.className = "voo";
  if (imagem) voo.style.backgroundImage = `url("${imagem}")`;
  else voo.style.background = "radial-gradient(circle,#5cb8ff,#0b63e5 60%,transparent 70%)";
  const x0 = a.left + a.width / 2 - 28, y0 = a.top + a.height / 2 - 28;
  const x1 = b.left + b.width / 2 - 28, y1 = b.top + b.height / 2 - 28;
  Object.assign(voo.style, { left: `${x0}px`, top: `${y0}px` });
  document.body.appendChild(voo);
  voo
    .animate(
      [
        { transform: "translate(0,0) scale(1.4)", opacity: 1 },
        { transform: `translate(${(x1 - x0) * 0.5}px, ${(y1 - y0) * 0.5 - 120}px) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x1 - x0}px, ${y1 - y0}px) scale(0.25)`, opacity: 0.2 },
      ],
      { duration: 750, easing: "cubic-bezier(.5,0,.3,1)" },
    )
    .finished.then(() => {
      voo.remove();
      alvo.classList.add("pulsar");
    });
}

// ---------- Produto aberto (com link direto /?produto=slug) ----------
export function abrir(p) {
  const url = new URL(location.href);
  url.searchParams.set("produto", p.slug);
  history.replaceState(null, "", url);
  abrirProduto(p, catalogo.nomeCategoria.get(p.categoriaId) ?? "", {
    // a janela do produto já fechou: a peça sai de onde ela estava e voa até o carrinho
    aoAdicionar: (prod, cor, qtd, personalizacao, origem) => {
      adicionarAoCarrinho(prod.id, cor, qtd, personalizacao);
      voar(origem, prod.imagens[0]);
    },
    aoFechar: () => {
      const u = new URL(location.href);
      u.searchParams.delete("produto");
      history.replaceState(null, "", u);
    },
  });
}

/** Cliques em cartões (abrir / adicionar rápido) dentro de `raiz`. */
export function ligarCliquesProdutos(raiz) {
  raiz.addEventListener("click", (e) => {
    const b = e.target.closest("[data-acao]");
    if (!b) return;
    const p = catalogo.mapa.get(b.dataset.id);
    if (!p) return;
    if (b.dataset.acao === "abrir") abrir(p);
    if (b.dataset.acao === "adicionar") {
      e.stopPropagation();
      // peça personalizável abre a janela, para a pessoa contar o que quer mudar
      if (p.personalizavel) return abrir(p);
      adicionarAoCarrinho(p.id, p.cores[0] ?? "", 1);
      voar(b.closest("[data-cartao]")?.querySelector("[data-imagem]"), p.imagens[0]);
    }
  });
}

