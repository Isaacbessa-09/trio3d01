// Configurações: contatos (2 WhatsApp + Instagram), categorias do catálogo e limpeza dos dados de exemplo.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone, iconeInstagram, iconeWhatsapp } from "../../ui/icones.js";
import { mascararTelefone } from "../../comum/telefone.js";
import { comBotao, estado, executar, tituloPagina } from "../comum.js";

export function montar(main) {
  let editando = null; // { id, nome, descricao }
  const cfg = estado.banco.config;

  desenhar(
    main,
    html`${tituloPagina("Configurações", "Contato, categorias do catálogo e dados de exemplo.")}
      <div class="grid gap-6 xl:grid-cols-2">
        <form class="cartao space-y-4 p-5 md:p-6" data-contato>
          <h2 class="font-semibold">Contato da loja</h2>
          <div><label for="w1" class="rotulo flex items-center gap-2">${iconeWhatsapp(15)} WhatsApp padrão (pedidos do carrinho)</label><input id="w1" name="whatsappPadrao" class="campo numeros" inputmode="tel" value="${mascararTelefone(cfg.whatsappPadrao)}" /></div>
          <div><label for="w2" class="rotulo flex items-center gap-2">${iconeWhatsapp(15)} WhatsApp de peças personalizadas (orçamentos)</label><input id="w2" name="whatsappPersonalizados" class="campo numeros" inputmode="tel" value="${mascararTelefone(cfg.whatsappPersonalizados)}" /></div>
          <div>
            <label for="ig" class="rotulo flex items-center gap-2">${iconeInstagram(15)} Instagram</label>
            <div class="relative"><span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-texto-3">@</span><input id="ig" name="instagram" class="campo pl-8" value="${cfg.instagram}" /></div>
          </div>
          <button type="submit" class="botao botao-primario">Salvar contato</button>
        </form>
        <section class="cartao p-5 md:p-6">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="font-semibold">Categorias</h2>
            <button type="button" class="botao botao-secundario h-10 min-h-0 text-sm" data-nova>${icone("mais", 16)} Nova</button>
          </div>
          <div data-editor></div>
          <ul class="divide-y divide-borda overflow-hidden rounded-2xl border border-borda" data-categorias></ul>
        </section>
        <div data-exemplos class="xl:col-span-2"></div>
      </div>`,
  );

  const contato = $("[data-contato]", main);
  for (const n of ["whatsappPadrao", "whatsappPersonalizados"]) contato.elements[n].addEventListener("input", (e) => (e.target.value = mascararTelefone(e.target.value)));
  contato.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = contato.elements;
    comBotao(contato.querySelector("[type=submit]"), () =>
      executar("salvarConfig", { whatsappPadrao: f.whatsappPadrao.value, whatsappPersonalizados: f.whatsappPersonalizados.value, instagram: f.instagram.value.replace(/^@/, "") }, { mensagem: "Contato salvo." }),
    );
  });

  function desenharEditor() {
    const alvo = $("[data-editor]", main);
    if (!editando) return (alvo.innerHTML = "");
    desenhar(
      alvo,
      html`<form class="mb-4 space-y-3 rounded-2xl border border-azul/40 bg-azul/5 p-4" data-form-categoria>
        <input class="campo" name="nome" placeholder="Nome (ex.: Peças para casa)" value="${editando.nome}" aria-label="Nome da categoria" />
        <input class="campo" name="descricao" placeholder="Descrição curta (aparece no catálogo)" value="${editando.descricao}" aria-label="Descrição da categoria" />
        <div class="flex gap-2">
          <button type="submit" class="botao botao-primario h-10 min-h-0 text-sm">Salvar</button>
          <button type="button" class="botao botao-fantasma h-10 min-h-0 text-sm" data-cancelar>Cancelar</button>
        </div>
      </form>`,
    );
    const f = $("[data-form-categoria]", alvo);
    f.elements.nome.focus();
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await comBotao(f.querySelector("[type=submit]"), () =>
        executar("salvarCategoria", { id: editando.id, nome: f.elements.nome.value, descricao: f.elements.descricao.value }, { mensagem: "Categoria salva." }),
      );
      if (r) {
        editando = null;
        desenharEditor();
      }
    });
  }

  function atualizar() {
    const b = estado.banco;
    const contagem = {};
    b.produtos.forEach((p) => (contagem[p.categoriaId] = (contagem[p.categoriaId] ?? 0) + 1));
    const categorias = [...b.categorias].sort((x, y) => x.ordem - y.ordem);
    desenhar(
      $("[data-categorias]", main),
      html`${categorias.map(
        (c, i) => html`<li class="flex items-center gap-2 px-3 py-2.5">
          <div class="flex flex-col">
            <button type="button" class="botao-icone h-6 w-8" data-mover="${c.id}" data-direcao="-1" ${i === 0 ? html`disabled` : ""} aria-label="Subir ${c.nome}">${icone("baixo", 15, "rotate-180")}</button>
            <button type="button" class="botao-icone h-6 w-8" data-mover="${c.id}" data-direcao="1" ${i === categorias.length - 1 ? html`disabled` : ""} aria-label="Descer ${c.nome}">${icone("baixo", 15)}</button>
          </div>
          <div class="min-w-0 flex-1"><p class="truncate text-sm font-medium">${c.nome}</p><p class="truncate text-xs text-texto-3">${contagem[c.id] ?? 0} produtos · ${c.descricao}</p></div>
          <button type="button" class="botao-icone h-9 w-9" data-editar="${c.id}" aria-label="Editar ${c.nome}">${icone("editar", 16)}</button>
          <button type="button" class="botao-icone h-9 w-9 hover:text-erro" data-excluir="${c.id}" aria-label="Excluir ${c.nome}">${icone("lixeira", 16)}</button>
        </li>`,
      )}`,
    );
    const temExemplos = b.pedidos.some((p) => p.id.startsWith("demo-")) || b.movimentos.some((m) => m.id.startsWith("demo-"));
    desenhar(
      $("[data-exemplos]", main),
      temExemplos
        ? html`<section class="cartao border-alerta/30 p-5 md:p-6">
            <h2 class="font-semibold">Dados de exemplo</h2>
            <p class="mt-1 text-sm leading-6 text-texto-2">O sistema veio com pedidos, clientes e lançamentos de exemplo para o painel não abrir vazio. Quando for começar a usar de verdade, apague tudo de uma vez. Os produtos de exemplo continuam (edite ou exclua um por um).</p>
            <button type="button" class="botao botao-secundario mt-4 border-alerta/50 text-alerta" data-limpar>${icone("lixeira", 17)} Apagar dados de exemplo</button>
          </section>`
        : "",
    );
  }

  main.addEventListener("click", (e) => {
    const alvo = e.target.closest("button");
    if (!alvo) return;
    const cats = estado.banco.categorias;
    if (alvo.matches("[data-nova]")) {
      editando = { id: "", nome: "", descricao: "" };
      desenharEditor();
    } else if (alvo.matches("[data-cancelar]")) {
      editando = null;
      desenharEditor();
    } else if (alvo.dataset.editar) {
      const c = cats.find((x) => x.id === alvo.dataset.editar);
      editando = { id: c.id, nome: c.nome, descricao: c.descricao };
      desenharEditor();
    } else if (alvo.dataset.mover) {
      comBotao(alvo, () => executar("moverCategoria", { id: alvo.dataset.mover, direcao: Number(alvo.dataset.direcao) }));
    } else if (alvo.dataset.excluir) {
      const c = cats.find((x) => x.id === alvo.dataset.excluir);
      if (confirm(`Excluir a categoria “${c.nome}”?`)) comBotao(alvo, () => executar("excluirCategoria", { id: c.id }, { mensagem: "Categoria excluída." }));
    } else if (alvo.matches("[data-limpar]")) {
      if (confirm("Apagar todos os pedidos, clientes e lançamentos de exemplo? Isso não pode ser desfeito."))
        comBotao(alvo, () => executar("limparDadosExemplo", {}, { mensagem: "Dados de exemplo apagados." }));
    }
  });

  atualizar();
  return { atualizar };
}
