// Detalhes do produto: palco 3D ou fotos, cores, quantidade e realidade aumentada (ou QR code no computador).

import { $, html, desenhar } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { abrirModal, botaoFechar } from "../ui/modal.js";
import { criarVisualizador } from "../ui/visualizador.js";
import { moeda, numero } from "../comum/formato.js";
import { imagemProduto } from "./cartao.js";

export function abrirProduto(p, categoria, { aoAdicionar, aoFechar }) {
  const tem3d = Boolean(p.modelo3d);
  let aba = tem3d ? "3d" : 0;
  let cor = p.cores[0] ?? "";
  let qtd = 1;
  let visualizador = null;
  const d = p.dimensoes;
  const url = `${location.origin}/?produto=${encodeURIComponent(p.slug)}`;

  const { caixa, fechar } = abrirModal({
    rotulo: p.nome,
    largura: "max-w-5xl",
    aoFechar: () => {
      visualizador?.destruir();
      aoFechar?.();
    },
  });

  desenhar(
    caixa,
    html`
      <div class="absolute right-3 top-3 z-10">${botaoFechar("bg-fundo/60 backdrop-blur")}</div>
      <div class="rolagem-fina grid overflow-y-auto md:grid-cols-[1.1fr_1fr]">
        <div class="relative flex min-h-[320px] flex-col bg-[radial-gradient(ellipse_at_50%_60%,rgba(31,139,255,.22),transparent_60%),linear-gradient(180deg,#0b1222,#060912)] md:min-h-[560px]">
          <div class="grade-fundo absolute inset-0 opacity-50"></div>
          <div class="relative flex-1" data-palco></div>
          <div class="sem-barra relative flex gap-2 overflow-x-auto px-4 pb-4" data-miniaturas></div>
        </div>

        <div class="flex flex-col gap-5 p-6 md:p-8">
          <div>
            <p class="sobretitulo">${categoria}</p>
            <h2 class="mt-3 text-2xl font-semibold leading-tight md:text-3xl">${p.nome}</h2>
            <div class="mt-3 flex items-baseline gap-3">
              <p class="numeros font-display text-2xl text-white">${moeda(p.preco)}</p>
              ${p.precoDe > p.preco ? html`<p class="numeros text-sm text-texto-3"><span class="sr-only">Antes: </span><s>${moeda(p.precoDe)}</s></p>` : ""}
            </div>
            ${p.personalizavel ? html`<p class="mt-3 inline-flex items-center gap-1.5 rounded-full border border-roxo/40 bg-roxo/10 px-3 py-1 text-xs font-medium text-[#c3baff]">${icone("editar", 13)} Peça personalizável</p>` : ""}
            <p class="mt-4 text-[15px] leading-7 text-texto-2">${p.descricao}</p>
          </div>
          <dl class="grid grid-cols-3 gap-2 text-center">
            ${[
              { icone: "regua", rotulo: "Medidas", valor: `${numero(d.largura)}×${numero(d.altura)}×${numero(d.profundidade)} cm` },
              { icone: "camadas", rotulo: "Material", valor: p.material || "Sob consulta" },
              { icone: "relogio", rotulo: "Produção", valor: p.prazoDias ? `${p.prazoDias} dias úteis` : "Pronta entrega" },
            ].map(
              (x) => html`<div class="rounded-2xl border border-borda bg-superficie px-2 py-3">
                ${icone(x.icone, 18, "mx-auto text-azul-claro")}
                <dt class="mt-1.5 text-[11px] uppercase tracking-wider text-texto-3">${x.rotulo}</dt>
                <dd class="numeros mt-0.5 text-[13px] font-medium text-texto">${x.valor}</dd>
              </div>`,
            )}
          </dl>
          ${p.cores.length
            ? html`<fieldset>
                <legend class="rotulo">Cor</legend>
                <div class="flex flex-wrap gap-2" data-cores>
                  ${p.cores.map((c) => html`<button type="button" data-cor="${c}" class="min-h-[40px] cursor-pointer rounded-full border px-4 text-sm transition">${c}</button>`)}
                </div>
              </fieldset>`
            : ""}
          ${p.personalizavel
            ? html`<div>
                <label for="personalizacao" class="rotulo">O que você quer personalizar?</label>
                <textarea id="personalizacao" data-personalizacao maxlength="400" rows="3" class="campo" placeholder="Ex.: em vez de pai, mãe e filho, quero pai, mãe e duas menininhas. Nomes: Ana e Bia."></textarea>
                <p class="mt-1 text-xs text-texto-3">Conte nomes, quantidade de pessoas, frases… A gente confirma tudo pelo WhatsApp antes de imprimir.</p>
              </div>`
            : ""}
          <div class="flex items-center gap-3">
            <div class="flex h-12 items-center rounded-xl border border-borda-forte bg-fundo">
              <button type="button" class="botao-icone h-12" data-qtd="-1" aria-label="Diminuir quantidade">${icone("menos", 18)}</button>
              <span class="numeros w-8 text-center font-semibold" aria-live="polite" data-qtd-valor>1</span>
              <button type="button" class="botao-icone h-12" data-qtd="1" aria-label="Aumentar quantidade">${icone("mais", 18)}</button>
            </div>
            <button type="button" data-foco-inicial data-adicionar class="botao botao-primario h-12 flex-1"></button>
          </div>
          ${tem3d
            ? html`<div class="rounded-2xl border border-azul/30 bg-[linear-gradient(135deg,rgba(31,139,255,.14),rgba(31,139,255,.02))] p-4">
                <div class="flex items-start gap-3">
                  <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-azul/20 text-azul-claro">${icone("ar", 22)}</span>
                  <div class="flex-1">
                    <p class="font-semibold">Veja no seu espaço</p>
                    <p class="mt-0.5 text-[13px] leading-5 text-texto-2">Abra em realidade aumentada e coloque a peça na sua mesa ou estante, no tamanho real.</p>
                  </div>
                </div>
                <div data-ar class="mt-3"></div>
              </div>`
            : ""}
        </div>
      </div>`,
  );

  const palco = $("[data-palco]", caixa);
  const miniaturas = $("[data-miniaturas]", caixa);
  const botaoAdicionar = $("[data-adicionar]", caixa);

  function desenharBotao() {
    desenhar(botaoAdicionar, html`${icone("carrinho", 18)} ${`Adicionar · ${moeda(p.preco * qtd)}`}`);
  }

  function desenharCores() {
    for (const b of caixa.querySelectorAll("[data-cor]")) {
      const ativo = b.dataset.cor === cor;
      b.setAttribute("aria-pressed", String(ativo));
      b.className = `min-h-[40px] cursor-pointer rounded-full border px-4 text-sm transition ${ativo ? "border-azul bg-azul/15 text-white shadow-[0_0_16px_-4px_#1f8bff]" : "border-borda-forte text-texto-2 hover:border-azul/60 hover:text-texto"}`;
    }
  }

  function desenharAR(disponivel) {
    const alvo = $("[data-ar]", caixa);
    if (!alvo) return;
    if (disponivel) {
      desenhar(alvo, html`<button type="button" class="botao botao-secundario w-full" data-abrir-ar>${icone("ar", 18)} Abrir em realidade aumentada</button>`);
      $("[data-abrir-ar]", alvo).addEventListener("click", () => {
        if (aba !== "3d") trocarAba("3d");
        setTimeout(() => visualizador?.ativarAR(), 50);
      });
    } else {
      desenhar(
        alvo,
        html`<div class="flex items-center gap-4">
          <div class="h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-white p-1.5 [&_svg]:block [&_svg]:h-full [&_svg]:w-full" role="img" aria-label="QR code para abrir no celular" data-qr></div>
          <p class="text-[13px] leading-5 text-texto-2">Aponte a câmera do celular para o código. O produto abre lá com o botão de realidade aumentada.</p>
        </div>`,
      );
      import("/vendor/qrcode.js").then(({ toString }) =>
        toString(url, { type: "svg", margin: 1, color: { dark: "#05070d", light: "#ffffff" } }).then((svg) => {
          const qr = $("[data-qr]", alvo);
          if (qr) qr.innerHTML = svg;
        }),
      );
    }
  }

  function trocarAba(nova) {
    aba = nova;
    visualizador?.destruir();
    visualizador = null;
    palco.innerHTML = "";
    if (aba === "3d" && tem3d) {
      const area = document.createElement("div");
      area.className = "absolute inset-0";
      palco.appendChild(area);
      visualizador = criarVisualizador(area, { src: p.modelo3d, alt: `Modelo 3D de ${p.nome}`, dimensoes: p.dimensoes, aoMudarAR: desenharAR });
      palco.insertAdjacentHTML(
        "beforeend",
        String(html`<p class="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-fundo/60 px-3 py-1 text-[11px] text-texto-2 backdrop-blur">${icone("rotacao", 12, "mr-1 inline")} Arraste para girar · pinça para zoom</p>`),
      );
    } else {
      palco.innerHTML = String(html`<div class="absolute inset-[10%]">${imagemProduto(p, "h-full w-full drop-shadow-[0_30px_40px_rgba(0,0,0,.6)]", true, p.imagens[aba])}</div>`);
    }
    desenhar(
      miniaturas,
      html`${tem3d
        ? html`<button type="button" data-aba="3d" aria-pressed="${String(aba === "3d")}" class="grid h-16 w-16 shrink-0 cursor-pointer place-items-center rounded-xl border text-[11px] font-semibold transition ${aba === "3d" ? "border-azul bg-azul/15 text-azul-claro shadow-[0_0_18px_-4px_#1f8bff]" : "border-borda-forte bg-superficie text-texto-2 hover:border-azul/60"}">${icone("cubo", 20)}3D</button>`
        : ""}
      ${p.imagens.map(
        (src, i) => html`<button type="button" data-aba="${i}" aria-label="Foto ${i + 1}" aria-pressed="${String(aba === i)}" class="h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-xl border bg-superficie p-1 transition ${aba === i ? "border-azul shadow-[0_0_18px_-4px_#1f8bff]" : "border-borda-forte hover:border-azul/60"}"><img src="${src}" alt="" class="h-full w-full object-contain" /></button>`,
      )}`,
    );
  }

  miniaturas.addEventListener("click", (e) => {
    const b = e.target.closest("[data-aba]");
    if (b) trocarAba(b.dataset.aba === "3d" ? "3d" : Number(b.dataset.aba));
  });
  caixa.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cor]");
    if (c) {
      cor = c.dataset.cor;
      desenharCores();
    }
    const q = e.target.closest("[data-qtd]");
    if (q) {
      qtd = Math.min(999, Math.max(1, qtd + Number(q.dataset.qtd)));
      $("[data-qtd-valor]", caixa).textContent = qtd;
      desenharBotao();
    }
  });
  botaoAdicionar.addEventListener("click", () => {
    const campoPers = $("[data-personalizacao]", caixa);
    const personalizacao = campoPers?.value.trim() ?? "";
    // guarda de onde a peça vai sair antes de fechar a janela
    const r = palco.getBoundingClientRect();
    const origem = { left: r.left + r.width * 0.3, top: r.top + r.height * 0.3, width: r.width * 0.4, height: r.height * 0.4 };
    fechar();
    // espera a janela sumir e só então a peça voa até o carrinho
    setTimeout(() => aoAdicionar(p, cor, qtd, personalizacao, origem), 220);
  });

  trocarAba(aba);
  desenharCores();
  desenharBotao();
  if (tem3d) desenharAR(false);
  return { fechar };
}
