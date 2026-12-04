// "Trocar minha senha": qualquer pessoa logada troca a própria senha (as outras sessões dela caem).

import { $, html, desenhar } from "../ui/dom.js";
import { abrirModal, botaoFechar } from "../ui/modal.js";
import { avisar, comBotao, estado, executar } from "./comum.js";

export function abrirTrocarSenha() {
  const { caixa, fechar, focar } = abrirModal({ rotulo: "Trocar minha senha", largura: "max-w-md" });
  desenhar(
    caixa,
    html`<form class="flex min-h-0 flex-col" data-form novalidate>
      <header class="flex items-center justify-between border-b border-borda px-5 py-4">
        <div><h2 class="text-lg font-semibold">Trocar minha senha</h2><p class="text-xs text-texto-3">${estado.eu?.email ?? ""}</p></div>
        ${botaoFechar()}
      </header>
      <div class="space-y-4 overflow-y-auto px-5 py-5">
        <input type="email" class="sr-only" autocomplete="username" value="${estado.eu?.email ?? ""}" tabindex="-1" aria-hidden="true" />
        <div><label for="s-atual" class="rotulo">Senha atual</label><input id="s-atual" name="atual" type="password" class="campo" autocomplete="current-password" data-foco-inicial /></div>
        <div>
          <label for="s-nova" class="rotulo">Senha nova</label><input id="s-nova" name="nova" type="password" class="campo" autocomplete="new-password" />
          <p class="mt-1 text-xs text-texto-3">Pelo menos 8 caracteres, com letras e números.</p>
        </div>
        <div><label for="s-nova2" class="rotulo">Repita a senha nova</label><input id="s-nova2" name="nova2" type="password" class="campo" autocomplete="new-password" /></div>
        <p role="alert" data-erro class="rounded-xl border border-erro/40 bg-erro/10 px-3 py-2 text-sm text-erro" hidden></p>
      </div>
      <footer class="flex justify-end gap-2 border-t border-borda px-5 py-4">
        <button type="button" class="botao botao-fantasma" data-acao="fechar">Cancelar</button>
        <button type="submit" class="botao botao-primario">Salvar senha</button>
      </footer>
    </form>`,
  );
  focar();
  const form = $("[data-form]", caixa);
  const erro = $("[data-erro]", caixa);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const v = (n) => form.elements[n].value;
    if (v("nova") !== v("nova2")) {
      erro.textContent = "As duas senhas novas não são iguais.";
      erro.hidden = false;
      return;
    }
    const r = await comBotao(form.querySelector("[type=submit]"), () => executar("trocarSenha", { atual: v("atual"), nova: v("nova") }, { recarregar: false }), "Salvando…");
    if (r) {
      fechar();
      avisar("Senha trocada. Nos outros aparelhos vai pedir para entrar de novo.");
    }
  });
}
