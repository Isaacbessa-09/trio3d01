// Usuários (só o dono): cadastra sócios por nome e e-mail e gera o link de primeiro acesso.
// "Esqueci a senha" de um sócio aparece aqui; o dono gera um link de senha nova e manda para a pessoa.
// Não há envio de e-mail: o link é copiado e mandado pelo WhatsApp.

import { $, desenhar, html } from "../../ui/dom.js";
import { icone, iconeWhatsapp } from "../../ui/icones.js";
import { abrirModal, botaoFechar } from "../../ui/modal.js";
import { dataHora, tempoRelativo } from "../../comum/formato.js";
import { avisar, comBotao, estado, executar, tituloPagina } from "../comum.js";

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar("Link copiado.");
  } catch {
    prompt("Copie o link:", texto);
  }
}

/** Janela com o link de acesso para copiar ou mandar pelo WhatsApp. */
function mostrarLink(u, link, tipo) {
  const { caixa } = abrirModal({ rotulo: "Link de acesso", largura: "max-w-lg" });
  const texto = tipo === "convite"
    ? `Oi, ${u.nome.split(" ")[0]}! Esse é o seu acesso ao painel da Trio3D. Abra o link e crie sua senha (vale por 7 dias): ${link}`
    : `Oi, ${u.nome.split(" ")[0]}! Link para criar uma senha nova no painel da Trio3D (vale por 7 dias): ${link}`;
  desenhar(
    caixa,
    html`<header class="flex items-center justify-between border-b border-borda px-5 py-4">
        <div><h2 class="text-lg font-semibold">${tipo === "convite" ? "Link de primeiro acesso" : "Link de senha nova"}</h2><p class="text-xs text-texto-3">${u.nome} · ${u.email}</p></div>
        ${botaoFechar()}
      </header>
      <div class="space-y-4 px-5 py-5">
        <p class="text-sm text-texto-2">Mande esse link só para ${u.nome.split(" ")[0]}. Ele serve uma vez e vale por 7 dias. Quem abrir cria a senha da conta.</p>
        <div class="flex gap-2">
          <input class="campo numeros text-xs" readonly value="${link}" aria-label="Link de acesso" data-link />
          <button type="button" class="botao botao-secundario shrink-0" data-copiar>${icone("copiar", 16)} Copiar</button>
        </div>
        <a class="botao botao-whats h-11 w-full" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(texto)}">${iconeWhatsapp(18)} Mandar pelo WhatsApp</a>
      </div>`,
  );
  $("[data-copiar]", caixa).addEventListener("click", () => copiar(link));
  $("[data-link]", caixa).addEventListener("focus", (e) => e.target.select());
}

function abrirFormulario(u = null) {
  const { caixa, fechar, focar } = abrirModal({ rotulo: u ? "Editar usuário" : "Novo usuário", largura: "max-w-md" });
  desenhar(
    caixa,
    html`<form class="flex flex-col" data-form novalidate>
      <header class="flex items-center justify-between border-b border-borda px-5 py-4">
        <h2 class="text-lg font-semibold">${u ? "Editar usuário" : "Novo sócio"}</h2>
        ${botaoFechar()}
      </header>
      <div class="space-y-4 px-5 py-5">
        <div><label for="u-nome" class="rotulo">Nome</label><input id="u-nome" name="nome" class="campo" value="${u?.nome ?? ""}" autocomplete="off" data-foco-inicial /></div>
        <div><label for="u-email" class="rotulo">E-mail (é o login)</label><input id="u-email" name="email" type="email" class="campo" value="${u?.email ?? ""}" autocomplete="off" /></div>
        ${u ? "" : html`<p class="text-xs text-texto-3">Depois de salvar, aparece um link para você mandar. No primeiro acesso a pessoa cria a própria senha.</p>`}
      </div>
      <footer class="flex justify-end gap-2 border-t border-borda px-5 py-4">
        <button type="button" class="botao botao-fantasma" data-acao="fechar">Cancelar</button>
        <button type="submit" class="botao botao-primario">${u ? "Salvar" : "Cadastrar e gerar link"}</button>
      </footer>
    </form>`,
  );
  focar();
  const form = $("[data-form]", caixa);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = form.elements.nome.value, email = form.elements.email.value;
    const r = await comBotao(form.querySelector("[type=submit]"), () => executar("salvarUsuario", { id: u?.id, nome, email }, { mensagem: u ? "Usuário salvo." : "" }), "Salvando…");
    if (!r) return;
    fechar();
    if (r.link) mostrarLink({ nome: nome.trim(), email: email.trim() }, r.link, "convite");
  });
}

