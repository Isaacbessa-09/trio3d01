// Financeiro: lançar pedidos feitos fora do site, despesas, dinheiro tirado para investir e entradas avulsas.
// Os lançamentos podem ser filtrados por semana (segunda a domingo) ou por mês.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone } from "../../ui/icones.js";
import { lerValor, moeda } from "../../comum/formato.js";
import { ehVenda, resumo } from "../../comum/financeiro.js";
import { comBotao, estado, executar, tituloPagina } from "../comum.js";
import { abrirLancarPedido } from "../pedido-manual.js";

const TIPOS = [
  { id: "despesa", rotulo: "Despesa", ajuda: "Filamento, luz, embalagens, anúncios… Entra no custo.", icone: "queda", classe: "text-[#f0a868]", sinal: "−" },
  { id: "investimento", rotulo: "Tirado para investir", ajuda: "Dinheiro retirado para máquina, peças, melhorias. Sai do caixa, não do lucro.", icone: "foguete", classe: "text-azul-claro", sinal: "−" },
  { id: "entrada", rotulo: "Entrada avulsa", ajuda: "Dinheiro que entrou sem pedido (venda rápida, sobra, reembolso…). Entra no faturamento. Para pedido de cliente, use “Lançar pedido”.", icone: "tendencia", classe: "text-sucesso", sinal: "+" },
];
const porTipo = new Map(TIPOS.map((t) => [t.id, t]));

// ---------- Períodos ----------
const dois = (n) => String(n).padStart(2, "0");
const dia = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const curta = (d) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(" de ", " ").replace(".", "");

/** Semana (segunda a domingo) ou mês, contando `volta` períodos para trás. Devolve datas "AAAA-MM-DD". */
function intervalo(modo, volta) {
  const h = new Date();
  h.setHours(12, 0, 0, 0);
  if (modo === "semana") {
    const ini = new Date(h);
    ini.setDate(h.getDate() - ((h.getDay() + 6) % 7) - volta * 7);
    const fim = new Date(ini);
    fim.setDate(ini.getDate() + 6);
    return { ini: dia(ini), fim: dia(fim), rotulo: `${curta(ini)} a ${curta(fim)}`, ajuda: volta === 0 ? "Esta semana (segunda a domingo)" : "Segunda a domingo" };
  }
  const ini = new Date(h.getFullYear(), h.getMonth() - volta, 1, 12);
  const fim = new Date(h.getFullYear(), h.getMonth() - volta + 1, 0, 12);
  return { ini: dia(ini), fim: dia(fim), rotulo: maiuscula(ini.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })), ajuda: volta === 0 ? "Este mês" : "" };
}

