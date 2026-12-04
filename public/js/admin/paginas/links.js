// Links de catálogo: escolhe alguns produtos e gera um endereço (/l/codigo) que mostra só eles para um cliente.
// Fica guardado quem criou. O dono pode fechar (o link passa a abrir o site normal) ou excluir.
// Pedido feito pelo link entra com "cliente de" = quem criou o link.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone, iconeWhatsapp } from "../../ui/icones.js";
import { abrirModal, botaoFechar } from "../../ui/modal.js";
import { dataCurta, moeda } from "../../comum/formato.js";
import { avisar, comBotao, estado, executar, tituloPagina } from "../comum.js";

const enderecoDo = (l) => `${location.origin}/l/${l.codigo}`;

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar("Link copiado.");
  } catch {
    prompt("Copie o link:", texto);
  }
}

/** Janela para montar (ou mudar) um link: nome + produtos marcados. */
function abrirMontador(link = null) {
  const produtos = [...estado.banco.produtos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const nomeCat = new Map(estado.banco.categorias.map((c) => [c.id, c.nome]));
  const marcados = new Set(link?.produtoIds ?? []);
  let busca = "";
  const { caixa, fechar, focar } = abrirModal({ rotulo: link ? "Editar link" : "Novo link de catálogo", largura: "max-w-2xl" });

  desenhar(
    caixa,
    html`<form class="flex min-h-0 flex-1 flex-col" data-form novalidate>
      <header class="flex items-center justify-between border-b border-borda px-5 py-4">
        <div><h2 class="text-lg font-semibold">${link ? "Editar link" : "Novo link de catálogo"}</h2><p class="text-xs text-texto-3">O cliente vê só os produtos marcados, e nada mais do site.</p></div>
        ${botaoFechar()}
      </header>
      <div class="space-y-4 border-b border-borda px-5 py-4">
        <div><label for="l-nome" class="rotulo">Nome do link (aparece como título para o cliente)</label><input id="l-nome" name="nome" class="campo" maxlength="80" value="${link?.nome ?? ""}" placeholder="Ex.: Lembrancinhas para a Ana" data-foco-inicial /></div>
        <div class="flex flex-wrap items-center gap-3">
          <div class="relative min-w-[200px] flex-1">
            ${icone("busca", 17, "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-3")}
            <input class="campo pl-10" placeholder="Buscar produto" aria-label="Buscar produto" data-busca />
          </div>
          <p class="numeros text-sm text-texto-2" data-contagem></p>
        </div>
      </div>
      <div class="rolagem-fina min-h-0 flex-1 overflow-y-auto px-5 py-3" data-lista></div>
      <footer class="flex justify-end gap-2 border-t border-borda px-5 py-4">
        <button type="button" class="botao botao-fantasma" data-acao="fechar">Cancelar</button>
        <button type="submit" class="botao botao-primario">${link ? "Salvar" : "Gerar link"}</button>
      </footer>
    </form>`,
  );
  focar();

  function desenharLista() {
    const termo = busca.trim().toLowerCase();
    const lista = produtos.filter((p) => !termo || p.nome.toLowerCase().includes(termo));
    $("[data-contagem]", caixa).textContent = `${marcados.size} ${marcados.size === 1 ? "produto marcado" : "produtos marcados"}`;
    desenhar(
      $("[data-lista]", caixa),
      html`<ul class="grid gap-2 sm:grid-cols-2">
        ${lista.map(
          (p) => html`<li>
            <label class="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition ${marcados.has(p.id) ? "border-azul bg-azul/10" : "border-borda hover:border-azul/50"}">
              <input type="checkbox" class="h-5 w-5 shrink-0 accent-azul" data-produto="${p.id}" ${marcados.has(p.id) ? html`checked` : ""} />
              <span class="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-superficie">${p.imagens[0] ? html`<img src="${p.imagens[0]}" alt="" class="h-full w-full object-contain" />` : icone("cubo", 20, "text-texto-3")}</span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">${p.nome}</span>
                <span class="numeros block text-xs text-texto-3">${moeda(p.preco)} · ${nomeCat.get(p.categoriaId) ?? "Sem categoria"}${p.ativo ? "" : " · escondido no site"}</span>
              </span>
            </label>
          </li>`,
        )}
      </ul>
      ${lista.length ? "" : html`<p class="py-8 text-center text-sm text-texto-3">Nenhum produto com esse nome.</p>`}`,
    );
  }

  caixa.addEventListener("input", (e) => {
    if (e.target.matches("[data-busca]")) {
      busca = e.target.value;
      desenharLista();
    }
  });
  caixa.addEventListener("change", (e) => {
    const id = e.target.dataset.produto;
    if (!id) return;
    if (e.target.checked) marcados.add(id);
    else marcados.delete(id);
    desenharLista();
  });
  $("[data-form]", caixa).addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!marcados.size) return avisar("Marque pelo menos um produto.", "erro");
    const nome = e.target.elements.nome.value;
    const r = await comBotao(e.target.querySelector("[type=submit]"), () =>
      link ? executar("editarLink", { id: link.id, nome, produtoIds: [...marcados] }, { mensagem: "Link salvo." }) : executar("criarLink", { nome, produtoIds: [...marcados] }),
    );
    if (!r) return;
    fechar();
    if (r.codigo) {
      const url = `${location.origin}/l/${r.codigo}`;
      await copiar(url);
      avisar(`Link criado e copiado: ${url}`, "info");
    }
  });
  desenharLista();
}

