// Página da loja: abertura, cabeçalho, herói 3D, catálogo em fileiras por categoria, carrinho e conta.

import { $, api, desenhar, html, reduzirMovimento } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { criarVisualizador } from "../ui/visualizador.js";
import { moeda } from "../comum/formato.js";
import { formatarTelefone } from "../comum/telefone.js";
import { carrinho, catalogo, conta } from "./estado.js";
import { cartaoProduto, ligarCartoes } from "./cartao.js";
import { fileira, ligarFileiras, pausarTodas } from "./fileiras.js";
import { abrir, abrirCarrinhoComBarra, atualizarContadores, ligarCliquesProdutos } from "./acoes.js";
import { abrirConta } from "./conta.js";
import { ligarOrcamento } from "./orcamento.js";

// ---------- Abertura ----------
function ligarIntro() {
  const intro = $("#intro");
  const raiz = document.documentElement;
  if (!raiz.classList.contains("intro-ativa")) return intro.remove();
  const reduzir = reduzirMovimento();
  let terminou = false;
  const terminar = (atraso) => {
    if (terminou) return;
    terminou = true;
    intro.classList.add("intro-sai");
    setTimeout(() => {
      intro.remove();
      raiz.classList.remove("intro-ativa");
      try {
        sessionStorage.setItem("trio3d:intro-vista", "1");
      } catch {
        /* ignora */
      }
    }, atraso);
  };
  const t = setTimeout(() => terminar(600), reduzir ? 1100 : 2400);
  const pular = () => {
    clearTimeout(t);
    terminar(550);
  };
  intro.addEventListener("click", pular);
  $("#intro-pular").addEventListener("click", (e) => {
    e.stopPropagation();
    pular();
  });
}

// ---------- Cabeçalho ----------
function ligarCabecalho() {
  const cab = $("#cabecalho");
  const f = () => {
    const rolou = window.scrollY > 24;
    cab.classList.toggle("cabecalho-solido", rolou);
    cab.classList.toggle("border-transparent", !rolou);
  };
  f();
  window.addEventListener("scroll", f, { passive: true });
  $("#botao-conta").addEventListener("click", abrirConta);
  $("#botao-carrinho").addEventListener("click", abrirCarrinhoComBarra);

  const mostrarConta = (c) => {
    $("#nome-conta").textContent = c?.nome ? c.nome.split(" ")[0] : "Entrar";
    $("#botao-conta").setAttribute("aria-label", c ? `Minha conta, ${c.nome}` : "Entrar");
  };
  mostrarConta(conta.obter());
  conta.ouvir(mostrarConta);
}

// ---------- Herói ----------
function desenharHeroi(produtos) {
  const p = produtos.find((x) => x.destaque && x.modelo3d) ?? produtos.find((x) => x.modelo3d);
  if (!p) return;
  criarVisualizador($("#heroi-3d"), { src: p.modelo3d, alt: `${p.nome} em 3D`, dimensoes: p.dimensoes, ar: false, orbita: "30deg 76deg 150%" });
  const b = $("#heroi-destaque");
  desenhar(
    b,
    html`<span><span class="block text-[11px] uppercase tracking-wider text-texto-3">Em destaque</span><span class="block text-sm font-semibold">${p.nome}</span></span>
      <span class="numeros font-display text-sm text-azul-claro">${moeda(p.preco)}</span>
      ${icone("direita", 18, "text-texto-2")}`,
  );
  b.hidden = false;
  b.addEventListener("click", () => abrir(p));
}