export function montar(main) {
  desenhar(
    main,
    html`${tituloPagina(
        "Usuários",
        "Quem entra no painel. Só você (dono) vê esta página.",
        html`<button type="button" class="botao botao-primario" data-novo>${icone("mais", 18)} Novo sócio</button>`,
      )}
      <div data-pedidos></div>
      <div class="cartao overflow-x-auto" data-lista></div>`,
  );

  function desenhar_() {
    const usuarios = [...estado.banco.usuarios].sort((a, b) => (a.papel === "dono" ? -1 : b.papel === "dono" ? 1 : a.nome.localeCompare(b.nome, "pt-BR")));
    const pedidos = usuarios.filter((u) => u.pedidoSenha);
    desenhar(
      $("[data-pedidos]", main),
      pedidos.length
        ? html`<section class="mb-5 rounded-2xl border border-alerta/40 bg-alerta/10 p-4">
            <h2 class="flex items-center gap-2 font-semibold text-alerta">${icone("chave", 18)} Pedidos de senha nova</h2>
            <ul class="mt-3 space-y-2">
              ${pedidos.map(
                (u) => html`<li class="flex flex-wrap items-center gap-3 rounded-xl bg-fundo/50 px-3 py-2">
                  <span class="flex-1 text-sm"><span class="font-medium">${u.nome}</span> <span class="text-texto-3">· ${u.email} · ${tempoRelativo(u.pedidoSenha)}</span></span>
                  <button type="button" class="botao botao-primario h-9 text-sm" data-gerar="${u.id}">Gerar link de senha nova</button>
                  <button type="button" class="botao botao-fantasma h-9 text-sm" data-dispensar="${u.id}">Ignorar</button>
                </li>`,
              )}
            </ul>
          </section>`
        : "",
    );
    desenhar(
      $("[data-lista]", main),
      html`<table class="w-full min-w-[720px] text-sm">
        <thead class="text-left text-xs text-texto-3"><tr>
          <th class="px-5 py-3 font-medium">Nome</th><th class="px-3 py-3 font-medium">E-mail</th><th class="px-3 py-3 font-medium">Situação</th><th class="px-3 py-3 font-medium">Último acesso</th><th class="px-5 py-3"></th>
        </tr></thead>
        <tbody class="divide-y divide-borda border-t border-borda">
          ${usuarios.map((u) => {
            const situacao = !u.ativo
              ? html`<span class="selo border-borda-forte bg-superficie-3 text-texto-3">Desativado</span>`
              : !u.temSenha
                ? html`<span class="selo border-alerta/40 bg-alerta/15 text-alerta">Esperando primeiro acesso</span>`
                : html`<span class="selo border-sucesso/40 bg-sucesso/12 text-sucesso">Ativo</span>`;
            return html`<tr>
              <td class="px-5 py-3 font-medium">${u.nome} ${u.papel === "dono" ? html`<span class="selo ml-1 border-azul/40 bg-azul/10 text-[10px] text-azul-claro">Dono</span>` : ""}</td>
              <td class="px-3 py-3 text-texto-2">${u.email}</td>
              <td class="px-3 py-3">${situacao}</td>
              <td class="numeros px-3 py-3 text-texto-2">${u.ultimoAcesso ? dataHora(u.ultimoAcesso) : "—"}</td>
              <td class="px-5 py-3">
                ${u.papel === "dono"
                  ? html`<span class="block text-right text-xs text-texto-3">Troque sua senha no menu</span>`
                  : html`<div class="flex justify-end gap-1">
                      <button type="button" class="botao botao-fantasma h-9 text-xs" data-gerar="${u.id}" title="Gera um link novo para criar a senha">${icone("link", 15)} ${u.temSenha ? "Senha nova" : "Link de acesso"}</button>
                      <button type="button" class="botao-icone h-9 w-9" data-editar="${u.id}" aria-label="Editar ${u.nome}">${icone("editar", 16)}</button>
                      <button type="button" class="botao-icone h-9 w-9" data-alternar="${u.id}" aria-label="${u.ativo ? "Desativar" : "Ativar"} ${u.nome}" title="${u.ativo ? "Desativar (não entra mais)" : "Ativar"}">${icone(u.ativo ? "sair" : "check", 16)}</button>
                      <button type="button" class="botao-icone h-9 w-9 hover:text-erro" data-excluir="${u.id}" aria-label="Excluir ${u.nome}">${icone("lixeira", 16)}</button>
                    </div>`}
              </td>
            </tr>`;
          })}
        </tbody>
      </table>`,
    );
  }

  main.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const achar = (id) => estado.banco.usuarios.find((u) => u.id === id);
    if (b.matches("[data-novo]")) abrirFormulario();
    else if (b.dataset.editar) abrirFormulario(achar(b.dataset.editar));
    else if (b.dataset.gerar) {
      const u = achar(b.dataset.gerar);
      const r = await comBotao(b, () => executar("gerarAcesso", { id: u.id }));
      if (r) mostrarLink(u, r.link, u.temSenha ? "senha" : "convite");
    } else if (b.dataset.dispensar) comBotao(b, () => executar("dispensarPedidoSenha", { id: b.dataset.dispensar }));
    else if (b.dataset.alternar) {
      const u = achar(b.dataset.alternar);
      if (!u.ativo || confirm(`Desativar ${u.nome}? Ele não vai conseguir entrar até você ativar de novo.`))
        comBotao(b, () => executar("alternarUsuario", { id: u.id }, { mensagem: u.ativo ? "Usuário desativado." : "Usuário ativado." }));
    } else if (b.dataset.excluir) {
      const u = achar(b.dataset.excluir);
      if (confirm(`Excluir ${u.nome}? Os pedidos e precificações que ele fez continuam com o nome dele.`))
        comBotao(b, () => executar("excluirUsuario", { id: u.id }, { mensagem: "Usuário excluído." }));
    }
  });

  desenhar_();
  return { atualizar: desenhar_ };
}
