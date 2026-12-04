// Orçamentos recebidos pela seção "Peça personalizada": imagens, descrição, situação, valor e resposta no WhatsApp.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone, iconeWhatsapp } from "../../ui/icones.js";
import { abrirModal, botaoFechar } from "../../ui/modal.js";
import { NOMES_STATUS_ORCAMENTO, dataHora, moeda } from "../../comum/formato.js";
import { formatarTelefone, linkWhatsapp } from "../../comum/telefone.js";
import { STATUS_ORCAMENTO } from "../../comum/tipos.js";
import { comBotao, estado, executar, irPara, seloOrcamento, tituloPagina } from "../comum.js";

const paraNumero = (t) => Number(String(t).replace(/\./g, "").replace(",", ".")) || null;

export function montar(main, params) {
  let detalhe = null;
  let saindo = false;
  desenhar(main, html`${tituloPagina("Orçamentos", "Pedidos de peças personalizadas, com as imagens de referência que o cliente mandou.")}<div data-lista></div>`);

  function desenharLista() {
    const lista = [...estado.banco.orcamentos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    desenhar(
      $("[data-lista]", main),
      lista.length === 0
        ? html`<div class="cartao grid place-items-center p-12 text-center">
            <span class="grid h-14 w-14 place-items-center rounded-2xl bg-azul/10 text-azul-claro">${icone("orcamento", 26)}</span>
            <p class="mt-4 font-semibold">Nenhum pedido de orçamento ainda</p>
            <p class="mt-1 max-w-sm text-sm text-texto-2">Quando um cliente mandar referência e descrição pela seção “Peça personalizada” do catálogo, ele aparece aqui.</p>
          </div>`
        : html`<ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            ${lista.map(
              (o) => html`<li><button type="button" data-abrir="${o.id}" class="cartao relative flex h-full w-full cursor-pointer flex-col overflow-hidden text-left transition hover:border-azul/50">
                ${!o.visto ? html`<span class="absolute right-4 top-4 h-2.5 w-2.5 rounded-full bg-azul-claro shadow-[0_0_10px_#1f8bff]" aria-label="Não visto"></span>` : ""}
                <div class="flex h-36 gap-0.5 bg-fundo">
                  ${o.imagens.length
                    ? o.imagens.slice(0, 3).map((src) => html`<img src="${src}" alt="" loading="lazy" class="h-full min-w-0 flex-1 object-cover" />`)
                    : html`<div class="grid flex-1 place-items-center text-texto-3">${icone("imagem", 28)}</div>`}
                </div>
                <div class="flex flex-1 flex-col p-4">
                  <div class="flex items-center justify-between gap-2"><span class="font-display text-xs tracking-widest text-texto-3">#${o.numero}</span>${seloOrcamento(o.status)}</div>
                  <p class="mt-2 font-semibold">${o.nome}</p>
                  <p class="mt-1 line-clamp-2 text-sm text-texto-2">${o.descricao}</p>
                  <p class="mt-auto pt-3 text-xs text-texto-3">${dataHora(o.criadoEm)}${o.valor ? ` · ${moeda(o.valor)}` : ""}</p>
                </div>
              </button></li>`,
            )}
          </ul>`,
    );
  }

  function abrirDetalhe(id) {
    const o = estado.banco.orcamentos.find((x) => x.id === id);
    if (!o) return;
    if (!o.visto) executar("marcarVistos", { tipo: "orcamentos", ids: [id] });
    const { caixa, fechar } = abrirModal({
      rotulo: `Orçamento ${o.numero}`,
      largura: "max-w-3xl",
      aoFechar: () => {
        detalhe = null;
        if (params.abrir && !saindo) irPara("orcamentos");
      },
    });
    desenhar(
      caixa,
      html`<header class="flex items-center gap-3 border-b border-borda px-6 py-4">
          <div class="flex-1"><p class="font-display text-xs tracking-widest text-azul-claro">ORÇAMENTO #${o.numero}</p><p class="text-xs text-texto-3">${dataHora(o.criadoEm)}</p></div>
          ${botaoFechar()}
        </header>
        <div class="rolagem-fina grid gap-6 overflow-y-auto p-6 md:grid-cols-2">
          <div class="space-y-3">
            ${o.imagens.length === 0 ? html`<p class="rounded-2xl border border-dashed border-borda-forte p-8 text-center text-sm text-texto-3">Sem imagens de referência.</p>` : ""}
            ${o.imagens.map((src, i) => html`<a href="${src}" target="_blank" rel="noopener noreferrer" class="block overflow-hidden rounded-2xl border border-borda"><img src="${src}" alt="Referência ${i + 1}" class="w-full" /></a>`)}
          </div>
          <div class="space-y-5">
            <div><p class="text-lg font-semibold">${o.nome}</p><p class="numeros text-sm text-texto-2">${formatarTelefone(o.telefone)}</p></div>
            <div><p class="rotulo">O que o cliente quer</p><p class="whitespace-pre-line rounded-2xl border border-borda bg-superficie p-4 text-sm leading-6">${o.descricao}</p></div>
            <dl class="grid grid-cols-3 gap-2 text-sm">
              <div class="rounded-xl border border-borda bg-superficie p-3"><dt class="text-xs text-texto-3">Medidas</dt><dd>${o.medidas || "—"}</dd></div>
              <div class="rounded-xl border border-borda bg-superficie p-3"><dt class="text-xs text-texto-3">Quantidade</dt><dd class="numeros">${o.quantidade}</dd></div>
              <div class="rounded-xl border border-borda bg-superficie p-3"><dt class="text-xs text-texto-3">Cor</dt><dd>${o.cor || "—"}</dd></div>
            </dl>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="rotulo" for="st-orc">Situação</label>
                <select id="st-orc" class="campo">${STATUS_ORCAMENTO.map((s) => html`<option value="${s}" ${s === o.status ? html`selected` : ""}>${NOMES_STATUS_ORCAMENTO[s]}</option>`)}</select>
              </div>
              <div>
                <label class="rotulo" for="valor-orc">Valor (R$)</label>
                <input id="valor-orc" class="campo numeros" inputmode="decimal" placeholder="0,00" value="${o.valor ? String(o.valor).replace(".", ",") : ""}" />
              </div>
            </div>
            <a href="#/precificacao?orcamento=${o.id}" class="flex items-center gap-2 text-sm text-azul-claro hover:underline">${icone("calculadora", 16)} Calcular o preço na precificação</a>
            <div class="flex flex-col gap-2 sm:flex-row">
              <button type="button" class="botao botao-primario flex-1" data-salvar>Salvar</button>
              <a href="#" target="_blank" rel="noopener noreferrer" class="botao botao-whats flex-1" data-responder>${iconeWhatsapp(18)} Responder</a>
            </div>
            <button type="button" class="botao botao-fantasma w-full text-erro" data-excluir>${icone("lixeira", 17)} Excluir</button>
          </div>
        </div>`,
    );
    const valor = $("#valor-orc", caixa);
    const responder = $("[data-responder]", caixa);
    const atualizarLink = () => {
      const v = paraNumero(valor.value);
      responder.href = linkWhatsapp(o.telefone, `Olá, ${o.nome.split(" ")[0]}! Aqui é da Trio3D sobre o seu orçamento #${o.numero}.${v ? ` O valor fica ${moeda(v)}.` : ""}`);
    };
    valor.addEventListener("input", atualizarLink);
    atualizarLink();
    $("[data-salvar]", caixa).addEventListener("click", (e) =>
      comBotao(e.currentTarget, () => executar("atualizarOrcamento", { id, status: $("#st-orc", caixa).value, valor: paraNumero(valor.value) }, { mensagem: "Orçamento salvo." })),
    );
    $("[data-excluir]", caixa).addEventListener("click", async (e) => {
      if (!confirm(`Excluir o orçamento #${o.numero}?`)) return;
      const r = await comBotao(e.currentTarget, () => executar("excluirOrcamento", { id }, { mensagem: "Orçamento excluído." }));
      if (r) fechar();
    });
    detalhe = { fechar };
  }

  main.addEventListener("click", (e) => {
    const a = e.target.closest("[data-abrir]");
    if (a) abrirDetalhe(a.dataset.abrir);
  });
  desenharLista();
  if (params.abrir) abrirDetalhe(params.abrir);
  return {
    atualizar: desenharLista,
    destruir() {
      saindo = true;
      detalhe?.fechar();
    },
  };
}
