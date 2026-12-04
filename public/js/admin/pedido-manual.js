// Formulário de pedido do painel: "Lançar pedido" (pedido que não veio pelo site) e "Editar pedido" (qualquer pedido).
// Cada item pode ser:
//   - do catálogo: o valor vem preenchido, mas pode ser alterado;
//   - de uma precificação salva: puxa o nome, o preço consumidor e o custo;
//   - personalizado: descrição, valor e custo à mão.
// O cliente pode ser escolhido da lista de clientes já cadastrados. O endereço digitado fica salvo no cliente.
// "Cliente de": de qual sócio é esse cliente. Quem lançou fica gravado sozinho.

import { $, desenhar, html } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { abrirModal, botaoFechar } from "../ui/modal.js";
import { NOMES_ORIGEM_PEDIDO, NOMES_STATUS_PEDIDO, dataCurta, enderecoEmLinha, lerValor, moeda } from "../comum/formato.js";
import { formatarTelefone, mascararTelefone, normalizarTelefone } from "../comum/telefone.js";
import { ORIGENS_PEDIDO, STATUS_PEDIDO } from "../comum/tipos.js";
import { avisar, carregarDados, comBotao, estado, executar } from "./comum.js";

const emReais = (n) => (Number.isFinite(n) ? n.toFixed(2).replace(".", ",") : "");
const novoItem = (tipo = "catalogo") => ({ tipo, produtoId: "", precificacaoId: "", descricao: "", quantidade: "1", preco: "", custo: "", personalizacao: "" });
const diaBR = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const semAcento = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Peças de precificações salvas, para escolher como item. id = "idDaPrecificacao" ou "id:indice". */
function pecasPrecificadas() {
  return estado.banco.precificacoes.map((h) => {
    const itens = h.itens ?? [{ entradas: h.entradas, resultado: h.resultado }];
    return {
      grupo: `${h.nome ?? h.entradas?.nome ?? "Precificação"} · ${h.criadoPor?.nome ?? "—"} · ${dataCurta(h.criadoEm)}`,
      pecas: itens.map((x, i) => ({ id: h.itens ? `${h.id}:${i}` : h.id, nome: x.entradas.nome, preco: x.resultado.precoConsumidor, custo: x.resultado.custoUnitario, quantidade: x.entradas.quantidade })),
    };
  });
}
const acharPeca = (id) => pecasPrecificadas().flatMap((g) => g.pecas).find((p) => p.id === id);

/** Item do pedido salvo → linha do formulário. */
function itemDoPedido(it) {
  const base = { ...novoItem(), quantidade: String(it.quantidade), preco: emReais(it.preco), personalizacao: it.personalizacao ?? "" };
  if (it.produtoId && estado.banco.produtos.some((p) => p.id === it.produtoId)) return { ...base, tipo: "catalogo", produtoId: it.produtoId, cor: it.cor };
  if (it.precificacaoId && acharPeca(it.precificacaoId)) return { ...base, tipo: "precificacao", precificacaoId: it.precificacaoId, descricao: it.nome };
  return { ...base, tipo: "personalizado", descricao: it.nome, custo: emReais(it.custo) };
}

export const abrirLancarPedido = () => abrirFormPedido();