export function montar(main) {
  let filtro = "todos";
  desenhar(
    main,
    html`${tituloPagina(
        "Links de catálogo",
        "Escolha produtos e mande um link que mostra só eles para o cliente.",
        html`<button type="button" class="botao botao-primario" data-novo>${icone("mais", 18)} Novo link</button>`,
      )}
      <div class="mb-4 flex flex-wrap gap-1.5" data-filtros></div>
      <div class="space-y-3" data-lista></div>`,
  );

  function desenhar_() {
    const eu = estado.eu;
    const dono = eu?.papel === "dono";
    const links = estado.banco.links ?? [];
    const pessoas = [...new Map(links.map((l) => [l.criadoPor?.id ?? "?", l.criadoPor?.nome ?? "—"])).entries()];
    desenhar(
      $("[data-filtros]", main),
      html`${[["todos", "Todos"], ["meus", "Meus"], ...pessoas.filter(([id]) => id !== eu?.id).map(([id, nome]) => [id, `De ${nome}`])].map(
        ([id, rotulo]) =>
          html`<button type="button" data-filtro="${id}" aria-pressed="${String(filtro === id)}" class="min-h-[36px] cursor-pointer rounded-lg border px-3 text-sm transition ${filtro === id ? "border-azul bg-azul/20 text-white" : "border-borda-forte text-texto-2 hover:border-azul/50"}">${rotulo}</button>`,
      )}`,
    );
    const lista = links.filter((l) => filtro === "todos" || (filtro === "meus" ? l.criadoPor?.id === eu?.id : l.criadoPor?.id === filtro));
    const mapa = new Map(estado.banco.produtos.map((p) => [p.id, p]));
    const pedidosDo = (l) => estado.banco.pedidos.filter((p) => p.link?.codigo === l.codigo).length;
    desenhar(
      $("[data-lista]", main),
      lista.length === 0
        ? html`<div class="cartao p-10 text-center"><p class="font-semibold">Nenhum link ainda</p><p class="mt-1 text-sm text-texto-2">Crie um link, marque os produtos e mande para o cliente pelo WhatsApp.</p></div>`
        : html`${lista.map((l) => {
            const produtos = l.produtoIds.map((id) => mapa.get(id)).filter(Boolean);
            const aberto = l.status === "aberto";
            const meu = l.criadoPor?.id === eu?.id;
            const url = enderecoDo(l);
            return html`<article class="cartao p-4 md:p-5 ${aberto ? "" : "opacity-70"}">
              <div class="flex flex-wrap items-start gap-3">
                <div class="min-w-0 flex-1">
                  <h2 class="flex flex-wrap items-center gap-2 font-semibold">${l.nome}
                    ${aberto ? html`<span class="selo border-sucesso/40 bg-sucesso/12 text-sucesso">Aberto</span>` : html`<span class="selo border-borda-forte bg-superficie-3 text-texto-3">Fechado</span>`}
                  </h2>
                  <p class="mt-0.5 text-xs text-texto-3">Criado por ${l.criadoPor?.nome ?? "—"} em ${dataCurta(l.criadoEm)} · ${produtos.length} ${produtos.length === 1 ? "produto" : "produtos"} · ${pedidosDo(l)} ${pedidosDo(l) === 1 ? "pedido" : "pedidos"}</p>
                  <p class="numeros mt-2 truncate text-sm text-azul-claro">${url}</p>
                </div>
                <div class="flex flex-wrap gap-1">
                  ${aberto
                    ? html`<button type="button" class="botao botao-secundario h-9 text-sm" data-copiar="${l.id}">${icone("copiar", 15)} Copiar</button>
                        <a class="botao botao-whats h-9 text-sm" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(`Separei algumas peças da Trio3D para você: ${url}`)}">${iconeWhatsapp(16)} Enviar</a>
                        <a class="botao-icone h-9 w-9" href="${url}" target="_blank" rel="noopener" aria-label="Abrir o link" title="Ver como o cliente vê">${icone("externo", 16)}</a>`
                    : ""}
                  ${dono || meu ? html`<button type="button" class="botao-icone h-9 w-9" data-editar="${l.id}" aria-label="Editar ${l.nome}" title="Mudar produtos">${icone("editar", 16)}</button>` : ""}
                  ${dono
                    ? html`<button type="button" class="botao botao-fantasma h-9 text-sm" data-alternar="${l.id}">${aberto ? "Fechar link" : "Reabrir"}</button>
                        <button type="button" class="botao-icone h-9 w-9 hover:text-erro" data-excluir="${l.id}" aria-label="Excluir ${l.nome}">${icone("lixeira", 16)}</button>`
                    : ""}
                </div>
              </div>
              <ul class="sem-barra mt-3 flex gap-2 overflow-x-auto">
                ${produtos.map(
                  (p) => html`<li class="flex shrink-0 items-center gap-2 rounded-lg border border-borda bg-superficie px-2 py-1.5 text-xs">
                    <span class="grid h-7 w-7 place-items-center overflow-hidden rounded-md bg-fundo">${p.imagens[0] ? html`<img src="${p.imagens[0]}" alt="" class="h-full w-full object-contain" />` : icone("cubo", 14, "text-texto-3")}</span>
                    ${p.nome}
                  </li>`,
                )}
              </ul>
            </article>`;
          })}`,
    );
  }

  main.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const achar = (id) => estado.banco.links.find((l) => l.id === id);
    if (b.matches("[data-novo]")) abrirMontador();
    else if (b.dataset.filtro) {
      filtro = b.dataset.filtro;
      desenhar_();
    } else if (b.dataset.copiar) copiar(enderecoDo(achar(b.dataset.copiar)));
    else if (b.dataset.editar) abrirMontador(achar(b.dataset.editar));
    else if (b.dataset.alternar) {
      const l = achar(b.dataset.alternar);
      if (l.status === "aberto" && !confirm(`Fechar o link “${l.nome}”? Quem abrir vai cair no site normal.`)) return;
      comBotao(b, () => executar("alternarLink", { id: l.id }, { mensagem: l.status === "aberto" ? "Link fechado." : "Link reaberto." }));
    } else if (b.dataset.excluir) {
      const l = achar(b.dataset.excluir);
      if (confirm(`Excluir o link “${l.nome}”? Quem abrir vai cair no site normal.`)) comBotao(b, () => executar("excluirLink", { id: l.id }, { mensagem: "Link excluído." }));
    }
  });

  desenhar_();
  return { atualizar: desenhar_ };
}