export function montar(main) {
  let tipo = "despesa";
  let filtro = "todos";
  let modo = "tudo"; // tudo | semana | mes
  let volta = 0; // quantos períodos para trás

  desenhar(
    main,
    html`${tituloPagina(
      "Financeiro",
      "Pedidos fora do site, despesas, dinheiro tirado para investir e entradas avulsas.",
      html`<button type="button" class="botao botao-primario" data-lancar-pedido>${icone("mais", 18)} Lançar pedido</button>`,
    )}
      <div class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-blocos></div>
      <p class="mb-6 rounded-2xl border border-borda bg-superficie px-4 py-3 text-xs leading-5 text-texto-2">
        <strong class="text-texto">Como as contas são feitas:</strong> faturamento = vendas confirmadas (do site e lançadas à mão) + entradas avulsas · custo = custo de produção dos itens vendidos + despesas · lucro = faturamento − custo · caixa = lucro − dinheiro tirado para investir.
      </p>
      <div class="grid gap-6 xl:grid-cols-[380px_1fr]">
        <form class="cartao space-y-4 self-start p-5" data-form>
          <h2 class="font-semibold">Novo lançamento</h2>
          <div class="grid grid-cols-1 gap-1.5" data-tipos></div>
          <p class="text-xs leading-5 text-texto-3" data-ajuda></p>
          <div><label for="mov-desc" class="rotulo">Descrição</label><input id="mov-desc" name="descricao" class="campo" placeholder="Ex.: 5 rolos de PLA preto" /></div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="mov-valor" class="rotulo">Valor</label>
              <div class="relative"><span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-texto-3">R$</span><input id="mov-valor" name="valor" class="campo numeros pl-10" inputmode="decimal" placeholder="0,00" required /></div>
            </div>
            <div><label for="mov-data" class="rotulo">Data</label><input id="mov-data" name="data" type="date" class="campo" required /></div>
          </div>
          <button type="submit" class="botao botao-primario w-full">${icone("mais", 18)} Lançar</button>
        </form>
        <section class="cartao overflow-hidden">
          <div class="flex flex-wrap items-center gap-2 px-5 py-4">
            <h2 class="mr-auto font-semibold">Lançamentos</h2>
            <div class="flex gap-1 rounded-xl border border-borda bg-superficie p-1" role="group" aria-label="Período" data-modos></div>
            <select class="campo h-10 min-h-0 w-44 py-0 text-sm" aria-label="Filtrar lançamentos por tipo" data-filtro>
              <option value="todos">Todos os tipos</option>${TIPOS.map((t) => html`<option value="${t.id}">${t.rotulo}</option>`)}
            </select>
          </div>
          <div class="flex items-center gap-2 border-t border-borda bg-fundo/40 px-5 py-2" data-navegacao hidden></div>
          <div class="grid grid-cols-2 gap-px border-t border-borda bg-borda 2xl:grid-cols-4" data-periodo></div>
          <p class="border-t border-borda bg-fundo/40 px-5 py-2 text-xs text-texto-3">As vendas entram sozinhas pelos pedidos (do site ou lançadas à mão). Aqui ficam só os lançamentos manuais.</p>
          <div data-lista></div>
        </section>
      </div>`,
  );

  const form = $("[data-form]", main);
  form.elements.data.value = dia(new Date());
  form.elements.valor.addEventListener("input", (e) => (e.target.value = e.target.value.replace(/[^\d.,]/g, "")));

  function desenharTipos() {
    desenhar(
      $("[data-tipos]", main),
      html`${TIPOS.map(
        (t) => html`<button type="button" data-tipo="${t.id}" aria-pressed="${String(tipo === t.id)}" class="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium transition ${tipo === t.id ? "border-azul bg-azul/15 text-white" : "border-borda-forte text-texto-2 hover:border-azul/50"}">${icone(t.icone, 16, t.classe)} ${t.rotulo}</button>`,
      )}`,
    );
    $("[data-ajuda]", main).textContent = porTipo.get(tipo).ajuda;
  }

  function desenharPeriodo() {
    desenhar(
      $("[data-modos]", main),
      html`${[["tudo", "Tudo"], ["semana", "Semana"], ["mes", "Mês"]].map(
        ([id, rotulo]) => html`<button type="button" data-modo="${id}" aria-pressed="${String(modo === id)}" class="min-h-[32px] cursor-pointer rounded-lg px-3 text-xs font-medium transition ${modo === id ? "bg-azul-forte text-white" : "text-texto-2 hover:text-texto"}">${rotulo}</button>`,
      )}`,
    );
    const nav = $("[data-navegacao]", main);
    nav.hidden = modo === "tudo";
    if (modo === "tudo") return;
    const p = intervalo(modo, volta);
    desenhar(
      nav,
      html`<button type="button" class="botao-icone h-9 w-9" data-voltar aria-label="${modo === "semana" ? "Semana anterior" : "Mês anterior"}">${icone("esquerda", 16)}</button>
        <div class="flex-1 text-center"><p class="text-sm font-semibold">${p.rotulo}</p>${p.ajuda ? html`<p class="text-[11px] text-texto-3">${p.ajuda}</p>` : ""}</div>
        <button type="button" class="botao-icone h-9 w-9 disabled:opacity-30" data-avancar aria-label="${modo === "semana" ? "Próxima semana" : "Próximo mês"}" ${volta === 0 ? html`disabled` : ""}>${icone("direita", 16)}</button>`,
    );
  }

  function atualizar() {
    const r = resumo(estado.banco, "tudo");
    const blocos = [
      ["Faturamento total", r.faturamento],
      ["Custo total", r.custo],
      ["Lucro", r.lucro],
      ["Tirado para investir", r.investimentos],
      ["Caixa", r.caixa],
    ];
    desenhar(
      $("[data-blocos]", main),
      html`${blocos.map(([rotulo, valor], i) => html`<div class="cartao p-4 ${i === 4 ? "border-azul/40" : ""}"><p class="text-xs text-texto-3">${rotulo}</p><p class="numeros mt-1 font-display text-base text-white">${moeda(valor)}</p></div>`)}`,
    );

    desenharPeriodo();
    const p = modo === "tudo" ? null : intervalo(modo, volta);
    const dentro = (d) => !p || (d >= p.ini && d <= p.fim);

    const doPeriodo = estado.banco.movimentos.filter((m) => porTipo.has(m.tipo) && dentro(m.data));
    const soma = (t) => doPeriodo.filter((m) => m.tipo === t).reduce((s, m) => s + m.valor, 0);
    const vendas = estado.banco.pedidos.filter((x) => ehVenda(x) && dentro(dia(new Date(x.criadoEm)))).reduce((s, x) => s + x.total, 0);
    const resumoPeriodo = [
      ["Vendas (pedidos)", vendas, "text-white"],
      ["Entradas avulsas", soma("entrada"), "text-sucesso"],
      ["Despesas", soma("despesa"), "text-[#f0a868]"],
      ["Tirado para investir", soma("investimento"), "text-azul-claro"],
    ];
    desenhar(
      $("[data-periodo]", main),
      html`${resumoPeriodo.map(([rotulo, valor, cor]) => html`<div class="bg-superficie px-4 py-3"><p class="text-[11px] text-texto-3">${rotulo}</p><p class="numeros mt-0.5 font-display text-sm ${cor}">${moeda(valor)}</p></div>`)}`,
    );

    const lista = [...doPeriodo]
      .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
      .filter((m) => filtro === "todos" || m.tipo === filtro);
    desenhar(
      $("[data-lista]", main),
      lista.length === 0
        ? html`<p class="border-t border-borda p-10 text-center text-sm text-texto-3">Nenhum lançamento${p ? " nesse período" : ""}.</p>`
        : html`<ul class="divide-y divide-borda border-t border-borda">
            ${lista.map((m) => {
              const t = porTipo.get(m.tipo);
              return html`<li class="flex items-center gap-3 px-5 py-3">
                <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-superficie-3">${icone(t.icone, 18, t.classe)}</span>
                <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">${m.descricao}</span><span class="block text-xs text-texto-3">${t.rotulo} · ${new Date(`${m.data}T12:00:00`).toLocaleDateString("pt-BR")}</span></span>
                <span class="numeros text-sm font-semibold">${t.sinal} ${moeda(m.valor)}</span>
                <button type="button" class="botao-icone h-9 w-9 hover:text-erro" data-excluir="${m.id}" data-nome="${m.descricao}" aria-label="Excluir ${m.descricao}">${icone("lixeira", 16)}</button>
              </li>`;
            })}
          </ul>`,
    );
  }

  main.addEventListener("click", (e) => {
    if (e.target.closest("[data-lancar-pedido]")) return abrirLancarPedido();
    const t = e.target.closest("[data-tipo]");
    if (t) {
      tipo = t.dataset.tipo;
      desenharTipos();
    }
    const m = e.target.closest("[data-modo]");
    if (m) {
      modo = m.dataset.modo;
      volta = 0;
      atualizar();
    }
    if (e.target.closest("[data-voltar]")) {
      volta += 1;
      atualizar();
    }
    if (e.target.closest("[data-avancar]") && volta > 0) {
      volta -= 1;
      atualizar();
    }
    const x = e.target.closest("[data-excluir]");
    if (x && confirm(`Excluir “${x.dataset.nome}”?`)) comBotao(x, () => executar("excluirMovimento", { id: x.dataset.excluir }));
  });
  $("[data-filtro]", main).addEventListener("change", (e) => {
    filtro = e.target.value;
    atualizar();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const valor = lerValor(form.elements.valor.value);
    const r = await comBotao(form.querySelector("[type=submit]"), () =>
      executar("salvarMovimento", { tipo, descricao: form.elements.descricao.value, valor, data: form.elements.data.value }, { mensagem: "Lançamento salvo." }),
    );
    if (r) {
      form.elements.descricao.value = "";
      form.elements.valor.value = "";
    }
  });

  desenharTipos();
  atualizar();
  return { atualizar };
}
