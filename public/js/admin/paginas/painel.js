// Painel (dashboard): faturamento, custo, lucro, dinheiro tirado para investir, gráfico de 6 meses e mais vendidos.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone } from "../../ui/icones.js";
import { moeda, tempoRelativo } from "../../comum/formato.js";
import { NOMES_PERIODO, maisVendidos, resumo, serieMensal } from "../../comum/financeiro.js";
import { estado, seloPedido, tituloPagina } from "../comum.js";
import { montarGrafico } from "../grafico.js";

const kpi = (rotulo, valor, ic, detalhe, destaque) =>
  html`<div class="cartao relative overflow-hidden p-5 ${destaque ? "border-azul/40 shadow-[0_20px_60px_-30px_rgba(31,139,255,.8)]" : ""}">
    ${destaque ? html`<div class="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-azul/20 blur-2xl"></div>` : ""}
    <div class="relative flex items-center justify-between">
      <p class="text-sm text-texto-2">${rotulo}</p>
      <span class="grid h-9 w-9 place-items-center rounded-xl bg-superficie-3 text-azul-claro">${icone(ic, 18)}</span>
    </div>
    <p class="numeros relative mt-3 font-display text-[22px] text-white">${valor}</p>
    ${detalhe ? html`<p class="relative mt-1 text-xs text-texto-3">${detalhe}</p>` : ""}
  </div>`;

export function montar(main, params) {
  const periodo = Object.keys(NOMES_PERIODO).includes(params.periodo) ? params.periodo : "mes";

  function atualizar() {
    const banco = estado.banco;
    const r = resumo(banco, periodo);
    const top = maisVendidos(banco, periodo);
    const maxTop = Math.max(1, ...top.map((t) => t.receita));
    const recentes = [...banco.pedidos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 6);

    desenhar(
      main,
      html`${tituloPagina(
          "Painel",
          "Como está o negócio no período escolhido.",
          html`<div class="flex rounded-xl border border-borda bg-superficie p-1" role="tablist" aria-label="Período">
            ${Object.keys(NOMES_PERIODO).map(
              (p) => html`<a href="#/painel?periodo=${p}" role="tab" aria-selected="${String(p === periodo)}" class="rounded-lg px-3 py-2 text-xs font-medium transition ${p === periodo ? "bg-azul-forte text-white shadow-[0_0_16px_-4px_#1f8bff]" : "text-texto-2 hover:text-texto"}">${NOMES_PERIODO[p]}</a>`,
            )}
          </div>`,
        )}
        ${r.pendentes
          ? html`<a href="#/pedidos?status=novo" class="mb-6 flex items-center gap-3 rounded-2xl border border-azul/40 bg-azul/10 px-4 py-3 text-sm transition hover:bg-azul/15">
              ${icone("sino", 18, "text-azul-claro")}
              <span class="flex-1"><strong>${r.pendentes}</strong> ${r.pendentes === 1 ? "pedido novo esperando" : "pedidos novos esperando"} confirmação.</span>
              ${icone("direita", 18, "text-azul-claro")}
            </a>`
          : ""}
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          ${kpi("Faturamento", moeda(r.faturamento), "tendencia", `${r.pedidos} vendas · ticket médio ${moeda(r.ticketMedio)}`, true)}
          ${kpi("Custo", moeda(r.custo), "queda", `Produção ${moeda(r.custoVendas)} · despesas ${moeda(r.despesas)}`)}
          ${kpi("Lucro", moeda(r.lucro), "dinheiro", `Margem de ${(r.margem * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`)}
          ${kpi("Tirado para investir", moeda(r.investimentos), "foguete", `Caixa do período: ${moeda(r.caixa)}`)}
        </div>
        <div class="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <section class="cartao p-5">
            <div class="mb-4 flex items-center justify-between">
              <h2 class="font-semibold">Últimos 6 meses</h2>
              <a href="#/financeiro" class="text-xs text-azul-claro hover:underline">Lançar despesa ou investimento</a>
            </div>
            <div data-grafico></div>
          </section>
          <section class="cartao p-5">
            <h2 class="font-semibold">Mais vendidos</h2>
            <p class="text-xs text-texto-3">${NOMES_PERIODO[periodo]}, por faturamento</p>
            ${top.length === 0
              ? html`<p class="mt-8 text-center text-sm text-texto-3">Sem vendas no período.</p>`
              : html`<ul class="mt-4 space-y-3.5">
                  ${top.map(
                    (t) => html`<li>
                      <div class="flex items-baseline justify-between gap-3 text-sm"><span class="truncate">${t.nome}</span><span class="numeros shrink-0 text-texto-2">${moeda(t.receita)}</span></div>
                      <div class="mt-1.5 flex items-center gap-2">
                        <div class="h-2 flex-1 overflow-hidden rounded-full bg-superficie-3"><div class="h-full rounded-full bg-azul" style="width:${(t.receita / maxTop) * 100}%"></div></div>
                        <span class="numeros w-12 text-right text-xs text-texto-3">${t.quantidade} un.</span>
                      </div>
                    </li>`,
                  )}
                </ul>`}
          </section>
        </div>
        <section class="cartao mt-6 overflow-hidden">
          <div class="flex items-center justify-between px-5 py-4">
            <h2 class="font-semibold">Pedidos recentes</h2>
            <a href="#/pedidos" class="text-xs text-azul-claro hover:underline">Ver todos</a>
          </div>
          ${recentes.length
            ? html`<ul class="divide-y divide-borda border-t border-borda">
                ${recentes.map(
                  (p) => html`<li><a href="#/pedidos?abrir=${p.id}" class="flex items-center gap-4 px-5 py-3 transition hover:bg-superficie-2">
                    <span class="numeros w-14 font-display text-xs text-texto-3">#${p.numero}</span>
                    <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">${p.clienteNome}</span><span class="block text-xs text-texto-3">${tempoRelativo(p.criadoEm)} · ${p.itens.reduce((s, i) => s + i.quantidade, 0)} itens</span></span>
                    ${seloPedido(p.status)}
                    <span class="numeros hidden w-24 text-right text-sm font-semibold sm:block">${moeda(p.total)}</span>
                  </a></li>`,
                )}
              </ul>`
            : html`<p class="border-t border-borda p-8 text-center text-sm text-texto-3">Nenhum pedido ainda.</p>`}
        </section>`,
    );
    montarGrafico($("[data-grafico]", main), serieMensal(banco, 6));
  }

  atualizar();
  return { atualizar };
}
