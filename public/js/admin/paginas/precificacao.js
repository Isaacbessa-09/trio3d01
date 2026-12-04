// Precificação: calcula custo unitário, preço consumidor e preço lojista.
// Dois modos separados: "Precificar produto" (pode aplicar no produto) e "Fazer orçamento" (para um cliente).
// Várias peças de uma vez: "Adicionar à lista" guarda a peça calculada e começa outra (ex.: um pedido de 3 peças).
// O histórico fica separado por pessoa (quem salvou).

import { $, desenhar, html } from "../../ui/dom.js";
import { icone } from "../../ui/icones.js";
import { dataCurta, moeda, numero } from "../../comum/formato.js";
import { mascararTelefone } from "../../comum/telefone.js";
import { ENTRADAS_VAZIAS, OPCOES_DEPRECIACAO, OPCOES_MARGEM, calcularPreco } from "../../comum/precificacao.js";
import { avisar, comBotao, estado, executar, tituloPagina } from "../comum.js";

const paraNum = (v) => {
  const n = Number(String(v).replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const paraTexto = (n) => (n ? String(n).replace(".", ",") : "");

/** Campo numérico com prefixo/sufixo. `chave` liga ao estado (ex.: "e.pesoUsadoG" ou "f.tarifaKwh"). */
const campoNumero = (id, rotulo, chave, valor, { prefixo, sufixo, ajuda } = {}) =>
  html`<div>
    <label for="${id}" class="rotulo">${rotulo}</label>
    <div class="relative">
      ${prefixo ? html`<span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-texto-3">${prefixo}</span>` : ""}
      <input id="${id}" data-num="${chave}" inputmode="decimal" placeholder="0" class="campo numeros ${prefixo ? "pl-10" : ""} ${sufixo ? "pr-12" : ""}" value="${paraTexto(valor)}" />
      ${sufixo ? html`<span class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-texto-3">${sufixo}</span>` : ""}
    </div>
    ${ajuda ? html`<p class="mt-1 text-xs text-texto-3" data-ajuda="${id}">${ajuda}</p>` : ""}
  </div>`;

export function montar(main, params) {
  const banco = estado.banco;
  const orc = params.orcamento ? banco.orcamentos.find((o) => o.id === params.orcamento) : null;
  let fixos = { ...banco.config.valoresFixos };
  let fixosAlterados = false;
  let e = { ...ENTRADAS_VAZIAS, depreciacao: { ...ENTRADAS_VAZIAS.depreciacao }, nome: orc ? orc.descricao.slice(0, 60) : "" };
  let tipo = orc ? "orcamento" : "produto";
  let produtoId = "";
  let aplicar = true;
  let cliente = { nome: orc?.nome ?? "", telefone: orc ? mascararTelefone(orc.telefone) : "" };
  let margemOutra = false;
  let lote = []; // peças já calculadas desta precificação (várias peças de uma vez)
  let nomeLote = "";
  let filtroPessoa = "todos";

  const botaoOpcao = (ativo, attrs, texto, extra = "") =>
    html`<button type="button" ${attrs} aria-pressed="${String(ativo)}" class="${extra} min-h-[40px] cursor-pointer rounded-lg border px-3 text-sm font-medium transition ${ativo ? "border-azul bg-azul/20 text-white shadow-[0_0_14px_-4px_#1f8bff]" : "border-borda-forte text-texto-2 hover:border-azul/50"}">${texto}</button>`;

  function formulario() {
    return html`
      <div class="flex rounded-xl border border-borda bg-fundo p-1">
        ${["produto", "orcamento"].map(
          (t) => html`<button type="button" data-tipo="${t}" aria-pressed="${String(tipo === t)}" class="flex-1 cursor-pointer rounded-lg py-2.5 text-sm font-medium transition ${tipo === t ? "bg-azul-forte text-white shadow-[0_0_16px_-4px_#1f8bff]" : "text-texto-2 hover:text-texto"}">${t === "produto" ? "Precificar produto" : "Fazer orçamento"}</button>`,
        )}
      </div>
      <div>
        <label for="nome-prec" class="rotulo">${tipo === "produto" ? "Nome do produto" : "O que vai ser impresso"}</label>
        <input id="nome-prec" data-texto="nome" class="campo" value="${e.nome}" placeholder="Ex.: Vaso espiral 22 cm" />
      </div>
      <fieldset class="grid gap-4 sm:grid-cols-3">
        <legend class="mb-3 text-sm font-semibold text-texto">Filamento</legend>
        ${campoNumero("preco-fil", "Valor pago no filamento", "e.precoFilamento", e.precoFilamento, { prefixo: "R$" })}
        ${campoNumero("peso-rolo", "Total do rolo", "e.pesoRoloKg", e.pesoRoloKg, { sufixo: "kg", ajuda: " " })}
        ${campoNumero("peso-usado", "Peso usado no projeto", "e.pesoUsadoG", e.pesoUsadoG, { sufixo: "g" })}
      </fieldset>
      <fieldset class="grid gap-4 sm:grid-cols-3">
        <legend class="mb-3 text-sm font-semibold text-texto">Impressão</legend>
        ${campoNumero("horas", "Tempo de impressão", "e.horas", e.horas, { sufixo: "h" })}
        ${campoNumero("minutos", "e minutos", "e.minutos", e.minutos, { sufixo: "min" })}
        ${campoNumero("qtd", "Peças impressas", "e.quantidade", e.quantidade, { sufixo: "un.", ajuda: "Quantas saem nessa impressão" })}
      </fieldset>
      <fieldset class="grid gap-4 sm:grid-cols-3">
        <legend class="mb-3 text-sm font-semibold text-texto">Acabamento, embalagem e extras <span class="font-normal text-texto-3">(valor do lote todo)</span></legend>
        ${campoNumero("acab", "Acabamento", "e.acabamento", e.acabamento, { prefixo: "R$" })}
        ${campoNumero("emb", "Embalagem", "e.embalagem", e.embalagem, { prefixo: "R$" })}
        ${campoNumero("ext", "Extras", "e.extras", e.extras, { prefixo: "R$" })}
      </fieldset>
      <div>
        <p class="mb-2 text-sm font-semibold">Depreciação da máquina</p>
        <div class="flex flex-wrap gap-1.5">
          ${OPCOES_DEPRECIACAO.map((o) => botaoOpcao(e.depreciacao.modo === "percentual" && e.depreciacao.valor === o, html`data-dep="${o}"`, `${o}%`, "numeros min-w-[56px]"))}
          ${botaoOpcao(e.depreciacao.modo === "reais", html`data-dep="reais"`, "Valor em R$")}
        </div>
        ${e.depreciacao.modo === "reais"
          ? html`<div class="mt-3 max-w-[220px]">${campoNumero("dep-reais", "Depreciação do lote", "dep.valor", e.depreciacao.valor, { prefixo: "R$" })}</div>`
          : html`<p class="mt-2 text-xs text-texto-3" data-explica-dep></p>`}
      </div>
      <div>
        <p class="mb-2 text-sm font-semibold">Margem de lucro <span class="font-normal text-texto-3">(markup sobre o custo)</span></p>
        <div class="flex flex-wrap gap-1.5">
          ${OPCOES_MARGEM.map((o) => botaoOpcao(!margemOutra && e.margem === o, html`data-margem="${o}"`, `${o}%`, "numeros min-w-[56px]"))}
          ${botaoOpcao(margemOutra, html`data-margem="outra"`, "Outra")}
        </div>
        ${margemOutra ? html`<div class="mt-3 max-w-[220px]">${campoNumero("margem-outra", "Margem", "e.margem", e.margem, { sufixo: "%" })}</div>` : ""}
      </div>`;
  }

  function destino() {
    return tipo === "produto"
      ? html`<div>
            <label for="prod-prec" class="rotulo">Produto do catálogo</label>
            <select id="prod-prec" class="campo" data-produto>
              <option value="">Só salvar o cálculo (sem produto)</option>
              ${estado.banco.produtos.map((p) => html`<option value="${p.id}" ${p.id === produtoId ? html`selected` : ""}>${p.nome} · hoje ${moeda(p.preco)}</option>`)}
            </select>
          </div>
          ${produtoId && lote.length
            ? html`<p class="text-xs text-texto-3">Com várias peças na lista, o preço não é aplicado no produto (só o cálculo é salvo).</p>`
            : ""}
          ${produtoId && !lote.length
            ? html`<label class="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" data-aplicar ${aplicar ? html`checked` : ""} class="mt-0.5 h-5 w-5 accent-azul" /><span>Atualizar custo, preço consumidor e preço lojista desse produto</span></label>`
            : ""}`
      : html`<div class="grid gap-3 sm:grid-cols-2">
          <div><label for="cli-nome" class="rotulo">Cliente</label><input id="cli-nome" class="campo" data-cliente="nome" value="${cliente.nome}" /></div>
          <div><label for="cli-tel" class="rotulo">WhatsApp</label><input id="cli-tel" class="campo" inputmode="tel" data-cliente="telefone" value="${cliente.telefone}" /></div>
        </div>`;
  }

  desenhar(
    main,
    html`${tituloPagina("Precificação", "Calcule custo unitário, preço para consumidor e preço para lojista.")}
      <div class="space-y-6">
        <div class="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
          <section class="cartao space-y-6 p-5 md:p-6" data-form></section>
          <section class="space-y-4 xl:sticky xl:top-24 xl:self-start">
            <div class="cartao relative overflow-hidden p-5 md:p-6">
              <div class="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-azul/20 blur-3xl"></div>
              <p class="sobretitulo relative">Resultado</p>
              <div class="relative" data-resultado></div>
            </div>
            <div class="cartao space-y-3 p-5" data-lote></div>
            <div class="cartao space-y-3 p-5">
              <div class="space-y-3" data-destino></div>
              <button type="button" class="botao botao-primario h-12 w-full" data-salvar></button>
            </div>
          </section>
        </div>
        <section class="cartao p-5 md:p-6">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 class="font-semibold">Valores fixos</h2><p class="text-sm text-texto-2">Preencha uma vez. Valem para todas as precificações.</p></div>
            <button type="button" class="botao botao-secundario" data-salvar-fixos disabled>Salvo</button>
          </div>
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" data-fixos></div>
        </section>
        <section>
          <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-lg font-semibold">Histórico</h2>
            <div class="flex flex-wrap gap-1.5" data-filtro-pessoa></div>
          </div>
          <div class="space-y-5" data-historico></div>
        </section>
      </div>`,
  );

  function desenharFixos() {
    desenhar(
      $("[data-fixos]", main),
      html`${campoNumero("f-pot", "Potência da impressora", "f.potenciaW", fixos.potenciaW, { sufixo: "W" })}
        ${campoNumero("f-tar", "Tarifa da conta de luz", "f.tarifaKwh", fixos.tarifaKwh, { prefixo: "R$", sufixo: "kWh" })}
        ${campoNumero("f-imp", "Valor da impressora", "f.valorImpressora", fixos.valorImpressora, { prefixo: "R$" })}
        ${campoNumero("f-vida", "Vida útil", "f.vidaUtilHoras", fixos.vidaUtilHoras, { sufixo: "h" })}
        ${campoNumero("f-falha", "Taxa de falha", "f.taxaFalha", fixos.taxaFalha, { sufixo: "%" })}
        ${campoNumero("f-loj", "Margem do lojista", "f.fatorLojista", fixos.fatorLojista, { sufixo: "%", ajuda: "% da sua margem no preço lojista" })}`,
    );
  }

  function marcarFixos() {
    const b = $("[data-salvar-fixos]", main);
    b.disabled = !fixosAlterados;
    b.textContent = fixosAlterados ? "Salvar valores fixos" : "Salvo";
  }

  /** Atualiza só os números (sem redesenhar os campos, para não perder o foco). */
  function calcular() {
    const r = calcularPreco(e, fixos);
    const partes = [
      ["Filamento", r.filamento],
      ["Energia", r.energia],
      ["Depreciação", r.depreciacao],
      ["Taxa de falha", r.falha],
      ["Acabamento, embalagem e extras", r.adicionais],
    ];
    const maxParte = Math.max(...partes.map((p) => p[1]), 0.01);
    desenhar(
      $("[data-resultado]", main),
      html`<div class="mt-4 grid gap-3">
          <div class="rounded-2xl border border-borda bg-fundo/60 p-4">
            <p class="text-sm text-texto-2">Custo unitário</p>
            <p class="numeros mt-1 font-display text-2xl text-white">${moeda(r.custoUnitario)}</p>
            <p class="numeros mt-1 text-xs text-texto-3">Lote de ${Math.max(1, Math.round(e.quantidade) || 1)} peça(s): ${moeda(r.custoTotal)}</p>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="rounded-2xl border border-azul/50 bg-azul/10 p-4 shadow-[0_0_40px_-16px_#1f8bff]">
              <p class="text-sm text-azul-claro">Preço consumidor</p>
              <p class="numeros mt-1 font-display text-xl text-white">${moeda(r.precoConsumidor)}</p>
              <p class="numeros mt-1 text-xs text-texto-3">Lucro ${moeda(r.lucroUnitario)}/un.</p>
            </div>
            <div class="rounded-2xl border border-borda bg-fundo/60 p-4">
              <p class="text-sm text-texto-2">Preço lojista</p>
              <p class="numeros mt-1 font-display text-xl text-white">${moeda(r.precoLojista)}</p>
              <p class="numeros mt-1 text-xs text-texto-3">${numero(fixos.fatorLojista)}% da sua margem</p>
            </div>
          </div>
        </div>
        <div class="mt-5">
          <p class="mb-2 text-xs font-semibold uppercase tracking-wider text-texto-3">De onde vem o custo do lote</p>
          <ul class="space-y-2">
            ${partes.map(
              ([rotulo, valor]) => html`<li class="grid grid-cols-[1fr_auto] items-center gap-x-3 text-sm">
                <span class="text-texto-2">${rotulo}</span><span class="numeros text-right">${moeda(valor)}</span>
                <span class="col-span-2 mt-1 h-1.5 overflow-hidden rounded-full bg-superficie-3"><span class="block h-full rounded-full bg-azul transition-all duration-300" style="width:${(valor / maxParte) * 100}%"></span></span>
              </li>`,
            )}
          </ul>
        </div>`,
    );
    const ajudaRolo = $('[data-ajuda="peso-rolo"]', main);
    if (ajudaRolo) ajudaRolo.textContent = `= ${moeda(r.precoKg)} por kg`;
    const dep = $("[data-explica-dep]", main);
    if (dep)
      dep.textContent = `${moeda(fixos.vidaUtilHoras ? fixos.valorImpressora / fixos.vidaUtilHoras : 0)} por hora de máquina × ${e.depreciacao.valor}% = ${moeda(r.depreciacao)} neste lote`;
  }

  const itensDe = (h) => h.itens ?? [{ entradas: h.entradas, resultado: h.resultado }];
  const nomeDe = (h) => h.nome ?? h.entradas?.nome ?? "";
  const totalDe = (itens) =>
    itens.reduce(
      (t, x) => {
        const q = Math.max(1, Math.round(x.entradas.quantidade) || 1);
        return { custo: t.custo + x.resultado.custoUnitario * q, consumidor: t.consumidor + x.resultado.precoConsumidor * q, lojista: t.lojista + x.resultado.precoLojista * q, pecas: t.pecas + q };
      },
      { custo: 0, consumidor: 0, lojista: 0, pecas: 0 },
    );
  const pecaPreenchida = () => e.nome.trim() && (e.pesoUsadoG > 0 || e.horas > 0 || e.minutos > 0 || e.acabamento > 0 || e.extras > 0);

  function desenharLote() {
    const alvo = $("[data-lote]", main);
    const t = totalDe(lote);
    desenhar(
      alvo,
      html`<div class="flex items-center justify-between gap-3">
          <div><p class="font-semibold">Várias peças</p><p class="text-xs text-texto-3">Ex.: um pedido com 3 peças diferentes. Calcule uma, adicione à lista e faça a próxima.</p></div>
        </div>
        <button type="button" class="botao botao-secundario h-11 w-full" data-add-lote>${icone("mais", 17)} Adicionar esta peça à lista</button>
        ${lote.length
          ? html`<ul class="divide-y divide-borda rounded-xl border border-borda">
                ${lote.map(
                  (x, i) => html`<li class="flex items-center gap-2 px-3 py-2 text-sm">
                    <span class="min-w-0 flex-1"><span class="block truncate font-medium">${x.entradas.nome}</span><span class="numeros block text-xs text-texto-3">${Math.max(1, Math.round(x.entradas.quantidade) || 1)} un. · custo ${moeda(x.resultado.custoUnitario)} · consumidor ${moeda(x.resultado.precoConsumidor)}</span></span>
                    <button type="button" class="botao-icone h-8 w-8" data-editar-lote="${i}" aria-label="Voltar ${x.entradas.nome} para a calculadora">${icone("editar", 15)}</button>
                    <button type="button" class="botao-icone h-8 w-8 hover:text-erro" data-tirar-lote="${i}" aria-label="Tirar ${x.entradas.nome} da lista">${icone("lixeira", 15)}</button>
                  </li>`,
                )}
              </ul>
              <dl class="numeros grid grid-cols-3 gap-2 text-sm">
                <div><dt class="text-xs text-texto-3">Peças</dt><dd class="font-semibold">${t.pecas}</dd></div>
                <div><dt class="text-xs text-texto-3">Custo total</dt><dd>${moeda(t.custo)}</dd></div>
                <div><dt class="text-xs text-texto-3">Consumidor total</dt><dd class="font-semibold text-white">${moeda(t.consumidor)}</dd></div>
              </dl>
              <div><label for="nome-lote" class="rotulo">Nome desta precificação</label><input id="nome-lote" class="campo" data-nome-lote maxlength="120" value="${nomeLote}" placeholder="Ex.: Pedido da Ana (3 peças)" /></div>
              <p class="text-xs text-texto-3">Ao salvar, a peça que está na calculadora também entra (se estiver preenchida).</p>`
          : ""}`,
    );
  }

  function desenharForm() {
    desenhar($("[data-form]", main), formulario());
    desenhar($("[data-destino]", main), destino());
    $("[data-salvar]", main).textContent = lote.length ? `Salvar precificação (${lote.length + (pecaPreenchida() ? 1 : 0)} peças)` : tipo === "produto" ? "Salvar precificação" : "Salvar orçamento";
    desenharLote();
    calcular();
  }

  function desenharHistorico() {
    const historico = estado.banco.precificacoes;
    const eu = estado.eu?.id;
    const chave = (h) => h.criadoPor?.id ?? "antigas";
    const pessoas = new Map();
    for (const h of historico) if (!pessoas.has(chave(h))) pessoas.set(chave(h), h.criadoPor?.nome ?? "Antes dos logins");
    const ordem = [...pessoas.keys()].sort((a, b) => (a === eu ? -1 : b === eu ? 1 : a === "antigas" ? 1 : b === "antigas" ? -1 : pessoas.get(a).localeCompare(pessoas.get(b), "pt-BR")));
    if (filtroPessoa !== "todos" && !pessoas.has(filtroPessoa)) filtroPessoa = "todos";

    desenhar(
      $("[data-filtro-pessoa]", main),
      pessoas.size > 1
        ? html`${[["todos", "Todas"], ...ordem.map((id) => [id, id === eu ? "Minhas" : pessoas.get(id)])].map(
            ([id, rotulo]) => html`<button type="button" data-pessoa="${id}" aria-pressed="${String(filtroPessoa === id)}" class="min-h-[36px] cursor-pointer rounded-lg border px-3 text-sm transition ${filtroPessoa === id ? "border-azul bg-azul/20 text-white" : "border-borda-forte text-texto-2 hover:border-azul/50"}">${rotulo}</button>`,
          )}`
        : "",
    );

    const tabela = (lista) => html`<div class="overflow-x-auto"><table class="w-full min-w-[720px] text-sm">
        <thead class="text-left text-xs text-texto-3"><tr>
          <th class="px-5 py-3 font-medium">Nome</th><th class="px-3 py-3 font-medium">Tipo</th><th class="px-3 py-3 text-right font-medium">Custo un.</th><th class="px-3 py-3 text-right font-medium">Consumidor</th><th class="px-3 py-3 text-right font-medium">Lojista</th><th class="px-3 py-3 font-medium">Data</th><th class="px-3 py-3"></th>
        </tr></thead>
        <tbody class="numeros divide-y divide-borda border-t border-borda">
          ${lista.map((h) => {
            const itens = itensDe(h);
            const varias = itens.length > 1;
            const t = totalDe(itens);
            return html`<tr class="align-top hover:bg-superficie-2">
              <td class="px-5 py-3">
                <span class="font-medium">${nomeDe(h)}</span>${varias ? html` <span class="selo ml-1 border-azul/40 bg-azul/10 text-[10px] text-azul-claro">${itens.length} peças</span>` : ""}
                ${h.clienteNome ? html`<span class="block text-xs text-texto-3">${h.clienteNome}</span>` : ""}
                ${varias ? html`<span class="mt-1 block text-xs text-texto-3">${itens.map((x) => `${Math.max(1, Math.round(x.entradas.quantidade) || 1)}x ${x.entradas.nome}`).join(" · ")}</span>` : ""}
              </td>
              <td class="px-3 py-3"><span class="selo ${h.tipo === "produto" ? "border-azul/40 bg-azul/10 text-azul-claro" : "border-roxo/40 bg-roxo/10 text-[#c3baff]"}">${h.tipo === "produto" ? "Produto" : "Orçamento"}</span></td>
              <td class="px-3 py-3 text-right">${varias ? html`<span class="text-texto-3">total</span> ${moeda(t.custo)}` : moeda(itens[0].resultado.custoUnitario)}</td>
              <td class="px-3 py-3 text-right font-semibold">${varias ? moeda(t.consumidor) : moeda(itens[0].resultado.precoConsumidor)}</td>
              <td class="px-3 py-3 text-right">${varias ? moeda(t.lojista) : moeda(itens[0].resultado.precoLojista)}</td>
              <td class="px-3 py-3 text-texto-2">${dataCurta(h.criadoEm)}</td>
              <td class="px-3 py-3"><div class="flex justify-end gap-1">
                <button type="button" class="botao-icone h-9 w-9" data-carregar="${h.id}" title="Abrir na calculadora" aria-label="Abrir ${nomeDe(h)} na calculadora">${icone("editar", 16)}</button>
                <button type="button" class="botao-icone h-9 w-9 hover:text-erro" data-excluir="${h.id}" aria-label="Excluir ${nomeDe(h)}">${icone("lixeira", 16)}</button>
              </div></td>
            </tr>`;
          })}
        </tbody>
      </table></div>`;

    const mostrar = filtroPessoa === "todos" ? ordem : [filtroPessoa];
    desenhar(
      $("[data-historico]", main),
      historico.length === 0
        ? html`<p class="cartao p-8 text-center text-sm text-texto-3">Nenhuma precificação salva ainda.</p>`
        : html`${mostrar.map((id) => {
            const lista = historico.filter((h) => chave(h) === id);
            const titulo = id === "antigas" ? "Precificações de antes dos logins" : id === eu ? "Minhas precificações" : `Precificações de ${pessoas.get(id)}`;
            return html`<section class="cartao overflow-hidden">
              <h3 class="flex items-center gap-2 px-5 py-4 font-semibold">${titulo} <span class="numeros text-sm font-normal text-texto-3">${lista.length}</span></h3>
              ${tabela(lista)}
            </section>`;
          })}`,
    );
  }

  // digitação nos campos numéricos
  main.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.dataset.num) {
      const limpo = t.value.replace(/[^\d.,]/g, "");
      if (limpo !== t.value) t.value = limpo;
      const n = paraNum(limpo);
      const [grupo, campo] = t.dataset.num.split(".");
      if (grupo === "e") e[campo] = n;
      if (grupo === "dep") e.depreciacao = { modo: "reais", valor: n };
      if (grupo === "f") {
        fixos[campo] = n;
        fixosAlterados = true;
        marcarFixos();
      }
      calcular();
    }
    if (t.dataset.texto === "nome") e.nome = t.value;
    if (t.dataset.cliente === "nome") cliente.nome = t.value;
    if (t.dataset.cliente === "telefone") cliente.telefone = t.value = mascararTelefone(t.value);
    if (t.matches("[data-aplicar]")) aplicar = t.checked;
    if (t.matches("[data-nome-lote]")) nomeLote = t.value;
    if (t.dataset.num || t.dataset.texto === "nome") {
      const b = $("[data-salvar]", main);
      if (lote.length) b.textContent = `Salvar precificação (${lote.length + (pecaPreenchida() ? 1 : 0)} peças)`;
    }
  });
  main.addEventListener("change", (ev) => {
    if (ev.target.matches("[data-produto]")) {
      produtoId = ev.target.value;
      desenhar($("[data-destino]", main), destino());
    }
  });
  main.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.tipo) {
      tipo = b.dataset.tipo;
      desenharForm();
    } else if (b.dataset.dep) {
      e.depreciacao = b.dataset.dep === "reais" ? { modo: "reais", valor: e.depreciacao.modo === "reais" ? e.depreciacao.valor : 0 } : { modo: "percentual", valor: Number(b.dataset.dep) };
      desenharForm();
    } else if (b.dataset.margem) {
      margemOutra = b.dataset.margem === "outra";
      if (!margemOutra) e.margem = Number(b.dataset.margem);
      desenharForm();
    } else if (b.matches("[data-salvar-fixos]")) {
      const r = await comBotao(b, () => executar("salvarValoresFixos", { fixos }, { mensagem: "Valores fixos salvos." }));
      if (r) {
        fixosAlterados = false;
        marcarFixos();
      }
    } else if (b.matches("[data-salvar]")) {
      await comBotao(
        b,
        async () => {
          if (fixosAlterados) {
            if (!(await executar("salvarValoresFixos", { fixos }, { recarregar: false }))) return;
            fixosAlterados = false;
            marcarFixos();
          }
          const itens = lote.length ? [...lote.map((x) => x.entradas), ...(pecaPreenchida() ? [e] : [])] : [e];
          const r = await executar(
            "salvarPrecificacao",
            { tipo, itens, nome: nomeLote, entradas: e, produtoId, aplicarNoProduto: aplicar && itens.length === 1, clienteNome: cliente.nome, clienteTelefone: cliente.telefone },
            { mensagem: itens.length > 1 ? `Precificação com ${itens.length} peças salva.` : tipo === "produto" && aplicar && produtoId ? "Salvo e preço aplicado no produto." : "Precificação salva." },
          );
          if (r && lote.length) {
            lote = [];
            nomeLote = "";
            desenharForm();
          }
        },
        "Salvando…",
      );
    } else if (b.dataset.carregar) {
      const h = estado.banco.precificacoes.find((x) => x.id === b.dataset.carregar);
      const itens = itensDe(h);
      // várias peças: as outras voltam para a lista; a última fica na calculadora
      lote = itens.slice(0, -1).map((x) => structuredClone(x));
      nomeLote = itens.length > 1 ? nomeDe(h) : "";
      e = structuredClone(itens.at(-1).entradas);
      tipo = h.tipo;
      produtoId = h.produtoId;
      margemOutra = !OPCOES_MARGEM.includes(e.margem);
      if (h.tipo === "orcamento") cliente = { nome: h.clienteNome, telefone: mascararTelefone(h.clienteTelefone) };
      desenharForm();
      window.scrollTo({ top: 0, behavior: "smooth" });
      avisar(`“${nomeDe(h)}” aberto na calculadora.`, "info");
    } else if (b.matches("[data-add-lote]")) {
      if (!e.nome.trim()) return avisar("Dê um nome para a peça antes de adicionar à lista.", "erro");
      lote.push({ entradas: structuredClone(e), resultado: calcularPreco(e, fixos) });
      // próxima peça: mesma margem, filamento e depreciação; o resto zera
      e = { ...ENTRADAS_VAZIAS, precoFilamento: e.precoFilamento, pesoRoloKg: e.pesoRoloKg, depreciacao: { ...e.depreciacao }, margem: e.margem, nome: "" };
      desenharForm();
      $("#nome-prec", main)?.focus();
      avisar(`Peça adicionada. Agora são ${lote.length} na lista.`, "info");
    } else if (b.dataset.tirarLote) {
      lote.splice(Number(b.dataset.tirarLote), 1);
      desenharForm();
    } else if (b.dataset.editarLote) {
      const i = Number(b.dataset.editarLote);
      const x = lote.splice(i, 1)[0];
      if (pecaPreenchida()) lote.push({ entradas: structuredClone(e), resultado: calcularPreco(e, fixos) });
      e = structuredClone(x.entradas);
      margemOutra = !OPCOES_MARGEM.includes(e.margem);
      desenharForm();
    } else if (b.dataset.pessoa) {
      filtroPessoa = b.dataset.pessoa;
      desenharHistorico();
    } else if (b.dataset.excluir) {
      if (confirm("Excluir essa precificação do histórico?")) comBotao(b, () => executar("excluirPrecificacao", { id: b.dataset.excluir }));
    }
  });

  desenharForm();
  desenharFixos();
  marcarFixos();
  desenharHistorico();
  return {
    atualizar() {
      desenharHistorico();
      desenhar($("[data-destino]", main), destino());
    },
  };
}
