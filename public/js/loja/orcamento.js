// Peça personalizada: o cliente manda imagens de referência + descrição e o pedido de orçamento
// vai para o WhatsApp de personalizados.

import { $, api, desenhar, html } from "../ui/dom.js";
import { icone, iconeWhatsapp } from "../ui/icones.js";
import { comprimirImagem } from "../ui/envio.js";
import { mascararTelefone, validarCelular } from "../comum/telefone.js";
import { conta } from "./estado.js";

const MAX_FOTOS = 5;

export function ligarOrcamento() {
  const caixa = $("#caixa-orcamento");
  const formOriginal = $("#form-orcamento").outerHTML;
  let fotos = [];

  function preencherConta() {
    const c = conta.obter();
    const nome = $("#orc-nome"), tel = $("#orc-tel");
    if (c && !nome.value) nome.value = c.nome ?? "";
    if (c && !tel.value) tel.value = mascararTelefone(c.telefone);
  }

  function erro(campo, msg) {
    const p = caixa.querySelector(`[data-erro="${campo}"]`);
    if (!p) return;
    p.textContent = msg ?? "";
    p.hidden = !msg;
  }

  function desenharFotos() {
    desenhar(
      $("#lista-fotos"),
      html`${fotos.map(
        (f, i) => html`<div class="group relative h-20 w-20 overflow-hidden rounded-xl border border-borda-forte">
          <img src="${f.url}" alt="Referência ${i + 1}" class="h-full w-full object-cover" />
          <button type="button" data-remover="${i}" class="absolute right-1 top-1 grid h-7 w-7 cursor-pointer place-items-center rounded-lg bg-fundo/85 text-texto" aria-label="Remover referência ${i + 1}">${icone("fechar", 14)}</button>
        </div>`,
      )}
      ${fotos.length < MAX_FOTOS
        ? html`<button type="button" data-escolher class="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-texto-2 transition hover:text-azul-claro ${fotos.length ? "h-20 w-20 border border-borda-forte" : "h-32 w-full"}">
            ${icone("upload", fotos.length ? 20 : 28)}
            <span class="text-xs">${fotos.length ? "Mais" : "Toque para escolher ou arraste as imagens aqui"}</span>
          </button>`
        : ""}`,
    );
  }

  function adicionar(lista) {
    if (!lista) return;
    const arquivos = [...lista].filter((f) => f.type.startsWith("image/"));
    if (arquivos.some((f) => f.size > 12 * 1024 * 1024)) return erro("imagens", "Cada imagem pode ter até 12 MB.");
    fotos = [...fotos, ...arquivos.slice(0, MAX_FOTOS - fotos.length).map((arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }))];
    erro("imagens", "");
    desenharFotos();
  }

  function ligar() {
    const form = $("#form-orcamento");
    const zona = $("#zona-fotos");
    const entrada = $("#entrada-fotos");
    preencherConta();
    desenharFotos();

    $("#orc-tel").addEventListener("input", (e) => (e.target.value = mascararTelefone(e.target.value)));
    entrada.addEventListener("change", () => {
      adicionar(entrada.files);
      entrada.value = "";
    });
    zona.addEventListener("click", (e) => {
      if (e.target.closest("[data-escolher]")) entrada.click();
      const r = e.target.closest("[data-remover]");
      if (r) {
        const i = Number(r.dataset.remover);
        URL.revokeObjectURL(fotos[i].url);
        fotos = fotos.filter((_, k) => k !== i);
        desenharFotos();
      }
    });
    const marcar = (sim) => {
      zona.classList.toggle("border-azul", sim);
      zona.classList.toggle("bg-azul/10", sim);
    };
    zona.addEventListener("dragover", (e) => {
      e.preventDefault();
      marcar(true);
    });
    zona.addEventListener("dragleave", () => marcar(false));
    zona.addEventListener("drop", (e) => {
      e.preventDefault();
      marcar(false);
      adicionar(e.dataTransfer.files);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      fd.delete("imagens");
      const erros = {};
      if (String(fd.get("descricao")).trim().length < 10) erros.descricao = "Descreva um pouco mais (mínimo 10 letras).";
      if (String(fd.get("nome")).trim().length < 2) erros.nome = "Informe seu nome.";
      const v = validarCelular(String(fd.get("telefone")));
      if (!v.ok) erros.telefone = v.erro;
      for (const c of ["descricao", "nome", "telefone", "geral"]) erro(c, erros[c]);
      if (Object.keys(erros).length) return;

      const botao = form.querySelector("[type=submit]");
      const texto = botao.querySelector("[data-texto-botao]");
      botao.disabled = true;
      texto.textContent = "Enviando…";
      const aba = window.open("", "_blank");
      try {
        // fotos reduzidas no próprio celular: envio rápido e dentro do limite do servidor
        for (const f of fotos) fd.append("imagens", await comprimirImagem(f.arquivo, 1400, 0.8));
        const r = await api("/api/loja", fd);
        if (!r.ok) throw new Error(r.erro);
        if (aba) aba.location.href = r.link;
        else window.location.href = r.link;
        mostrarEnviado(r);
      } catch (err) {
        aba?.close();
        erro("geral", err.message || "Não foi possível enviar o orçamento.");
        botao.disabled = false;
        texto.textContent = "Pedir orçamento pelo WhatsApp";
      }
    });
  }

  function mostrarEnviado(r) {
    fotos.forEach((f) => URL.revokeObjectURL(f.url));
    fotos = [];
    desenhar(
      caixa,
      html`<div class="flex min-h-[420px] flex-col items-center justify-center text-center">
        <div class="grid h-20 w-20 place-items-center rounded-full bg-sucesso/15 text-sucesso shadow-[0_0_60px_-10px_#2fd27a]">${icone("check", 38, "", 'stroke-width="2.2"')}</div>
        <p class="mt-5 font-display text-xs tracking-widest text-azul-claro">ORÇAMENTO #${r.numero}</p>
        <h3 class="mt-2 text-2xl font-semibold">Pedido de orçamento enviado!</h3>
        <p class="mt-2 max-w-sm text-sm leading-6 text-texto-2">Abrimos o WhatsApp de peças personalizadas com a sua mensagem. Se quiser, anexe as fotos por lá também.</p>
        <a href="${r.link}" target="_blank" rel="noopener noreferrer" class="botao botao-whats mt-6">${iconeWhatsapp()} Abrir WhatsApp de novo</a>
        <button type="button" class="botao botao-fantasma mt-2" data-outro>Fazer outro orçamento</button>
      </div>`,
    );
    $("[data-outro]", caixa).addEventListener("click", () => {
      caixa.innerHTML = formOriginal;
      ligar();
    });
  }

  conta.ouvir(preencherConta);
  ligar();
}
