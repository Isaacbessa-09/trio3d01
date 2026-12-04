// Pedidos: filtro por situação e por sócio, busca e detalhe em gaveta
// (mudar situação, cliente de, editar, histórico de alterações, falar com o cliente, excluir).

import { $, desenhar, html } from "../../ui/dom.js";
import { icone, iconeWhatsapp } from "../../ui/icones.js";
import { abrirModal, botaoFechar } from "../../ui/modal.js";
import { NOMES_ORIGEM_PEDIDO, NOMES_STATUS_PEDIDO, dataHora, enderecoEmLinha, moeda } from "../../comum/formato.js";
import { formatarTelefone, linkWhatsapp } from "../../comum/telefone.js";
import { STATUS_PEDIDO } from "../../comum/tipos.js";
import { comBotao, estado, executar, irPara, seloPedido, tituloPagina } from "../comum.js";
import { abrirFormPedido, abrirLancarPedido } from "../pedido-manual.js";

export function montar(main, params) {
  let filtro = STATUS_PEDIDO.includes(params.status) ? params.status : "todos";
  let busca = "";
  let socio = "todos"; // filtro "cliente de"
  let detalhe = null; // { id, redesenhar, fechar }
  let saindo = false;

  desenhar(
    main,
    html`${tituloPagina(
      "Pedidos",
      "Pedidos do catálogo e os lançados à mão. Um alerta aparece aqui quando chega pedido novo.",
      html`<button type="button" class="botao botao-primario" data-lancar-pedido>${icone("mais", 18)} Lançar pedido</button>`,
    )}
      <div class="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div class="sem-barra flex gap-1 overflow-x-auto rounded-xl border border-borda bg-superficie p-1" data-filtros></div>
        <select class="campo lg:ml-auto lg:w-48" aria-label="Cliente de" data-socio></select>
        <div class="relative lg:w-72">
          ${icone("busca", 17, "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-3")}
          <input class="campo pl-10" placeholder="Nome, número ou telefone" aria-label="Buscar pedido" data-busca />
        </div>
      </div>
      <div class="cartao overflow-hidden" data-lista></div>`,
  );

  const pedidos = () => [...estado.banco.pedidos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

  function desenharLista() {
    const todos = pedidos();
    const contagem = { todos: todos.length };
    todos.forEach((p) => (contagem[p.status] = (contagem[p.status] ?? 0) + 1));
    desenhar(
      $("[data-filtros]", main),
      html`${["todos", ...STATUS_PEDIDO].map(
        (s) => html`<button type="button" data-filtro="${s}" aria-pressed="${String(filtro === s)}" class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${filtro === s ? "bg-azul-forte text-white" : "text-texto-2 hover:text-texto"}">
          ${s === "todos" ? "Todos" : NOMES_STATUS_PEDIDO[s]} <span class="numeros opacity-70">${contagem[s] ?? 0}</span>
        </button>`,
      )}`,
    );
    const socios = estado.banco.usuarios;
    desenhar(
      $("[data-socio]", main),
      html`<option value="todos">Cliente de: todos</option><option value="ninguem" ${socio === "ninguem" ? html`selected` : ""}>Sem sócio</option>${socios.map((u) => html`<option value="${u.id}" ${socio === u.id ? html`selected` : ""}>Cliente de ${u.nome}</option>`)}`,
    );
    const termo = busca.trim().toLowerCase();
    const digitos = termo.replace(/\D/g, "");
    const doSocio = (p) => socio === "todos" || (socio === "ninguem" ? !p.clienteDe : p.clienteDe?.id === socio);
    const lista = todos.filter(
      (p) => (filtro === "todos" || p.status === filtro) && doSocio(p) && (!termo || p.clienteNome.toLowerCase().includes(termo) || String(p.numero).includes(termo) || (digitos && p.clienteTelefone.includes(digitos))),
    );
    desenhar(
      $("[data-lista]", main),
      lista.length === 0
        ? html`<p class="p-10 text-center text-sm text-texto-3">Nenhum pedido aqui.</p>`
        : html`<ul class="divide-y divide-borda">
            ${lista.map(
              (p) => html`<li><button type="button" data-abrir="${p.id}" class="flex w-full cursor-pointer items-center gap-4 px-5 py-3.5 text-left transition hover:bg-superficie-2">
                <span class="numeros relative w-14 font-display text-xs text-texto-3">
                  ${!p.visto ? html`<span class="absolute -left-3 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-azul-claro shadow-[0_0_8px_#1f8bff]" aria-label="Não visto"></span>` : ""}#${p.numero}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-medium">${p.clienteNome}</span>
                  <span class="block truncate text-xs text-texto-3">${dataHora(p.criadoEm)}${p.origem && p.origem !== "site" ? ` · ${NOMES_ORIGEM_PEDIDO[p.origem] ?? "Lançado à mão"}` : ""}${p.clienteDe ? ` · de ${p.clienteDe.nome}` : ""} · ${p.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(", ")}</span>
                </span>
                ${seloPedido(p.status)}
                <span class="numeros hidden w-24 text-right text-sm font-semibold sm:block">${moeda(p.total)}</span>
              </button></li>`,
            )}
          </ul>`,
    );
  }

  function abrirDetalhe(id) {
    const p0 = estado.banco.pedidos.find((x) => x.id === id);
    if (!p0) return;
    if (!p0.visto) executar("marcarVistos", { tipo: "pedidos", ids: [id] });
    const { caixa, fechar } = abrirModal({
      rotulo: `Pedido ${p0.numero}`,
      tipo: "gaveta",
      aoFechar: () => {
        detalhe = null;
        if (params.abrir && !saindo) irPara("pedidos");
      },
    });

    function redesenhar() {
      const p = estado.banco.pedidos.find((x) => x.id === id);
      if (!p) return fechar();
      const mensagem = `Olá, ${p.clienteNome.split(" ")[0]}! Aqui é da Trio3D, sobre o seu pedido #${p.numero}.`;
      desenhar(
        caixa,
        html`<header class="flex items-center gap-3 border-b border-borda px-5 py-4">
            <div class="flex-1"><p class="font-display text-xs tracking-widest text-azul-claro">PEDIDO #${p.numero}</p><p class="text-xs text-texto-3">${dataHora(p.criadoEm)} · ${NOMES_ORIGEM_PEDIDO[p.origem ?? "site"] ?? "Lançado à mão"}</p></div>
            ${botaoFechar()}
          </header>
          <div class="rolagem-fina flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <div>
              <p class="rotulo">Situação</p>
              <div class="grid grid-cols-3 gap-1.5">
                ${STATUS_PEDIDO.map(
                  (s) => html`<button type="button" data-status="${s}" aria-pressed="${String(p.status === s)}" class="min-h-[40px] cursor-pointer rounded-lg border px-2 text-xs font-medium transition ${p.status === s ? "border-azul bg-azul/20 text-white" : "border-borda-forte text-texto-2 hover:border-azul/50"}">${NOMES_STATUS_PEDIDO[s]}</button>`,
                )}
              </div>
              <p class="mt-2 text-xs text-texto-3">Só entra no faturamento a partir de “Confirmado”.</p>
            </div>
            <div class="grid gap-2 sm:grid-cols-2">
              <div>
                <label for="cliente-de" class="rotulo">Cliente de</label>
                <select id="cliente-de" class="campo" data-cliente-de>
                  <option value="">Ninguém em especial</option>
                  ${estado.banco.usuarios.filter((u) => u.ativo || u.id === p.clienteDe?.id).map((u) => html`<option value="${u.id}" ${u.id === p.clienteDe?.id ? html`selected` : ""}>${u.nome}</option>`)}
                </select>
              </div>
              <div class="text-xs leading-5 text-texto-3 sm:pt-6">
                ${p.lancadoPor ? html`Lançado por <strong class="text-texto-2">${p.lancadoPor.nome}</strong>` : html`Feito pelo ${p.link ? "link" : "site"}`}
                ${p.link ? html`<span class="block">Link: “${p.link.nome}”</span>` : ""}
              </div>
            </div>
            <div class="rounded-2xl border border-borda bg-superficie p-4">
              <p class="font-semibold">${p.clienteNome}</p>
              <p class="numeros text-sm text-texto-2">${formatarTelefone(p.clienteTelefone)}</p>
              <p class="mt-2 flex gap-2 text-sm text-texto-2">${icone("localizacao", 16, "mt-0.5 shrink-0")} ${p.endereco ? enderecoEmLinha(p.endereco) : "Sem endereço"}</p>
              <a href="${linkWhatsapp(p.clienteTelefone, mensagem)}" target="_blank" rel="noopener noreferrer" class="botao botao-whats mt-3 w-full">${iconeWhatsapp(18)} Conversar com o cliente</a>
            </div>
            <div>
              <p class="rotulo">Itens</p>
              <ul class="divide-y divide-borda rounded-2xl border border-borda">
                ${p.itens.map(
                  (i) => html`<li class="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span><span class="numeros font-semibold">${i.quantidade}x</span> ${i.nome}${i.cor ? html`<span class="block text-xs text-texto-3">${i.cor}</span>` : ""}${i.personalizacao ? html`<span class="mt-1 block rounded-lg border border-roxo/30 bg-roxo/10 px-2 py-1 text-xs text-[#d6d0ff]"><strong>Personalização:</strong> ${i.personalizacao}</span>` : ""}</span>
                    <span class="numeros">${moeda(i.preco * i.quantidade)}</span>
                  </li>`,
                )}
              </ul>
            </div>
            ${p.observacoes ? html`<div><p class="rotulo">Observações do cliente</p><p class="rounded-2xl border border-borda bg-superficie p-4 text-sm leading-6">${p.observacoes}</p></div>` : ""}
            <dl class="numeros space-y-1.5 rounded-2xl border border-borda bg-superficie p-4 text-sm">
              <div class="flex justify-between"><dt class="text-texto-2">Total</dt><dd class="font-semibold">${moeda(p.total)}</dd></div>
              <div class="flex justify-between"><dt class="text-texto-2">Custo de produção</dt><dd>${moeda(p.custoTotal)}</dd></div>
              <div class="flex justify-between border-t border-borda pt-1.5"><dt class="text-texto-2">Lucro</dt><dd class="font-semibold text-sucesso">${moeda(p.total - p.custoTotal)}</dd></div>
            </dl>
            <div>
              <p class="rotulo flex items-center gap-1.5">${icone("relogio", 15)} Histórico</p>
              ${(p.historico ?? []).length
                ? html`<ol class="relative space-y-3 border-l border-borda-forte pl-4">
                    ${[...p.historico].reverse().map(
                      (h) => html`<li class="relative text-sm">
                        <span class="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-fundo-2 bg-azul"></span>
                        <p class="leading-5">${h.texto}</p>
                        <p class="numeros text-xs text-texto-3">${h.por} · ${dataHora(h.quando)}</p>
                      </li>`,
                    )}
                  </ol>`
                : html`<p class="text-sm text-texto-3">Nenhuma alteração registrada ainda.</p>`}
            </div>
          </div>
          <footer class="grid grid-cols-2 gap-2 border-t border-borda px-5 py-3">
            <button type="button" data-editar class="botao botao-secundario">${icone("editar", 17)} Editar pedido</button>
            <button type="button" data-excluir class="botao botao-fantasma text-erro hover:text-erro">${icone("lixeira", 17)} Excluir</button>
          </footer>`,
      );
    }

    caixa.addEventListener("click", async (e) => {
      const s = e.target.closest("[data-status]");
      if (s) {
        const p = estado.banco.pedidos.find((x) => x.id === id);
        await comBotao(s, () => executar("mudarStatusPedido", { id, status: s.dataset.status }, { mensagem: `Pedido #${p.numero}: ${NOMES_STATUS_PEDIDO[s.dataset.status]}` }));
      }
      if (e.target.closest("[data-editar]")) abrirFormPedido({ pedido: estado.banco.pedidos.find((y) => y.id === id) });
      const x = e.target.closest("[data-excluir]");
      if (x) {
        const p = estado.banco.pedidos.find((y) => y.id === id);
        if (!confirm(`Excluir o pedido #${p.numero}? Isso não pode ser desfeito.`)) return;
        const r = await comBotao(x, () => executar("excluirPedido", { id }, { mensagem: "Pedido excluído." }));
        if (r) fechar();
      }
    });

    caixa.addEventListener("change", (e) => {
      if (e.target.matches("[data-cliente-de]")) executar("definirClienteDe", { id, clienteDe: e.target.value }, { mensagem: "Cliente de atualizado." });
    });

    redesenhar();
    detalhe = { id, redesenhar, fechar };
  }

  main.addEventListener("click", (e) => {
    if (e.target.closest("[data-lancar-pedido]")) return abrirLancarPedido();
    const f = e.target.closest("[data-filtro]");
    if (f) {
      filtro = f.dataset.filtro;
      desenharLista();
    }
    const a = e.target.closest("[data-abrir]");
    if (a) abrirDetalhe(a.dataset.abrir);
  });
  $("[data-socio]", main).addEventListener("change", (e) => {
    socio = e.target.value;
    desenharLista();
  });
  $("[data-busca]", main).addEventListener("input", (e) => {
    busca = e.target.value;
    desenharLista();
  });

  desenharLista();
  if (params.abrir) abrirDetalhe(params.abrir);

  return {
    atualizar() {
      desenharLista();
      detalhe?.redesenhar();
    },
    destruir() {
      saindo = true;
      detalhe?.fechar();
    },
  };
}
