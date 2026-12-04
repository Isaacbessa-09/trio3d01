// Conta do cliente: entra só com o celular (sem senha e sem código).
// Puxa nome, último endereço e pedidos anteriores.

import { $, api, desenhar, html } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { abrirModal, botaoFechar } from "../ui/modal.js";
import { NOMES_STATUS_PEDIDO, dataCurta, enderecoEmLinha, moeda } from "../comum/formato.js";
import { mascararTelefone, validarCelular } from "../comum/telefone.js";
import { conta } from "./estado.js";

export function abrirConta() {
  let perfil = null;
  let novo = false;
  const { caixa, fechar } = abrirModal({ rotulo: "Minha conta", largura: "max-w-md" });

  function telaEntrar() {
    const atual = conta.obter();
    return html`<form novalidate data-form-entrar>
      <h2 class="text-center text-xl font-semibold">Entrar com seu celular</h2>
      <p class="mt-2 text-center text-sm leading-6 text-texto-2">Sem senha e sem código. A gente usa o número para lembrar do seu endereço e dos seus pedidos.</p>
      <label for="tel-conta" class="rotulo mt-6">WhatsApp com DDD</label>
      <input id="tel-conta" data-foco-inicial class="campo text-lg tracking-wide" inputmode="tel" autocomplete="tel-national" placeholder="(47) 99999-9999" value="${atual ? mascararTelefone(atual.telefone) : ""}" aria-describedby="tel-conta-erro" />
      <p id="tel-conta-erro" role="alert" class="mt-2 text-sm text-erro" hidden></p>
      <button type="submit" class="botao botao-primario mt-5 h-12 w-full">Entrar</button>
    </form>`;
  }

  function telaLogado() {
    const atual = conta.obter();
    const logado = perfil ?? atual;
    return html`<div>
      <h2 class="text-center text-xl font-semibold">${logado.nome ? `Olá, ${logado.nome.split(" ")[0]}!` : "Bem-vindo à Trio3D!"}</h2>
      <p class="numeros mt-1 text-center text-sm text-texto-2">${mascararTelefone(logado.telefone)}</p>
      ${novo ? html`<p class="mt-5 rounded-xl border border-azul/30 bg-azul/10 px-4 py-3 text-sm leading-6 text-azul-claro">Primeira vez por aqui. Seu cadastro é criado no primeiro pedido, com o endereço que você informar.</p>` : ""}
      ${logado.endereco
        ? html`<div class="mt-5 rounded-2xl border border-borda bg-superficie p-4">
            <p class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-texto-3">${icone("localizacao", 14)} Endereço salvo</p>
            <p class="mt-2 text-sm leading-6">${enderecoEmLinha(logado.endereco)}</p>
          </div>`
        : ""}
      ${!perfil ? html`<button type="button" class="botao botao-secundario mt-5 w-full" data-ver-pedidos>Ver meus pedidos</button>` : ""}
      ${perfil && perfil.pedidos.length
        ? html`<div class="mt-5">
            <p class="text-xs font-semibold uppercase tracking-wider text-texto-3">Seus pedidos</p>
            <ul class="mt-2 divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-superficie">
              ${perfil.pedidos.map(
                (p) => html`<li class="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <p class="font-medium">Pedido #${p.numero}</p>
                    <p class="text-xs text-texto-3">${dataCurta(p.criadoEm)} · ${p.itens} ${p.itens === 1 ? "item" : "itens"}</p>
                  </div>
                  <div class="text-right">
                    <p class="numeros font-semibold">${moeda(p.total)}</p>
                    <p class="text-xs text-azul-claro">${NOMES_STATUS_PEDIDO[p.status]}</p>
                  </div>
                </li>`,
              )}
            </ul>
          </div>`
        : ""}
      <div class="mt-6 flex gap-2">
        <button type="button" class="botao botao-primario flex-1" data-acao="fechar" data-foco-inicial>Continuar comprando</button>
        <button type="button" class="botao botao-fantasma" data-sair>${icone("sair", 18)} Sair</button>
      </div>
    </div>`;
  }

  function redesenhar() {
    const logado = perfil ?? conta.obter();
    desenhar(
      caixa,
      html`<div class="rolagem-fina relative overflow-y-auto p-6 md:p-8">
        <div class="absolute right-3 top-3">${botaoFechar()}</div>
        <div class="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-azul/40 bg-azul/10 text-azul-claro shadow-[0_0_30px_-8px_#1f8bff]">${icone("usuario", 26)}</div>
        ${logado ? telaLogado() : telaEntrar()}
      </div>`,
    );
    const tel = $("#tel-conta", caixa);
    tel?.addEventListener("input", () => {
      tel.value = mascararTelefone(tel.value);
      $("#tel-conta-erro", caixa).hidden = true;
    });
  }

  async function entrar(numero, botao) {
    const erroEl = $("#tel-conta-erro", caixa);
    const v = validarCelular(numero);
    if (!v.ok) {
      erroEl.textContent = v.erro;
      erroEl.hidden = false;
      return;
    }
    const textoAntes = botao.textContent;
    botao.disabled = true;
    botao.textContent = "Conferindo…";
    try {
      const r = await api("/api/loja", { acao: "entrar", telefone: v.telefone });
      if (!r.ok) throw new Error(r.erro);
      perfil = r.perfil;
      novo = r.novo;
      conta.definir({ telefone: r.perfil.telefone, nome: r.perfil.nome, endereco: r.perfil.endereco });
      redesenhar();
    } catch (e) {
      botao.disabled = false;
      botao.textContent = textoAntes;
      if (erroEl) {
        erroEl.textContent = e.message;
        erroEl.hidden = false;
      }
    }
  }

  caixa.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-form-entrar]")) return;
    e.preventDefault();
    entrar($("#tel-conta", caixa).value, e.target.querySelector("[type=submit]"));
  });
  caixa.addEventListener("click", (e) => {
    const ver = e.target.closest("[data-ver-pedidos]");
    if (ver) entrar(conta.obter().telefone, ver);
    if (e.target.closest("[data-sair]")) {
      conta.definir(null);
      perfil = null;
      novo = false;
      redesenhar();
      $("#tel-conta", caixa)?.focus();
    }
  });

  redesenhar();
  return { fechar };
}