export function abrirFormPedido({ pedido = null } = {}) {
  const editando = Boolean(pedido);
  const doSite = editando && !pedido.manual;
  const produtos = [...estado.banco.produtos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const produto = (id) => produtos.find((p) => p.id === id);
  const usuarios = estado.banco.usuarios.filter((u) => u.ativo || u.id === pedido?.clienteDe?.id);

  let origem = pedido?.origem && ORIGENS_PEDIDO.includes(pedido.origem) ? pedido.origem : ORIGENS_PEDIDO[0];
  let itens = editando ? pedido.itens.map(itemDoPedido) : [novoItem()];
  let enderecoAberto = editando && Boolean(pedido.endereco);
  let nomeAutomatico = ""; // nome preenchido sozinho a partir do cliente já cadastrado
  let listaClientesAberta = false;

  const recarregarAoVoltar = async () => {
    // voltou da aba de precificação: traz as precificações novas
    try {
      await carregarDados();
      desenharItens();
    } catch {
      /* sem internet */
    }
  };
  const { caixa, fechar, focar } = abrirModal({
    rotulo: editando ? `Editar pedido #${pedido.numero}` : "Lançar pedido",
    largura: "max-w-2xl",
    aoFechar: () => window.removeEventListener("focus", recarregarAoVoltar),
  });
  window.addEventListener("focus", recarregarAoVoltar);

  desenhar(
    caixa,
    html`<form class="flex min-h-0 flex-1 flex-col" novalidate data-form>
      <header class="flex items-center gap-3 border-b border-borda px-5 py-4">
        <div class="flex-1">
          <h2 class="font-semibold">${editando ? `Editar pedido #${pedido.numero}` : "Lançar pedido"}</h2>
          <p class="text-xs text-texto-3">${editando ? "Tudo que você mudar fica anotado no histórico do pedido." : "Para pedidos que não vieram pelo site. Entra nos pedidos e no financeiro."}</p>
        </div>
        ${botaoFechar()}
      </header>

      <div class="rolagem-fina flex-1 space-y-6 overflow-y-auto px-5 py-5">
        ${doSite
          ? html`<p class="rounded-xl border border-borda bg-superficie px-3 py-2 text-sm text-texto-2">Origem: <strong class="text-texto">${NOMES_ORIGEM_PEDIDO[pedido.origem ?? "site"]}</strong>${pedido.link ? html` · link “${pedido.link.nome}”` : ""}</p>`
          : html`<section>
              <h3 class="mb-2 text-sm font-semibold">Como o pedido chegou?</h3>
              <div class="flex flex-wrap gap-1.5" data-origens></div>
            </section>`}

        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold">Cliente</h3>
            <button type="button" class="botao botao-fantasma h-9 min-h-0 text-sm" data-escolher-cliente>${icone("clientes", 16)} Escolher cliente cadastrado</button>
          </div>
          <div class="space-y-2 rounded-2xl border border-azul/40 bg-superficie p-3" data-lista-clientes hidden>
            <div class="relative">
              ${icone("busca", 16, "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-3")}
              <input class="campo pl-9" placeholder="Buscar por nome, telefone ou cidade" aria-label="Buscar cliente" data-busca-cliente />
            </div>
            <ul class="rolagem-fina max-h-56 space-y-1 overflow-y-auto" data-clientes></ul>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label for="pm-tel" class="rotulo">WhatsApp</label><input id="pm-tel" name="telefone" class="campo" inputmode="tel" autocomplete="off" placeholder="(47) 99999-9999" value="${editando ? mascararTelefone(pedido.clienteTelefone) : ""}" data-foco-inicial /></div>
            <div><label for="pm-nome" class="rotulo">Nome</label><input id="pm-nome" name="nome" class="campo" autocomplete="off" placeholder="Nome do cliente" value="${pedido?.clienteNome ?? ""}" /></div>
          </div>
          <p class="flex items-center gap-2 rounded-xl border border-azul/30 bg-azul/10 px-3 py-2 text-[13px] text-azul-claro" data-achou hidden></p>
          <button type="button" class="botao botao-secundario h-10 min-h-0 text-sm" data-endereco-alternar></button>
          <div class="space-y-3 rounded-2xl border border-borda bg-superficie p-4" data-endereco hidden>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-[160px_1fr_96px]">
              <div class="col-span-2 sm:col-span-1"><label for="pm-cep" class="rotulo" data-rotulo-cep>CEP</label><input id="pm-cep" name="cep" class="campo" inputmode="numeric" placeholder="00000-000" /></div>
              <div class="col-span-2 sm:col-span-1"><label for="pm-rua" class="rotulo">Rua</label><input id="pm-rua" name="rua" class="campo" /></div>
              <div class="col-span-2 sm:col-span-1"><label for="pm-numero" class="rotulo">Número</label><input id="pm-numero" name="numero" class="campo" inputmode="numeric" /></div>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <div><label for="pm-compl" class="rotulo">Complemento</label><input id="pm-compl" name="complemento" class="campo" placeholder="Opcional" /></div>
              <div><label for="pm-bairro" class="rotulo">Bairro</label><input id="pm-bairro" name="bairro" class="campo" /></div>
            </div>
            <div class="grid grid-cols-[1fr_80px] gap-3">
              <div><label for="pm-cidade" class="rotulo">Cidade</label><input id="pm-cidade" name="cidade" class="campo" /></div>
              <div><label for="pm-uf" class="rotulo">UF</label><input id="pm-uf" name="uf" class="campo" maxlength="2" /></div>
            </div>
            <p class="text-xs text-texto-3">Esse endereço fica salvo no cliente e já vem preenchido nos próximos pedidos.</p>
          </div>
        </section>

        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold">Itens do pedido</h3>
            <a href="/admin#/precificacao" target="_blank" class="botao botao-fantasma h-9 min-h-0 text-sm" title="Abre a precificação numa aba nova. Quando voltar, a precificação salva já aparece aqui.">${icone("calculadora", 16)} Precificar</a>
          </div>
          <ul class="space-y-3" data-itens></ul>
          <button type="button" class="botao botao-secundario h-10 min-h-0 text-sm" data-adicionar>${icone("mais", 16)} Adicionar outro item</button>
        </section>

        <section class="grid gap-3 sm:grid-cols-2">
          <div>
            <label for="pm-status" class="rotulo">Situação</label>
            <select id="pm-status" name="status" class="campo">${STATUS_PEDIDO.filter((s) => s !== "novo" || pedido?.status === "novo").map((s) => html`<option value="${s}" ${s === (pedido?.status ?? "confirmado") ? html`selected` : ""}>${NOMES_STATUS_PEDIDO[s]}</option>`)}</select>
          </div>
          <div><label for="pm-data" class="rotulo">Data do pedido</label><input id="pm-data" name="data" type="date" class="campo" value="${pedido ? diaBR(new Date(pedido.criadoEm)) : diaBR()}" max="${diaBR()}" /></div>
          <div class="sm:col-span-2">
            <label for="pm-dono" class="rotulo">Cliente de</label>
            <select id="pm-dono" name="clienteDe" class="campo">
              <option value="">Ninguém em especial</option>
              ${usuarios.map((u) => html`<option value="${u.id}" ${u.id === (editando ? pedido.clienteDe?.id : estado.eu?.id) ? html`selected` : ""}>${u.nome}</option>`)}
            </select>
            <p class="mt-1 text-xs text-texto-3">De qual sócio é esse cliente.${editando && pedido.lancadoPor ? ` Lançado por ${pedido.lancadoPor.nome}.` : ""}</p>
          </div>
          <div class="sm:col-span-2"><label for="pm-obs" class="rotulo">Observações</label><textarea id="pm-obs" name="observacoes" class="campo" rows="2" placeholder="Opcional: combinados, prazo, forma de pagamento…">${pedido?.observacoes ?? ""}</textarea></div>
        </section>
      </div>

      <footer class="border-t border-borda px-5 py-4">
        <p role="alert" class="mb-3 rounded-xl border border-erro/40 bg-erro/10 px-3 py-2 text-sm text-erro" data-erro hidden></p>
        <dl class="numeros mb-3 grid grid-cols-3 gap-3 text-sm">
          <div><dt class="text-xs text-texto-3">Total</dt><dd class="font-display text-lg text-white" data-total></dd></div>
          <div><dt class="text-xs text-texto-3">Custo</dt><dd data-custo></dd></div>
          <div><dt class="text-xs text-texto-3">Lucro</dt><dd class="text-sucesso" data-lucro></dd></div>
        </dl>
        <button type="submit" class="botao botao-primario h-12 w-full">${icone("check", 18)} ${editando ? "Salvar alterações" : "Lançar pedido"}</button>
      </footer>
    </form>`,
  );

  const form = $("[data-form]", caixa);
  const campo = (n) => form.elements[n];

  // ---------- Partes que se redesenham ----------
  function desenharOrigens() {
    const alvo = $("[data-origens]", caixa);
    if (!alvo) return;
    desenhar(
      alvo,
      html`${ORIGENS_PEDIDO.map(
        (o) => html`<button type="button" data-origem="${o}" aria-pressed="${String(origem === o)}" class="min-h-[40px] cursor-pointer rounded-xl border px-3 text-xs font-medium transition ${origem === o ? "border-azul bg-azul/15 text-white" : "border-borda-forte text-texto-2 hover:border-azul/50"}">${NOMES_ORIGEM_PEDIDO[o]}</button>`,
      )}`,
    );
  }

  function custoDe(it) {
    if (it.tipo === "catalogo") return produto(it.produtoId)?.custo ?? 0;
    if (it.tipo === "precificacao") return acharPeca(it.precificacaoId)?.custo ?? 0;
    return lerValor(it.custo);
  }

  function linhaItem(it, i) {
    const p = it.tipo === "catalogo" ? produto(it.produtoId) : null;
    const peca = it.tipo === "precificacao" ? acharPeca(it.precificacaoId) : null;
    const botaoTipo = (tipo, rotulo) =>
      html`<button type="button" data-tipo-item="${tipo}" aria-pressed="${String(it.tipo === tipo)}" class="min-h-[36px] flex-1 cursor-pointer rounded-lg px-2 text-xs font-medium transition ${it.tipo === tipo ? "bg-azul-forte text-white" : "text-texto-2 hover:text-texto"}">${rotulo}</button>`;
    const grupos = pecasPrecificadas();
    return html`<li class="space-y-3 rounded-2xl border border-borda bg-superficie p-3" data-item="${i}">
      <div class="flex items-center gap-2">
        <div class="flex flex-1 gap-1 rounded-xl border border-borda bg-fundo/40 p-1" role="group" aria-label="Tipo do item">${botaoTipo("catalogo", "Do catálogo")}${botaoTipo("precificacao", "Da precificação")}${botaoTipo("personalizado", "Personalizado")}</div>
        ${itens.length > 1 ? html`<button type="button" class="botao-icone h-9 w-9 hover:text-erro" data-remover aria-label="Remover item">${icone("lixeira", 16)}</button>` : ""}
      </div>
      ${it.tipo === "catalogo"
        ? html`<div>
            <label class="rotulo">Produto</label>
            <select class="campo" data-campo="produtoId">
              <option value="">Escolha o produto…</option>
              ${produtos.map((x) => html`<option value="${x.id}" ${x.id === it.produtoId ? html`selected` : ""}>${x.nome} · ${moeda(x.preco)}${x.ativo ? "" : " (oculto no site)"}</option>`)}
            </select>
          </div>`
        : it.tipo === "precificacao"
          ? html`<div>
              <label class="rotulo">Precificação salva</label>
              ${grupos.length
                ? html`<select class="campo" data-campo="precificacaoId">
                    <option value="">Escolha a peça precificada…</option>
                    ${grupos.map(
                      (g) => html`<optgroup label="${g.grupo}">${g.pecas.map((x) => html`<option value="${x.id}" ${x.id === it.precificacaoId ? html`selected` : ""}>${x.nome} · ${moeda(x.preco)}</option>`)}</optgroup>`,
                    )}
                  </select>`
                : html`<p class="rounded-xl border border-dashed border-borda-forte px-3 py-3 text-sm text-texto-2">Nenhuma precificação salva ainda. Use o botão “Precificar” acima; quando voltar para esta aba, ela aparece aqui.</p>`}
              ${peca ? html`<input class="campo mt-2" data-campo="descricao" maxlength="120" value="${it.descricao}" aria-label="Nome da peça no pedido" placeholder="Nome da peça no pedido" />` : ""}
            </div>`
          : html`<div><label class="rotulo">O que é a peça</label><input class="campo" data-campo="descricao" maxlength="120" value="${it.descricao}" placeholder="Ex.: Chaveiro com o logo da empresa" /></div>`}
      <div class="grid gap-3 ${it.tipo === "personalizado" ? "grid-cols-[88px_1fr_1fr]" : "grid-cols-[88px_1fr]"}">
        <div><label class="rotulo">Qtd.</label><input class="campo numeros" inputmode="numeric" data-campo="quantidade" value="${it.quantidade}" /></div>
        <div>
          <label class="rotulo">Valor de cada (R$)</label>
          <input class="campo numeros" inputmode="decimal" data-campo="preco" value="${it.preco}" placeholder="0,00" />
        </div>
        ${it.tipo === "personalizado" ? html`<div><label class="rotulo">Custo de cada (R$)</label><input class="campo numeros" inputmode="decimal" data-campo="custo" value="${it.custo}" placeholder="Opcional" /></div>` : ""}
      </div>
      ${p
        ? html`<p class="text-xs leading-5 text-texto-3">Valor do catálogo: <button type="button" class="font-medium text-azul-claro underline-offset-2 hover:underline" data-preco-catalogo="${p.preco}">${moeda(p.preco)}</button>${p.precoLojista > 0 ? html` · lojista: <button type="button" class="font-medium text-azul-claro underline-offset-2 hover:underline" data-preco-catalogo="${p.precoLojista}">${moeda(p.precoLojista)}</button>` : ""}. Pode alterar o valor acima se precisar.</p>`
        : ""}
      ${peca ? html`<p class="numeros text-xs text-texto-3">Preço calculado: <button type="button" class="font-medium text-azul-claro hover:underline" data-preco-catalogo="${peca.preco}">${moeda(peca.preco)}</button> · custo ${moeda(peca.custo)} cada.</p>` : ""}
      ${p?.personalizavel || it.personalizacao
        ? html`<div><label class="rotulo">Personalização (o que o cliente quer)</label><input class="campo" data-campo="personalizacao" maxlength="400" value="${it.personalizacao}" placeholder="Ex.: nomes Ana e Bia, cor rosa" /></div>`
        : ""}
    </li>`;
  }

  function desenharItens() {
    desenhar($("[data-itens]", caixa), html`${itens.map(linhaItem)}`);
    totais();
  }

  function totais() {
    let total = 0, custo = 0;
    for (const it of itens) {
      const q = Math.max(1, Math.round(lerValor(it.quantidade)) || 1);
      total += lerValor(it.preco) * q;
      custo += custoDe(it) * q;
    }
    $("[data-total]", caixa).textContent = moeda(total);
    $("[data-custo]", caixa).textContent = moeda(custo);
    $("[data-lucro]", caixa).textContent = moeda(total - custo);
  }

  function desenharBotaoEndereco() {
    const alternar = $("[data-endereco-alternar]", caixa);
    const salvo = achado()?.endereco ?? pedido?.endereco;
    desenhar(alternar, html`${icone(enderecoAberto ? "fechar" : "localizacao", 16)} ${enderecoAberto ? "Não mudar o endereço" : salvo ? "Alterar endereço" : "Adicionar endereço"}`);
    $("[data-endereco]", caixa).hidden = !enderecoAberto;
  }

  const achado = () => estado.banco.clientes.find((c) => c.telefone === normalizarTelefone(campo("telefone").value));

  function preencherEndereco(e) {
    for (const n of ["cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"]) campo(n).value = e?.[n] ?? "";
  }

  function conferirCliente() {
    const c = achado();
    const aviso = $("[data-achou]", caixa);
    aviso.hidden = !c;
    if (c) {
      desenhar(aviso, html`${icone("check", 16)} <span>Cliente já cadastrado${c.endereco ? html`. Endereço salvo: ${enderecoEmLinha(c.endereco)}` : ", sem endereço salvo"}.</span>`);
      if (!campo("nome").value.trim() || campo("nome").value === nomeAutomatico) campo("nome").value = nomeAutomatico = c.nome;
      if (!enderecoAberto) preencherEndereco(c.endereco);
    }
    desenharBotaoEndereco();
  }

  function desenharClientes() {
    const termo = semAcento($("[data-busca-cliente]", caixa).value.trim());
    const digitos = termo.replace(/\D/g, "");
    const lista = [...estado.banco.clientes]
      .filter((c) => !termo || semAcento(c.nome).includes(termo) || (digitos && c.telefone.includes(digitos)) || semAcento(c.endereco?.cidade ?? "").includes(termo))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .slice(0, 80);
    desenhar(
      $("[data-clientes]", caixa),
      lista.length
        ? html`${lista.map(
            (c) => html`<li><button type="button" data-cliente="${c.telefone}" class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-superficie-2">
              <span class="min-w-0"><span class="block truncate font-medium">${c.nome}</span><span class="block truncate text-xs text-texto-3">${c.endereco ? `${c.endereco.cidade}/${c.endereco.uf}` : "Sem endereço"}</span></span>
              <span class="numeros shrink-0 text-xs text-texto-2">${formatarTelefone(c.telefone)}</span>
            </button></li>`,
          )}`
        : html`<li class="px-3 py-4 text-center text-sm text-texto-3">Nenhum cliente encontrado.</li>`,
    );
  }

  // ---------- Eventos ----------
  campo("telefone").addEventListener("input", (e) => {
    e.target.value = mascararTelefone(e.target.value);
    conferirCliente();
  });
  campo("uf").addEventListener("input", (e) => (e.target.value = e.target.value.toUpperCase().slice(0, 2)));
  campo("cep").addEventListener("input", async (e) => {
    const so = e.target.value.replace(/\D/g, "").slice(0, 8);
    e.target.value = so.length > 5 ? `${so.slice(0, 5)}-${so.slice(5)}` : so;
    if (so.length !== 8) return;
    const rotulo = $("[data-rotulo-cep]", caixa);
    rotulo.textContent = "CEP (buscando…)";
    try {
      const j = await (await fetch(`https://viacep.com.br/ws/${so}/json/`)).json();
      if (!j.erro) for (const [n, v] of [["rua", j.logradouro], ["bairro", j.bairro], ["cidade", j.localidade], ["uf", j.uf]]) if (v) campo(n).value = v;
    } catch {
      /* sem internet: preenche à mão */
    } finally {
      rotulo.textContent = "CEP";
    }
  });

  caixa.addEventListener("input", (e) => {
    if (e.target.matches("[data-busca-cliente]")) return desenharClientes();
    const c = e.target.closest("[data-campo]");
    if (!c || c.tagName === "SELECT") return;
    const i = Number(c.closest("[data-item]").dataset.item);
    const nome = c.dataset.campo;
    if (["quantidade", "preco", "custo"].includes(nome)) c.value = c.value.replace(nome === "quantidade" ? /\D/g : /[^\d.,]/g, "");
    itens[i][nome] = c.value;
    if (!["descricao", "personalizacao"].includes(nome)) totais();
  });

  caixa.addEventListener("change", (e) => {
    const c = e.target.closest("select[data-campo]");
    if (!c) return;
    const i = Number(c.closest("[data-item]").dataset.item);
    if (c.dataset.campo === "produtoId") {
      const p = produto(c.value);
      itens[i].produtoId = c.value;
      if (p) itens[i].preco = emReais(p.preco); // vem o valor certinho; pode mudar depois
    } else {
      const peca = acharPeca(c.value);
      itens[i].precificacaoId = c.value;
      if (peca) Object.assign(itens[i], { descricao: peca.nome, preco: emReais(peca.preco), quantidade: String(Math.max(1, Math.round(peca.quantidade) || 1)) });
    }
    desenharItens();
  });

  caixa.addEventListener("click", (e) => {
    const o = e.target.closest("[data-origem]");
    if (o) {
      origem = o.dataset.origem;
      desenharOrigens();
    }
    if (e.target.closest("[data-escolher-cliente]")) {
      listaClientesAberta = !listaClientesAberta;
      $("[data-lista-clientes]", caixa).hidden = !listaClientesAberta;
      if (listaClientesAberta) {
        desenharClientes();
        $("[data-busca-cliente]", caixa).focus();
      }
    }
    const cli = e.target.closest("[data-cliente]");
    if (cli) {
      const c = estado.banco.clientes.find((x) => x.telefone === cli.dataset.cliente);
      campo("telefone").value = mascararTelefone(c.telefone);
      campo("nome").value = nomeAutomatico = c.nome;
      listaClientesAberta = false;
      $("[data-lista-clientes]", caixa).hidden = true;
      conferirCliente();
    }
    if (e.target.closest("[data-adicionar]")) {
      itens.push(novoItem(itens.at(-1)?.tipo ?? "catalogo"));
      desenharItens();
    }
    if (e.target.closest("[data-endereco-alternar]")) {
      enderecoAberto = !enderecoAberto;
      if (enderecoAberto) preencherEndereco(achado()?.endereco ?? pedido?.endereco ?? null);
      desenharBotaoEndereco();
      if (enderecoAberto) campo("cep").focus();
    }
    const linha = e.target.closest("[data-item]");
    if (!linha) return;
    const i = Number(linha.dataset.item);
    const t = e.target.closest("[data-tipo-item]");
    if (t && t.dataset.tipoItem !== itens[i].tipo) {
      itens[i] = { ...novoItem(t.dataset.tipoItem), quantidade: itens[i].quantidade };
      desenharItens();
    }
    if (e.target.closest("[data-remover]")) {
      itens.splice(i, 1);
      desenharItens();
    }
    const pc = e.target.closest("[data-preco-catalogo]");
    if (pc) {
      itens[i].preco = emReais(Number(pc.dataset.precoCatalogo));
      desenharItens();
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const erro = $("[data-erro]", caixa);
    const falhar = (msg) => {
      erro.textContent = msg;
      erro.hidden = false;
      erro.scrollIntoView({ block: "nearest" });
    };
    erro.hidden = true;

    if (campo("nome").value.trim().length < 2) return falhar("Informe o nome do cliente.");
    if (normalizarTelefone(campo("telefone").value).length < 10) return falhar("Informe o WhatsApp do cliente com DDD.");
    for (const [i, it] of itens.entries()) {
      const n = itens.length > 1 ? `Item ${i + 1}: ` : "";
      if (it.tipo === "catalogo" && !it.produtoId) return falhar(`${n}escolha o produto.`);
      if (it.tipo === "precificacao" && !acharPeca(it.precificacaoId)) return falhar(`${n}escolha a precificação.`);
      if (it.tipo === "personalizado" && it.descricao.trim().length < 2) return falhar(`${n}descreva a peça personalizada.`);
      if (!(lerValor(it.preco) > 0)) return falhar(`${n}informe o valor.`);
    }

    const endereco = enderecoAberto ? Object.fromEntries(["cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"].map((n) => [n, campo(n).value])) : null;
    const dados = {
      id: pedido?.id,
      origem,
      nome: campo("nome").value,
      telefone: campo("telefone").value,
      endereco,
      status: campo("status").value,
      data: campo("data").value,
      clienteDe: campo("clienteDe").value,
      observacoes: campo("observacoes").value,
      itens: itens.map((it) => ({
        tipo: it.tipo,
        produtoId: it.produtoId,
        precificacaoId: it.precificacaoId,
        descricao: it.descricao,
        cor: it.cor ?? "",
        personalizacao: it.personalizacao,
        quantidade: Math.max(1, Math.round(lerValor(it.quantidade)) || 1),
        preco: lerValor(it.preco),
        custo: lerValor(it.custo),
      })),
    };
    const r = await comBotao(form.querySelector("[type=submit]"), () => executar(editando ? "editarPedido" : "lancarPedido", dados));
    if (!r) return;
    avisar(editando ? (r.mudou ? `Pedido #${r.numero} atualizado.` : "Nada mudou.") : `Pedido #${r.numero} lançado.`);
    fechar();
  });

  desenharOrigens();
  desenharItens();
  if (editando) preencherEndereco(pedido.endereco);
  desenharBotaoEndereco();
  focar();
}