// ---------- Catálogo: uma fileira por categoria ----------
const semAcento = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function ligarCatalogo(produtos, categorias) {
  const nomeCategoria = (p) => catalogo.nomeCategoria.get(p.categoriaId);
  const grupos = categorias
    .map((c) => ({ id: c.id, titulo: c.nome, descricao: c.descricao, produtos: produtos.filter((p) => p.categoriaId === c.id) }))
    .filter((g) => g.produtos.length);
  const soltos = produtos.filter((p) => !catalogo.nomeCategoria.has(p.categoriaId));
  if (soltos.length) grupos.push({ id: "outros", titulo: "Outros", descricao: "", produtos: soltos });

  const alvo = $("#fileiras");
  if (!grupos.length) {
    desenhar(alvo, html`<p class="mx-auto max-w-7xl px-4 text-center text-texto-2">Nenhum produto no catálogo ainda.</p>`);
    return;
  }
  // dentro da fileira o nome da categoria já está no título, então o cartão não repete
  desenhar(alvo, html`${grupos.map((g) => fileira(g))}`);
  ligarCartoes(alvo);
  ligarCliquesProdutos(alvo);
  ligarFileiras(alvo);

  // atalhos das categorias (pílulas) logo abaixo do título
  desenhar(
    $("#atalhos-categorias"),
    html`${grupos.map(
      (g) => html`<a href="#cat-${g.id}" class="flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl border border-borda bg-superficie/70 px-4 text-sm font-medium text-texto-2 transition hover:border-azul/50 hover:text-texto">${g.titulo}<span class="numeros rounded-md bg-superficie-3 px-1.5 text-[11px] text-texto-3">${g.produtos.length}</span></a>`,
    )}`,
  );

  const botao = $("#pausar-fileiras");
  botao.addEventListener("click", () => {
    const pausar = botao.getAttribute("aria-pressed") !== "true";
    botao.setAttribute("aria-pressed", String(pausar));
    botao.textContent = pausar ? "Continuar" : "Pausar";
    pausarTodas(pausar);
  });

  // busca: troca as fileiras por uma grade com o que achou
  const resultado = $("#resultado-busca");
  ligarCliquesProdutos(resultado);
  let espera;
  $("#busca").addEventListener("input", (e) => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const termo = semAcento(e.target.value.trim());
      alvo.hidden = Boolean(termo);
      resultado.hidden = !termo;
      if (!termo) return;
      const achados = produtos.filter((p) => semAcento(`${p.nome} ${p.resumo} ${p.material} ${nomeCategoria(p) ?? ""}`).includes(termo));
      desenhar(
        resultado,
        achados.length
          ? html`<p class="mb-4 text-sm text-texto-2">${achados.length} ${achados.length === 1 ? "peça encontrada" : "peças encontradas"}</p>
              <ul class="grid grid-cols-2 items-start gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                ${achados.map((p) => html`<li>${cartaoProduto(p, nomeCategoria(p))}</li>`)}
              </ul>`
          : html`<div class="rounded-3xl border border-dashed border-borda-forte p-12 text-center">
              ${icone("busca", 32, "mx-auto text-texto-3")}
              <p class="mt-3 font-semibold">Nada encontrado para “${e.target.value}”</p>
              <p class="mt-1 text-sm text-texto-2">Não achou? A gente imprime sob encomenda.</p>
              <a href="#orcamento" class="botao botao-secundario mt-5">Pedir orçamento</a>
            </div>`,
      );
      ligarCartoes(resultado);
    }, 140);
  });
}

// ---------- Contatos, menu e rodapé ----------
function desenharContatos({ contato, categorias }) {
  const wa = (tel) => `https://wa.me/55${tel}`;
  const a1 = $("#link-whats-padrao"), a2 = $("#link-whats-personalizados");
  a1.href = wa(contato.whatsappPadrao);
  a1.querySelector("[data-telefone]").textContent = formatarTelefone(contato.whatsappPadrao);
  a2.href = wa(contato.whatsappPersonalizados);
  a2.querySelector("[data-telefone]").textContent = formatarTelefone(contato.whatsappPersonalizados);
  const ig = $("#link-instagram");
  ig.href = `https://instagram.com/${contato.instagram}`;
  ig.querySelector("span").textContent = `@${contato.instagram}`;
  $("#ano").textContent = new Date().getFullYear();

  desenhar(
    $("#nav-categorias"),
    html`${categorias.slice(0, 3).map(
      (c) => html`<a href="#cat-${c.id}" class="rounded-lg px-3 py-2 text-sm text-texto-2 transition hover:bg-superficie-2 hover:text-texto">${c.nome}</a>`,
    )}`,
  );
  desenhar(
    $("#rodape-categorias"),
    html`${categorias.map((c) => html`<li><a href="#cat-${c.id}" class="hover:text-texto">${c.nome}</a></li>`)}`,
  );
}

// ---------- Início ----------
async function iniciar() {
  ligarIntro();
  ligarCabecalho();
  ligarOrcamento();
  $("#barra-carrinho").addEventListener("click", (e) => e.target.closest("[data-abrir-carrinho]") && abrirCarrinhoComBarra());
  carrinho.ouvir(atualizarContadores);

  let dados;
  try {
    dados = await api("/api/loja");
  } catch {
    desenhar(
      $("#fileiras"),
      html`<div class="rounded-3xl border border-dashed border-borda-forte p-12 text-center">
        <p class="font-semibold">Não conseguimos carregar o catálogo agora.</p>
        <p class="mt-1 text-sm text-texto-2">Atualize a página ou fale com a gente pelo WhatsApp.</p>
        <a href="/" class="botao botao-secundario mt-5">Tentar de novo</a>
      </div>`,
    );
    return;
  }
  const { produtos, categorias, contato } = dados;
  Object.assign(catalogo, {
    produtos,
    categorias,
    contato,
    mapa: new Map(produtos.map((p) => [p.id, p])),
    nomeCategoria: new Map(categorias.map((c) => [c.id, c.nome])),
  });

  desenharContatos(dados);
  desenharHeroi(produtos);
  ligarCatalogo(produtos, categorias);
  atualizarContadores();

  const slug = new URLSearchParams(location.search).get("produto");
  const p = slug && produtos.find((x) => x.slug === slug);
  if (p) abrir(p);
}

iniciar();
