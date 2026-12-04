// Página de link de catálogo (/l/codigo): mostra só os produtos que o sócio escolheu para um cliente.
// Link fechado ou que não existe: volta para o site normal.

import { $, api, desenhar, html } from "../ui/dom.js";
import { carrinho, catalogo, contexto } from "./estado.js";
import { cartaoProduto, ligarCartoes } from "./cartao.js";
import { abrir, abrirCarrinhoComBarra, atualizarContadores, ligarCliquesProdutos } from "./acoes.js";

async function iniciar() {
  const codigo = (location.pathname.match(/^\/l\/([\w-]+)/)?.[1] ?? new URLSearchParams(location.search).get("c") ?? "").toLowerCase();
  if (!codigo) return location.replace("/");

  let dados;
  try {
    dados = await api(`/api/loja?link=${encodeURIComponent(codigo)}`);
  } catch {
    desenhar($("#grade-link"), html`<p class="rounded-2xl border border-dashed border-borda-forte p-10 text-center text-texto-2">Não conseguimos carregar agora. Atualize a página.</p>`);
    return;
  }
  if (dados.fechado) return location.replace("/");

  const { produtos, categorias, contato, link } = dados;
  contexto.link = link.codigo;
  Object.assign(catalogo, {
    produtos,
    categorias,
    contato,
    mapa: new Map(produtos.map((p) => [p.id, p])),
    nomeCategoria: new Map(categorias.map((c) => [c.id, c.nome])),
  });

  $("#titulo-link").textContent = link.nome;
  document.title = `${link.nome} · Trio3D`;
  const grade = $("#grade-link");
  desenhar(
    grade,
    produtos.length
      ? html`<ul class="grid grid-cols-2 items-start gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          ${produtos.map((p, i) => html`<li class="aviso-entra" style="animation-delay:${Math.min(i, 12) * 45}ms">${cartaoProduto(p, catalogo.nomeCategoria.get(p.categoriaId))}</li>`)}
        </ul>`
      : html`<p class="rounded-2xl border border-dashed border-borda-forte p-10 text-center text-texto-2">Esse link ainda não tem produtos.</p>`,
  );
  ligarCartoes(grade);
  ligarCliquesProdutos(grade);

  $("#botao-carrinho").addEventListener("click", abrirCarrinhoComBarra);
  $("#barra-carrinho").addEventListener("click", (e) => e.target.closest("[data-abrir-carrinho]") && abrirCarrinhoComBarra());
  carrinho.ouvir(atualizarContadores);
  atualizarContadores();

  const slug = new URLSearchParams(location.search).get("produto");
  const p = slug && produtos.find((x) => x.slug === slug);
  if (p) abrir(p);
}

iniciar();
