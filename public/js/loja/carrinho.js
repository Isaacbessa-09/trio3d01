// Carrinho em gaveta lateral: itens → dados de entrega → pedido enviado pelo WhatsApp.

import { $, api, cru, desenhar, html } from "../ui/dom.js";
import { icone, iconeWhatsapp } from "../ui/icones.js";
import { abrirModal, botaoFechar } from "../ui/modal.js";
import { moeda } from "../comum/formato.js";
import { mascararTelefone, validarCelular } from "../comum/telefone.js";
import { ENDERECO_VAZIO, carrinho, catalogo, conta, contexto, mudarQuantidade } from "./estado.js";
import { imagemProduto } from "./cartao.js";

export function abrirCarrinho({ aoFechar } = {}) {
  let etapa = "itens";
  let pedido = null;
  let pararDeOuvir = () => {};
  const { caixa, fechar } = abrirModal({
    rotulo: "Carrinho",
    tipo: "gaveta",
    aoFechar: () => {
      pararDeOuvir();
      aoFechar?.();
    },
  });

  const linhas = () =>
    carrinho
      .obter()
      .map((i, indice) => ({ ...i, indice, produto: catalogo.mapa.get(i.produtoId) }))
      .filter((l) => l.produto);
  const total = () => linhas().reduce((s, l) => s + l.produto.preco * l.quantidade, 0);
  const qtdTotal = () => linhas().reduce((s, l) => s + l.quantidade, 0);

  function cabecalho() {
    const q = qtdTotal();
    const titulo = etapa === "itens" ? "Seu carrinho" : etapa === "dados" ? "Dados para entrega" : "Pedido enviado";
    return html`<header class="flex items-center gap-3 border-b border-borda px-5 py-4">
      ${etapa === "dados" ? html`<button type="button" class="botao-icone -ml-2" data-voltar aria-label="Voltar para os itens">${icone("voltar")}</button>` : ""}
      <div class="flex-1">
        <h2 class="text-lg font-semibold">${titulo}</h2>
        ${etapa !== "enviado" ? html`<p class="text-xs text-texto-3">${q} ${q === 1 ? "item" : "itens"} · Etapa ${etapa === "itens" ? "1" : "2"} de 2</p>` : ""}
      </div>
      ${botaoFechar()}
    </header>`;
  }

  function telaItens() {
    const ls = linhas();
    if (ls.length === 0)
      return html`<div class="rolagem-fina flex-1 overflow-y-auto px-5 py-4">
        <div class="grid h-full place-items-center text-center">
          <div>
            <div class="mx-auto grid h-20 w-20 place-items-center rounded-3xl border border-borda bg-superficie text-azul-claro">${icone("carrinho", 34, "", 'stroke-width="1.4"')}</div>
            <p class="mt-4 font-semibold">Seu carrinho está vazio</p>
            <p class="mt-1 text-sm text-texto-2">Escolha peças no catálogo e elas aparecem aqui.</p>
            <button type="button" class="botao botao-secundario mt-5" data-acao="fechar">Ver produtos</button>
          </div>
        </div>
      </div>`;
    return html`<div class="rolagem-fina flex-1 overflow-y-auto px-5 py-4">
        <ul class="space-y-3">
          ${ls.map(
            (l) => html`<li class="flex gap-3 rounded-2xl border border-borda bg-superficie p-3">
              <div class="h-20 w-20 shrink-0 rounded-xl bg-[radial-gradient(circle,rgba(31,139,255,.25),transparent_70%)] p-1.5">${imagemProduto(l.produto, "h-full w-full")}</div>
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium">${l.produto.nome}</p>
                ${l.cor ? html`<p class="text-xs text-texto-3">Cor: ${l.cor}</p>` : ""}
                ${l.personalizacao ? html`<p class="mt-1 line-clamp-3 rounded-lg border border-roxo/30 bg-roxo/10 px-2 py-1 text-xs text-[#d6d0ff]"><span class="font-semibold">Personalização:</span> ${l.personalizacao}</p>` : ""}
                <div class="mt-2 flex items-center justify-between gap-2">
                  <div class="flex h-10 items-center rounded-lg border border-borda-forte">
                    <button type="button" class="botao-icone h-10 w-10" data-mudar="${l.indice}" data-nova="${l.quantidade - 1}" aria-label="${l.quantidade === 1 ? "Remover item" : "Diminuir"}">${icone(l.quantidade === 1 ? "lixeira" : "menos", 16)}</button>
                    <span class="numeros w-7 text-center text-sm font-semibold">${l.quantidade}</span>
                    <button type="button" class="botao-icone h-10 w-10" data-mudar="${l.indice}" data-nova="${l.quantidade + 1}" aria-label="Aumentar">${icone("mais", 16)}</button>
                  </div>
                  <p class="numeros text-sm font-semibold">${moeda(l.produto.preco * l.quantidade)}</p>
                </div>
              </div>
            </li>`,
          )}
        </ul>
      </div>
      <footer class="border-t border-borda px-5 py-4">
        <div class="flex items-baseline justify-between">
          <span class="text-texto-2">Total</span>
          <span class="numeros font-display text-xl">${moeda(total())}</span>
        </div>
        <p class="mt-1 text-xs text-texto-3">Frete combinado pelo WhatsApp depois do pedido.</p>
        <button type="button" class="botao botao-primario mt-4 h-12 w-full" data-finalizar>Finalizar pedido ${icone("seta", 18)}</button>
      </footer>`;
  }

  const campo = (id, rotulo, valor, extra = "") =>
    html`<div>
      <label for="${id}" class="rotulo" data-rotulo="${id}">${rotulo}</label>
      <input id="${id}" name="${id}" class="campo" value="${valor}" ${cru(extra)} />
      <p id="${id}-erro" class="mt-1 text-xs text-erro" hidden></p>
    </div>`;

  function telaDados() {
    const c = conta.obter();
    const e = c?.endereco ?? ENDERECO_VAZIO;
    return html`<form class="flex min-h-0 flex-1 flex-col" novalidate data-form>
      <div class="rolagem-fina flex-1 space-y-4 overflow-y-auto px-5 py-4">
        ${c?.endereco ? html`<p class="flex items-center gap-2 rounded-xl border border-azul/30 bg-azul/10 px-3 py-2 text-[13px] text-azul-claro">${icone("check", 16)} Puxamos seu último endereço. Confira antes de enviar.</p>` : ""}
        ${campo("nome", "Nome completo", c?.nome ?? "", 'autocomplete="name" data-foco-inicial')}
        ${campo("telefone", "WhatsApp", c ? mascararTelefone(c.telefone) : "", 'inputmode="tel" autocomplete="tel-national" placeholder="(47) 99999-9999"')}
        <div class="grid grid-cols-[1fr_auto] items-end gap-3">
          ${campo("cep", "CEP", e.cep, 'inputmode="numeric" autocomplete="postal-code" placeholder="00000-000"')}
          <a href="https://buscacepinter.correios.com.br/" target="_blank" rel="noopener noreferrer" class="pb-3 text-xs text-azul-claro underline-offset-2 hover:underline">Não sei</a>
        </div>
        <div class="grid grid-cols-[1fr_96px] gap-3">
          ${campo("rua", "Rua", e.rua, 'autocomplete="address-line1"')}
          ${campo("numero", "Número", e.numero, 'inputmode="numeric"')}
        </div>
        <div class="grid grid-cols-2 gap-3">
          ${campo("complemento", "Complemento", e.complemento, 'placeholder="Opcional"')}
          ${campo("bairro", "Bairro", e.bairro)}
        </div>
        <div class="grid grid-cols-[1fr_80px] gap-3">
          ${campo("cidade", "Cidade", e.cidade, 'autocomplete="address-level2"')}
          ${campo("uf", "UF", e.uf, 'autocomplete="address-level1" maxlength="2"')}
        </div>
        <div>
          <label for="obs" class="rotulo">Alguma informação a mais?</label>
          <textarea id="obs" name="obs" class="campo" placeholder="Ex.: prefiro retirar, quero embalar para presente, horário para entrega…"></textarea>
        </div>
      </div>
      <footer class="border-t border-borda px-5 py-4">
        <p role="alert" data-erro-geral class="mb-3 rounded-xl border border-erro/40 bg-erro/10 px-3 py-2 text-sm text-erro" hidden></p>
        <div class="flex items-baseline justify-between">
          <span class="text-texto-2">Total</span>
          <span class="numeros font-display text-xl">${moeda(total())}</span>
        </div>
        <button type="submit" class="botao botao-whats mt-4 h-12 w-full" data-enviar>${iconeWhatsapp(20)} <span>Enviar pedido pelo WhatsApp</span></button>
      </footer>
    </form>`;
  }

  function telaEnviado() {
    return html`<div class="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <div class="relative grid h-24 w-24 place-items-center rounded-full bg-sucesso/15 text-sucesso shadow-[0_0_60px_-10px_#2fd27a]">${icone("check", 44, "", 'stroke-width="2.2"')}</div>
      <p class="mt-6 font-display text-sm tracking-widest text-azul-claro">PEDIDO #${pedido.numero}</p>
      <h3 class="mt-2 text-2xl font-semibold">Pedido registrado!</h3>
      <p class="mt-2 text-sm leading-6 text-texto-2">Abrimos o WhatsApp com tudo preenchido. É só tocar em enviar que a gente responde com o frete e a forma de pagamento.</p>
      <a href="${pedido.link}" target="_blank" rel="noopener noreferrer" class="botao botao-whats mt-6 h-12 w-full">${iconeWhatsapp(20)} Abrir WhatsApp de novo</a>
      <button type="button" class="botao botao-fantasma mt-2 w-full" data-acao="fechar">Continuar comprando</button>
    </div>`;
  }

  function redesenhar() {
    desenhar(caixa, html`${cabecalho()}${etapa === "itens" ? telaItens() : etapa === "dados" ? telaDados() : telaEnviado()}`);
    if (etapa === "dados") ligarFormulario();
  }

  function ligarFormulario() {
    const form = $("[data-form]", caixa);
    const v = (n) => form.elements[n].value;
    const mostrarErro = (n, msg) => {
      const p = $(`#${n}-erro`, form);
      if (!p) return;
      p.textContent = msg ?? "";
      p.hidden = !msg;
      form.elements[n].setAttribute("aria-invalid", String(Boolean(msg)));
    };

    form.elements.telefone.addEventListener("input", (e) => (e.target.value = mascararTelefone(e.target.value)));
    form.elements.uf.addEventListener("input", (e) => (e.target.value = e.target.value.toUpperCase().slice(0, 2)));
    form.elements.cep.addEventListener("input", async (e) => {
      const so = e.target.value.replace(/\D/g, "").slice(0, 8);
      e.target.value = so.length > 5 ? `${so.slice(0, 5)}-${so.slice(5)}` : so;
      mostrarErro("cep", "");
      if (so.length !== 8) return;
      const rotulo = $('[data-rotulo="cep"]', form);
      rotulo.textContent = "CEP (buscando…)";
      try {
        const j = await (await fetch(`https://viacep.com.br/ws/${so}/json/`)).json();
        if (j.erro) mostrarErro("cep", "CEP não encontrado.");
        else
          for (const [campo, valor] of [["rua", j.logradouro], ["bairro", j.bairro], ["cidade", j.localidade], ["uf", j.uf]])
            if (valor) form.elements[campo].value = valor;
        if (!j.erro && !v("numero")) form.elements.numero.focus();
      } catch {
        /* sem internet: preenche à mão */
      } finally {
        rotulo.textContent = "CEP";
      }
    });

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const erros = {};
      if (v("nome").trim().length < 2) erros.nome = "Informe seu nome.";
      const tel = validarCelular(v("telefone"));
      if (!tel.ok) erros.telefone = tel.erro;
      if (!v("rua").trim()) erros.rua = "Informe a rua.";
      if (!v("numero").trim()) erros.numero = "Número.";
      if (!v("cidade").trim()) erros.cidade = "Informe a cidade.";
      for (const n of ["nome", "telefone", "rua", "numero", "cidade"]) mostrarErro(n, erros[n]);
      const geral = $("[data-erro-geral]", form);
      geral.hidden = true;
      if (Object.keys(erros).length) {
        form.elements[Object.keys(erros)[0]].focus();
        return;
      }

      const botao = $("[data-enviar]", form);
      botao.disabled = true;
      botao.lastElementChild.textContent = "Registrando pedido…";
      const endereco = { cep: v("cep"), rua: v("rua"), numero: v("numero"), complemento: v("complemento"), bairro: v("bairro"), cidade: v("cidade"), uf: v("uf") };
      // abre a aba antes de esperar o servidor, para o navegador não bloquear
      const aba = window.open("", "_blank");
      try {
        const r = await api("/api/loja", { acao: "pedido", itens: linhas().map(({ produtoId, cor, quantidade, personalizacao }) => ({ produtoId, cor, quantidade, personalizacao })), link: contexto.link, nome: v("nome"), telefone: v("telefone"), endereco, observacoes: v("obs") });
        if (!r.ok) throw new Error(r.erro);
        conta.definir({ telefone: tel.telefone, nome: v("nome").trim(), endereco });
        pedido = { numero: r.numero, link: r.link };
        etapa = "enviado";
        carrinho.definir([]);
        if (aba) aba.location.href = r.link;
        else window.location.href = r.link;
      } catch (e) {
        aba?.close();
        geral.textContent = e.message || "Não foi possível registrar o pedido.";
        geral.hidden = false;
        botao.disabled = false;
        botao.lastElementChild.textContent = "Enviar pedido pelo WhatsApp";
      }
    });
  }

  caixa.addEventListener("click", (e) => {
    const m = e.target.closest("[data-mudar]");
    if (m) mudarQuantidade(Number(m.dataset.mudar), Number(m.dataset.nova));
    if (e.target.closest("[data-finalizar]")) {
      etapa = "dados";
      redesenhar();
      $("#nome", caixa)?.focus();
    }
    if (e.target.closest("[data-voltar]")) {
      etapa = "itens";
      redesenhar();
    }
  });

  pararDeOuvir = carrinho.ouvir(() => {
    if (etapa !== "dados") redesenhar();
  });
  redesenhar();
  return { fechar };
}
