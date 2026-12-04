// Clientes: todos que já pediram, com compras, telefone, endereço e anotações internas.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone, iconeWhatsapp } from "../../ui/icones.js";
import { abrirModal, botaoFechar } from "../../ui/modal.js";
import { dataCurta, enderecoEmLinha, moeda } from "../../comum/formato.js";
import { formatarTelefone, linkWhatsapp } from "../../comum/telefone.js";
import { ehVenda } from "../../comum/financeiro.js";
import { comBotao, estado, executar, seloPedido, tituloPagina } from "../comum.js";

function clientesComCompras() {
  const b = estado.banco;
  return b.clientes.map((c) => {
    const pedidos = b.pedidos.filter((p) => p.clienteTelefone === c.telefone).sort((x, y) => y.criadoEm.localeCompare(x.criadoEm));
    return { ...c, pedidos, totalGasto: pedidos.filter(ehVenda).reduce((s, p) => s + p.total, 0), ultimo: pedidos[0]?.criadoEm ?? null };
  });
}

export function montar(main) {
  let busca = "";
  let ordem = "recentes";
  let detalhe = null;

  desenhar(
    main,
    html`<div data-titulo></div>
      <div class="mb-4 flex flex-col gap-3 sm:flex-row">
        <div class="relative flex-1 sm:max-w-sm">
          ${icone("busca", 17, "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-3")}
          <input class="campo pl-10" placeholder="Nome, telefone ou cidade" aria-label="Buscar cliente" data-busca />
        </div>
        <select class="campo sm:ml-auto sm:w-52" aria-label="Ordenar" data-ordem>
          <option value="recentes">Compraram por último</option>
          <option value="gasto">Mais gastaram</option>
          <option value="nome">Nome (A-Z)</option>
        </select>
      </div>
      <div class="cartao overflow-x-auto" data-tabela></div>`,
  );

  function desenharLista() {
    const todos = clientesComCompras();
    desenhar($("[data-titulo]", main), tituloPagina("Clientes", `${todos.length} clientes. O cadastro é criado sozinho no primeiro pedido pelo catálogo.`));
    const termo = busca.trim().toLowerCase();
    const digitos = termo.replace(/\D/g, "");
    const lista = todos
      .filter((c) => !termo || c.nome.toLowerCase().includes(termo) || (digitos && c.telefone.includes(digitos)) || c.endereco?.cidade.toLowerCase().includes(termo))
      .sort((a, b) => (ordem === "gasto" ? b.totalGasto - a.totalGasto : ordem === "nome" ? a.nome.localeCompare(b.nome) : (b.ultimo ?? "").localeCompare(a.ultimo ?? "")));
    desenhar(
      $("[data-tabela]", main),
      html`<table class="w-full min-w-[680px] text-sm">
          <thead class="text-left text-xs text-texto-3"><tr>
            <th class="px-5 py-3 font-medium">Cliente</th><th class="px-3 py-3 font-medium">Cidade</th><th class="px-3 py-3 text-right font-medium">Pedidos</th><th class="px-3 py-3 text-right font-medium">Total gasto</th><th class="px-5 py-3 text-right font-medium">Último pedido</th>
          </tr></thead>
          <tbody class="divide-y divide-borda border-t border-borda">
            ${lista.map(
              (c) => html`<tr data-abrir="${c.telefone}" class="cursor-pointer transition hover:bg-superficie-2">
                <td class="px-5 py-3"><button type="button" class="text-left" data-abrir="${c.telefone}"><span class="block font-medium">${c.nome}</span><span class="numeros block text-xs text-texto-3">${formatarTelefone(c.telefone)}</span></button></td>
                <td class="px-3 py-3 text-texto-2">${c.endereco ? `${c.endereco.cidade}/${c.endereco.uf}` : "—"}</td>
                <td class="numeros px-3 py-3 text-right">${c.pedidos.length}</td>
                <td class="numeros px-3 py-3 text-right font-semibold">${moeda(c.totalGasto)}</td>
                <td class="numeros px-5 py-3 text-right text-texto-2">${c.ultimo ? dataCurta(c.ultimo) : "—"}</td>
              </tr>`,
            )}
          </tbody>
        </table>
        ${lista.length === 0 ? html`<p class="p-10 text-center text-sm text-texto-3">Nenhum cliente encontrado.</p>` : ""}`,
    );
  }

  function abrirDetalhe(tel) {
    const { caixa, fechar } = abrirModal({ rotulo: "Cliente", tipo: "gaveta", aoFechar: () => (detalhe = null) });

    function redesenhar() {
      const c = clientesComCompras().find((x) => x.telefone === tel);
      if (!c) return fechar();
      caixa.setAttribute("aria-label", c.nome);
      desenhar(
        caixa,
        html`<header class="flex items-center gap-3 border-b border-borda px-5 py-4">
            <span class="grid h-11 w-11 place-items-center rounded-full bg-azul/15 font-display text-sm text-azul-claro">${c.nome.split(" ").slice(0, 2).map((x) => x[0]).join("").toUpperCase()}</span>
            <div class="min-w-0 flex-1"><p class="truncate font-semibold">${c.nome}</p><p class="numeros text-xs text-texto-3">Cliente desde ${dataCurta(c.criadoEm)}</p></div>
            ${botaoFechar()}
          </header>
          <div class="rolagem-fina flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <dl class="numeros grid grid-cols-2 gap-3">
              <div class="rounded-2xl border border-borda bg-superficie p-3"><dt class="text-xs text-texto-3">Total gasto</dt><dd class="font-display text-base">${moeda(c.totalGasto)}</dd></div>
              <div class="rounded-2xl border border-borda bg-superficie p-3"><dt class="text-xs text-texto-3">Pedidos</dt><dd class="font-display text-base">${c.pedidos.length}</dd></div>
            </dl>
            <div class="space-y-2 rounded-2xl border border-borda bg-superficie p-4 text-sm">
              <p class="numeros flex items-center gap-2">${icone("telefone", 16, "text-texto-3")}${formatarTelefone(c.telefone)}</p>
              <p class="flex gap-2">${icone("localizacao", 16, "mt-0.5 shrink-0 text-texto-3")}${c.endereco ? enderecoEmLinha(c.endereco) : "Sem endereço"}</p>
              <a href="${linkWhatsapp(c.telefone, `Olá, ${c.nome.split(" ")[0]}! Aqui é da Trio3D.`)}" target="_blank" rel="noopener noreferrer" class="botao botao-whats mt-2 w-full">${iconeWhatsapp(18)} Chamar no WhatsApp</a>
            </div>
            <div><label for="cli-nome-ed" class="rotulo">Nome</label><input id="cli-nome-ed" class="campo" value="${c.nome}" /></div>
            <div>
              <label for="cli-notas" class="rotulo">Anotações internas</label>
              <textarea id="cli-notas" class="campo" placeholder="Preferências, medidas, combinados…">${c.anotacoes}</textarea>
              <button type="button" class="botao botao-primario mt-2 w-full" data-salvar hidden>Salvar</button>
            </div>
            <div>
              <p class="rotulo">Compras</p>
              <ul class="divide-y divide-borda overflow-hidden rounded-2xl border border-borda">
                ${c.pedidos.map(
                  (p) => html`<li><a href="#/pedidos?abrir=${p.id}" class="block px-4 py-3 text-sm hover:bg-superficie-2">
                    <div class="flex items-center justify-between gap-2"><span class="font-medium">#${p.numero} · ${dataCurta(p.criadoEm)}</span>${seloPedido(p.status)}</div>
                    <p class="mt-1 truncate text-xs text-texto-3">${p.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(", ")}</p>
                    <p class="numeros mt-1 text-right text-sm font-semibold">${moeda(p.total)}</p>
                  </a></li>`,
                )}
                ${c.pedidos.length === 0 ? html`<li class="px-4 py-6 text-center text-sm text-texto-3">Sem pedidos.</li>` : ""}
              </ul>
            </div>
          </div>`,
      );
      const nome = $("#cli-nome-ed", caixa), notas = $("#cli-notas", caixa), salvar = $("[data-salvar]", caixa);
      const mudou = () => (salvar.hidden = nome.value === c.nome && notas.value === c.anotacoes);
      nome.addEventListener("input", mudou);
      notas.addEventListener("input", mudou);
      salvar.addEventListener("click", () => comBotao(salvar, () => executar("salvarCliente", { telefone: c.telefone, nome: nome.value, anotacoes: notas.value }, { mensagem: "Cliente atualizado." })));
    }
    redesenhar();
    detalhe = { redesenhar, fechar };
  }

  main.addEventListener("click", (e) => {
    const a = e.target.closest("[data-abrir]");
    if (a) abrirDetalhe(a.dataset.abrir);
  });
  $("[data-busca]", main).addEventListener("input", (e) => {
    busca = e.target.value;
    desenharLista();
  });
  $("[data-ordem]", main).addEventListener("change", (e) => {
    ordem = e.target.value;
    desenharLista();
  });
  desenharLista();
  return {
    atualizar() {
      desenharLista();
      detalhe?.redesenhar();
    },
    destruir: () => detalhe?.fechar(),
  };
}
