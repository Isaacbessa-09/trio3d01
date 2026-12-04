// Produtos: lista com filtro, destaque/visibilidade rápidos e editor completo
// (fotos, medidas reais para o AR, modelo 3D .glb, capa gerada do 3D e geração de 3D com IA a partir de fotos de ângulos).

import { $, desenhar, html } from "../../ui/dom.js";
import { icone } from "../../ui/icones.js";
import { abrirModal, botaoFechar } from "../../ui/modal.js";
import { criarVisualizador } from "../../ui/visualizador.js";
import { enviarArquivo } from "../../ui/envio.js";
import { moeda } from "../../comum/formato.js";
import { avisar, carregarDados, comBotao, estado, executar, tituloPagina } from "../comum.js";

const reais = (v) => (v ? v.toFixed(2).replace(".", ",") : "");

export function montar(main) {
  let filtro = "todas";
  let busca = "";
  let editor = null;

  const categorias = () => [...estado.banco.categorias].sort((a, b) => a.ordem - b.ordem);
  const produtos = () => [...estado.banco.produtos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

  desenhar(
    main,
    html`<div data-titulo></div>
      <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <select class="campo sm:w-60" aria-label="Filtrar por categoria" data-filtro></select>
        <div class="relative flex-1 sm:max-w-xs">
          ${icone("busca", 17, "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-3")}
          <input class="campo pl-10" placeholder="Buscar produto" aria-label="Buscar produto" data-busca />
        </div>
        <button type="button" class="botao botao-primario sm:ml-auto" data-novo>${icone("mais", 18)} Novo produto</button>
      </div>
      <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-lista></ul>`,
  );

  function desenharLista() {
    const todos = produtos();
    desenhar($("[data-titulo]", main), tituloPagina("Produtos", `${todos.length} produtos · ${todos.filter((p) => p.ativo).length} visíveis no catálogo`));
    desenhar(
      $("[data-filtro]", main),
      html`<option value="todas">Todas as categorias</option>${categorias().map((c) => html`<option value="${c.id}" ${c.id === filtro ? html`selected` : ""}>${c.nome}</option>`)}`,
    );
    const nomeCat = new Map(estado.banco.categorias.map((c) => [c.id, c.nome]));
    const termo = busca.trim().toLowerCase();
    const lista = todos.filter((p) => (filtro === "todas" || p.categoriaId === filtro) && (!termo || p.nome.toLowerCase().includes(termo)));
    desenhar(
      $("[data-lista]", main),
      html`${lista.map(
        (p) => html`<li class="cartao group flex flex-col overflow-hidden transition hover:border-azul/40 ${p.ativo ? "" : "opacity-60"}">
          <button type="button" data-editar="${p.id}" class="relative block aspect-[4/3] cursor-pointer bg-[radial-gradient(circle_at_50%_60%,rgba(31,139,255,.22),transparent_65%)]" aria-label="Editar ${p.nome}">
            ${p.imagens[0]
              ? html`<img src="${p.imagens[0]}" alt="" loading="lazy" class="absolute inset-[8%] h-[84%] w-[84%] object-contain transition-transform duration-500 group-hover:scale-105" />`
              : icone("imagem", 34, "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-texto-3")}
            <span class="absolute left-3 top-3 flex gap-1.5">
              ${p.modelo3d ? html`<span class="selo border-azul/40 bg-fundo/70 text-[10px] text-azul-claro">3D</span>` : ""}
              ${p.modeloStatus === "gerando" ? html`<span class="selo border-alerta/40 bg-fundo/70 text-[10px] text-alerta">Gerando 3D</span>` : ""}
              ${!p.ativo ? html`<span class="selo border-borda-forte bg-fundo/80 text-[10px] text-texto-2">Oculto</span>` : ""}
              ${p.personalizavel ? html`<span class="selo border-roxo/40 bg-fundo/80 text-[10px] text-[#c3baff]">Personalizável</span>` : ""}
            </span>
          </button>
          <div class="flex flex-1 flex-col p-4">
            <p class="text-xs text-texto-3">${nomeCat.get(p.categoriaId) ?? "Sem categoria"}</p>
            <p class="mt-0.5 font-semibold">${p.nome}</p>
            <div class="numeros mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-2">
              <span>Venda <strong class="text-texto">${moeda(p.preco)}</strong>${p.precoDe > p.preco ? html` <s class="text-texto-3">${moeda(p.precoDe)}</s>` : ""}</span><span>Custo ${moeda(p.custo)}</span>${p.precoLojista > 0 ? html`<span>Lojista ${moeda(p.precoLojista)}</span>` : ""}
            </div>
            <div class="mt-auto flex items-center gap-1 pt-3">
              <button type="button" data-alternar="destaque" data-id="${p.id}" class="botao-icone h-10 w-10 ${p.destaque ? "text-alerta" : ""}" aria-pressed="${String(p.destaque)}" aria-label="${p.destaque ? "Tirar dos destaques" : "Colocar em destaque"}" title="Destaque: aparece primeiro na fileira">${icone("estrela", 18, "", p.destaque ? 'fill="currentColor"' : "")}</button>
              <button type="button" data-alternar="ativo" data-id="${p.id}" class="botao-icone h-10 w-10" aria-label="${p.ativo ? "Esconder do catálogo" : "Mostrar no catálogo"}" title="${p.ativo ? "Visível no catálogo" : "Oculto"}">${icone(p.ativo ? "olho" : "olhoFechado", 18)}</button>
              <button type="button" data-editar="${p.id}" class="botao botao-secundario ml-auto h-10 min-h-0 text-sm">${icone("editar", 16)} Editar</button>
            </div>
          </div>
        </li>`,
      )}`,
    );
  }

  main.addEventListener("click", (e) => {
    const ed = e.target.closest("[data-editar]");
    if (ed) abrirEditor(ed.dataset.editar);
    if (e.target.closest("[data-novo]")) abrirEditor(null);
    const alt = e.target.closest("[data-alternar]");
    if (alt) comBotao(alt, () => executar("alternarProduto", { id: alt.dataset.id, campo: alt.dataset.alternar }));
  });
  $("[data-filtro]", main).addEventListener("change", (e) => {
    filtro = e.target.value;
    desenharLista();
  });
  $("[data-busca]", main).addEventListener("input", (e) => {
    busca = e.target.value;
    desenharLista();
  });

  // ---------------------------------------------------------------------------
  // Editor
  // ---------------------------------------------------------------------------
  function abrirEditor(id) {
    let p = id ? estado.banco.produtos.find((x) => x.id === id) : null;
    let imagens = [...(p?.imagens ?? [])];
    let angulos = [...(p?.fotosAngulos ?? [])];
    let novasImagens = []; // { arquivo, url }
    let novosAngulos = [];
    let modelo = null; // File
    let urlModeloLocal = "";
    let removerModelo = false;
    let visualizador = null;
    let salvando = false;
    let consulta = null;

    const { caixa, fechar } = abrirModal({
      rotulo: p ? `Editar ${p.nome}` : "Novo produto",
      largura: "max-w-6xl",
      aoFechar: () => {
        visualizador?.destruir();
        clearInterval(consulta);
        if (urlModeloLocal) URL.revokeObjectURL(urlModeloLocal);
        [...novasImagens, ...novosAngulos].forEach((n) => URL.revokeObjectURL(n.url));
        editor = null;
      },
    });

    const cats = categorias();
    const campo = (nome, rotulo, valor, extra = html``) =>
      html`<div><label class="rotulo" for="pe-${nome}">${rotulo}</label><input id="pe-${nome}" name="${nome}" class="campo" value="${valor ?? ""}" ${extra} /></div>`;

    desenhar(
      caixa,
      html`<header class="flex items-center gap-3 border-b border-borda px-6 py-4">
          <h2 class="flex-1 text-lg font-semibold" data-titulo-editor>${p ? p.nome : "Novo produto"}</h2>
          ${botaoFechar()}
        </header>
        <form class="rolagem-fina grid flex-1 gap-8 overflow-y-auto p-6 lg:grid-cols-[1.15fr_1fr]" data-form novalidate>
          <div class="space-y-4">
            <div class="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
              ${campo("nome", "Nome", p?.nome, html`required data-foco-inicial`)}
              <div>
                <label class="rotulo" for="pe-categoriaId">Categoria</label>
                <select id="pe-categoriaId" name="categoriaId" class="campo">${cats.map((c) => html`<option value="${c.id}" ${c.id === (p?.categoriaId ?? cats[0]?.id) ? html`selected` : ""}>${c.nome}</option>`)}</select>
              </div>
            </div>
            ${campo("resumo", "Resumo (aparece no cartão)", p?.resumo, html`maxlength="160"`)}
            <div><label class="rotulo" for="pe-descricao">Descrição completa</label><textarea id="pe-descricao" name="descricao" class="campo">${p?.descricao ?? ""}</textarea></div>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              ${campo("preco", "Preço venda", reais(p?.preco), html`inputmode="decimal"`)}
              ${campo("precoDe", "Preço “de” (riscado)", p?.precoDe ? reais(p.precoDe) : "", html`inputmode="decimal" placeholder="Opcional"`)}
              ${campo("precoLojista", "Preço lojista", reais(p?.precoLojista), html`inputmode="decimal"`)}
              ${campo("custo", "Custo unit.", reais(p?.custo), html`inputmode="decimal"`)}
            </div>
            <p class="-mt-2 text-xs text-texto-3">O preço “de” aparece menor e riscado embaixo do preço de venda (ex.: <s>R$ 12,90</s>). Precisa ser maior que o preço de venda. Dica: use a Precificação para calcular venda, lojista e custo de uma vez.</p>
            <div>
              <p class="rotulo">Medidas reais (cm): usadas no AR para mostrar o tamanho certo</p>
              <div class="grid grid-cols-3 gap-3">
                ${["largura", "altura", "profundidade"].map(
                  (k) => html`<input name="${k}" class="campo numeros" inputmode="decimal" placeholder="${k[0].toUpperCase() + k.slice(1)}" aria-label="${k} em cm" value="${p?.dimensoes[k] || ""}" />`,
                )}
              </div>
            </div>
            <div class="grid grid-cols-[1fr_1.4fr_0.7fr] gap-3">
              ${campo("material", "Material", p?.material, html`placeholder="PLA"`)}
              ${campo("cores", "Cores (separe por vírgula)", p?.cores.join(", "), html`placeholder="Preto, Branco"`)}
              ${campo("prazoDias", "Prazo (dias)", p?.prazoDias ?? 3, html`type="number" min="0"`)}
            </div>
            <div class="flex flex-wrap gap-5">
              <label class="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="ativo" ${(p?.ativo ?? true) ? html`checked` : ""} class="h-5 w-5 accent-azul" /> Visível no catálogo</label>
              <label class="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="destaque" ${p?.destaque ? html`checked` : ""} class="h-5 w-5 accent-azul" /> Destaque (aparece primeiro na fileira)</label>
              <label class="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="personalizavel" ${p?.personalizavel ? html`checked` : ""} class="h-5 w-5 accent-azul" /> Personalizável</label>
            </div>
            <p class="-mt-2 text-xs text-texto-3">Personalizável: o produto ganha um selo e, ao abrir, o cliente escreve o que quer mudar (ex.: “pai e mãe, mas com duas menininhas”). O texto vai junto no carrinho, no pedido e no WhatsApp.</p>
            <div data-fotos="imagens"></div>
          </div>

          <div class="space-y-4">
            <div class="overflow-hidden rounded-2xl border border-borda bg-[radial-gradient(ellipse_at_50%_60%,rgba(31,139,255,.2),transparent_60%),#070b15]">
              <div class="relative aspect-square" data-palco></div>
              <div class="flex flex-wrap gap-2 border-t border-borda p-3" data-botoes-3d></div>
            </div>
            <div class="rounded-2xl border border-borda bg-superficie p-4">
              <p class="flex items-center gap-2 font-semibold">${icone("ia", 18, "text-azul-claro")} 3D com IA a partir de fotos</p>
              <p class="mt-1 text-xs leading-5 text-texto-2">Tire de 2 a 4 fotos do produto (frente, lado, costas, de cima), com fundo liso e boa luz. A IA monta o modelo 3D e o cliente consegue abrir em realidade aumentada no tamanho real.</p>
              <div class="mt-3" data-fotos="angulos"></div>
              <div data-ia></div>
            </div>
          </div>
        </form>
        <footer class="flex items-center gap-2 border-t border-borda px-6 py-4">
          <span data-excluir-area></span>
          <button type="button" class="botao botao-fantasma ml-auto" data-acao="fechar">Cancelar</button>
          <button type="button" class="botao botao-primario" data-salvar>Salvar produto</button>
        </footer>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr-only" tabindex="-1" data-entrada-fotos />`,
    );
    ["preco", "precoDe", "precoLojista", "custo", "prazoDias"].forEach((n) => $(`#pe-${n}`, caixa).classList.add("numeros"));

    const form = $("[data-form]", caixa);
    const entradaFotos = $("[data-entrada-fotos]", caixa);
    let alvoFotos = "imagens";

    // ---- seletor de fotos ----
    function desenharFotos(tipo) {
      const existentes = tipo === "imagens" ? imagens : angulos;
      const novas = tipo === "imagens" ? novasImagens : novosAngulos;
      const mini = (src, attrs, capa, podeSerCapa) =>
        html`<div class="group relative h-24 w-24 overflow-hidden rounded-xl border border-borda-forte bg-fundo">
          <img src="${src}" alt="" class="h-full w-full object-contain" />
          ${capa ? html`<span class="absolute bottom-1 left-1 rounded bg-azul-forte px-1.5 text-[10px] font-semibold text-white">Capa</span>` : ""}
          <div class="absolute right-1 top-1 flex gap-1">
            ${podeSerCapa && !capa ? html`<button type="button" ${attrs} data-capa class="grid h-7 w-7 cursor-pointer place-items-center rounded-lg bg-fundo/90 text-texto" aria-label="Usar como capa" title="Usar como capa">${icone("estrela", 13)}</button>` : ""}
            <button type="button" ${attrs} data-tirar class="grid h-7 w-7 cursor-pointer place-items-center rounded-lg bg-fundo/90 text-texto" aria-label="Remover imagem">${icone("fechar", 13)}</button>
          </div>
        </div>`;
      desenhar(
        $(`[data-fotos="${tipo}"]`, caixa),
        html`<p class="rotulo">${tipo === "imagens" ? "Fotos do catálogo" : "Fotos de ângulos"}</p>
          <div class="flex flex-wrap gap-2">
            ${existentes.map((src, i) => mini(src, html`data-lista="${tipo}" data-indice="${i}" data-salva`, tipo === "imagens" && i === 0, tipo === "imagens"))}
            ${novas.map((n, i) => mini(n.url, html`data-lista="${tipo}" data-indice="${i}"`, tipo === "imagens" && existentes.length === 0 && i === 0, false))}
            <button type="button" data-adicionar-fotos="${tipo}" class="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-borda-forte text-texto-3 transition hover:border-azul hover:text-azul-claro">${icone("upload", 20)}<span class="text-[11px]">Adicionar</span></button>
          </div>
          <p class="mt-1.5 text-xs text-texto-3">${tipo === "imagens" ? "A primeira é a capa. Fundo transparente ou escuro fica melhor." : "Usadas só para gerar o 3D, não aparecem no catálogo."}</p>`,
      );
    }

    entradaFotos.addEventListener("change", () => {
      const fs = [...entradaFotos.files].map((arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }));
      if (alvoFotos === "imagens") novasImagens = [...novasImagens, ...fs];
      else novosAngulos = [...novosAngulos, ...fs];
      entradaFotos.value = "";
      desenharFotos(alvoFotos);
      desenharIA();
    });

    // ---- palco 3D ----
    const modeloUrl = () => urlModeloLocal || (removerModelo ? "" : (p?.modelo3d ?? ""));
    function desenharPalco() {
      visualizador?.destruir();
      visualizador = null;
      const palco = $("[data-palco]", caixa);
      palco.innerHTML = "";
      const url = modeloUrl();
      if (url) {
        const area = document.createElement("div");
        area.className = "absolute inset-0";
        palco.appendChild(area);
        visualizador = criarVisualizador(area, { src: url, alt: "Prévia do modelo 3D", ar: false });
      } else {
        palco.innerHTML = String(
          html`<div class="absolute inset-0 grid place-items-center p-8 text-center text-sm text-texto-3"><div>${icone("cubo", 40, "mx-auto mb-3", 'stroke-width="1.2"')}Sem modelo 3D ainda. Envie um .glb ou gere com IA a partir das fotos de ângulos.</div></div>`,
        );
      }
      if (p?.modeloStatus === "gerando")
        palco.insertAdjacentHTML(
          "beforeend",
          String(
            html`<div class="absolute inset-x-4 bottom-4 rounded-xl border border-alerta/40 bg-fundo/90 p-3 text-sm backdrop-blur">
              <p class="flex items-center gap-2 text-alerta">${icone("ia", 16)} IA montando o 3D… <span data-progresso>0</span>%</p>
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-superficie-3"><div class="h-full rounded-full bg-alerta transition-all" style="width:5%" data-barra></div></div>
            </div>`,
          ),
        );
      desenhar(
        $("[data-botoes-3d]", caixa),
        html`<label class="botao botao-secundario h-10 min-h-0 cursor-pointer text-sm">${icone("upload", 16)} Enviar .glb<input type="file" accept=".glb,model/gltf-binary" class="sr-only" data-entrada-glb /></label>
          ${p && url && !modelo ? html`<button type="button" class="botao botao-secundario h-10 min-h-0 text-sm" data-capa-3d>${icone("imagem", 16)} Criar capa do 3D</button>` : ""}
          ${url ? html`<button type="button" class="botao botao-fantasma h-10 min-h-0 text-sm" data-tirar-3d>${icone("lixeira", 16)} Tirar 3D</button>` : ""}`,
      );
      $("[data-entrada-glb]", caixa).addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        if (urlModeloLocal) URL.revokeObjectURL(urlModeloLocal);
        modelo = f;
        urlModeloLocal = URL.createObjectURL(f);
        removerModelo = false;
        desenharPalco();
      });
    }

    // ---- IA ----
    function desenharIA() {
      const alvo = $("[data-ia]", caixa);
      if (!estado.iaAtiva)
        return desenhar(
          alvo,
          html`<p class="mt-3 rounded-xl border border-alerta/30 bg-alerta/10 px-3 py-2 text-xs leading-5 text-alerta">Geração com IA desligada. Para ligar, crie uma conta na Meshy (meshy.ai) e coloque a chave em MESHY_API_KEY nas variáveis do projeto na Vercel.</p>`,
        );
      if (!p) return desenhar(alvo, html`<p class="mt-3 text-xs text-texto-3">Salve o produto primeiro para gerar o 3D.</p>`);
      const bloqueado = p.modeloStatus === "gerando" || novosAngulos.length > 0 || (angulos.length === 0 && imagens.length === 0);
      desenhar(
        alvo,
        html`<button type="button" class="botao botao-secundario mt-3 w-full" data-gerar-ia ${bloqueado ? html`disabled` : ""}>${icone("ia", 17)} ${p.modeloStatus === "gerando" ? "Gerando…" : novosAngulos.length ? "Salve as fotos antes de gerar" : "Gerar modelo 3D com IA"}</button>
          ${p.modeloStatus === "erro" && p.modeloErro ? html`<p class="mt-2 text-xs text-erro">${p.modeloErro}</p>` : ""}`,
      );
    }

    function acompanharIA() {
      clearInterval(consulta);
      if (p?.modeloStatus !== "gerando") return;
      const verificar = async () => {
        const r = await executar("consultarModeloIA", { id: p.id }, { recarregar: false });
        if (!r) return clearInterval(consulta);
        const pr = $("[data-progresso]", caixa), barra = $("[data-barra]", caixa);
        if (pr) pr.textContent = r.progresso;
        if (barra) barra.style.width = `${Math.max(5, r.progresso)}%`;
        if (r.estado !== "gerando") {
          clearInterval(consulta);
          avisar(r.estado === "pronto" ? "Modelo 3D pronto!" : "A IA não conseguiu gerar o modelo.", r.estado === "pronto" ? "ok" : "erro");
          carregarDados();
        }
      };
      verificar();
      consulta = setInterval(verificar, 8000);
    }

    function desenharExcluir() {
      desenhar($("[data-excluir-area]", caixa), p ? html`<button type="button" class="botao botao-fantasma text-erro" data-excluir>${icone("lixeira", 17)} Excluir</button>` : "");
    }

    // ---- cliques no editor ----
    caixa.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.adicionarFotos) {
        alvoFotos = b.dataset.adicionarFotos;
        entradaFotos.click();
      } else if (b.matches("[data-tirar]")) {
        const lista = b.dataset.lista, i = Number(b.dataset.indice), salva = b.hasAttribute("data-salva");
        if (lista === "imagens") salva ? imagens.splice(i, 1) : URL.revokeObjectURL(novasImagens.splice(i, 1)[0].url);
        else salva ? angulos.splice(i, 1) : URL.revokeObjectURL(novosAngulos.splice(i, 1)[0].url);
        desenharFotos(lista);
        desenharIA();
      } else if (b.matches("[data-capa]")) {
        const i = Number(b.dataset.indice);
        imagens = [imagens[i], ...imagens.filter((_, k) => k !== i)];
        desenharFotos("imagens");
      } else if (b.matches("[data-tirar-3d]")) {
        if (urlModeloLocal) URL.revokeObjectURL(urlModeloLocal);
        modelo = null;
        urlModeloLocal = "";
        removerModelo = true;
        desenharPalco();
      } else if (b.matches("[data-capa-3d]")) {
        await comBotao(b, async () => {
          const blob = await visualizador?.capturar();
          if (!blob) return avisar("Espere o modelo carregar.", "erro");
          let url;
          try {
            url = await enviarArquivo(new File([blob], "capa.webp", { type: "image/webp" }));
          } catch (err) {
            return avisar(err.message || "Falha no envio.", "erro");
          }
          const r = await executar("salvarCapa", { id: p.id, url }, { mensagem: "Capa criada a partir do 3D." });
          if (r) {
            imagens = [url, ...imagens];
            desenharFotos("imagens");
          }
        });
      } else if (b.matches("[data-gerar-ia]")) {
        await comBotao(b, async () => {
          const r = await executar("gerarModeloIA", { id: p.id });
          if (r) avisar("A IA começou a montar o 3D. Leva alguns minutos.", "info");
        });
      } else if (b.matches("[data-excluir]")) {
        if (!confirm(`Excluir “${p.nome}”? Ele some do catálogo. Os pedidos antigos continuam guardados.`)) return;
        const r = await comBotao(b, () => executar("excluirProduto", { id: p.id }, { mensagem: "Produto excluído." }));
        if (r) fechar();
      } else if (b.matches("[data-salvar]")) {
        salvar(b);
      }
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      salvar($("[data-salvar]", caixa));
    });

    async function salvar(botao) {
      if (salvando) return;
      const f = form.elements;
      if (f.nome.value.trim().length < 2) {
        f.nome.focus();
        return avisar("Dê um nome ao produto.", "erro");
      }
      salvando = true;
      botao.disabled = true;
      const etapa = (t) => (botao.textContent = t);
      try {
        // 1) envia os arquivos novos direto para o armazenamento
        const total = novasImagens.length + novosAngulos.length + (modelo ? 1 : 0);
        let feitos = 0;
        const subir = async (arquivo) => {
          etapa(`Enviando arquivos ${++feitos}/${total}…`);
          return enviarArquivo(arquivo);
        };
        const urlsImagens = [], urlsAngulos = [];
        let urlModelo = "";
        try {
          for (const n of novasImagens) urlsImagens.push(await subir(n.arquivo));
          for (const n of novosAngulos) urlsAngulos.push(await subir(n.arquivo));
          if (modelo) urlModelo = await subir(modelo);
        } catch (err) {
          return avisar(err.message || "Falha no envio.", "erro");
        }
        // o que já subiu passa a fazer parte da lista (se o salvar falhar, não reenvia)
        novasImagens.forEach((n) => URL.revokeObjectURL(n.url));
        novosAngulos.forEach((n) => URL.revokeObjectURL(n.url));
        imagens = [...imagens, ...urlsImagens];
        angulos = [...angulos, ...urlsAngulos];
        novasImagens = [];
        novosAngulos = [];
        if (urlModelo) modelo = null;

        // 2) salva o produto só com os endereços
        etapa("Salvando…");
        const num = (n) => f[n].value.replace(/\./g, "").replace(",", ".");
        const r = await executar(
          "salvarProduto",
          {
            id: p?.id ?? "",
            nome: f.nome.value,
            categoriaId: f.categoriaId.value,
            resumo: f.resumo.value,
            descricao: f.descricao.value,
            preco: num("preco"),
            precoDe: num("precoDe"),
            precoLojista: num("precoLojista"),
            custo: num("custo"),
            largura: f.largura.value.replace(",", "."),
            altura: f.altura.value.replace(",", "."),
            profundidade: f.profundidade.value.replace(",", "."),
            material: f.material.value,
            cores: f.cores.value,
            prazoDias: f.prazoDias.value,
            ativo: f.ativo.checked,
            destaque: f.destaque.checked,
            personalizavel: f.personalizavel.checked,
            imagens,
            fotosAngulos: angulos,
            modeloUrl: urlModelo,
            removerModelo,
          },
          { mensagem: p ? "Produto atualizado." : "Produto cadastrado." },
        );
        desenharFotos("imagens");
        desenharFotos("angulos");
        if (!r) return;
        if (!p) return fechar(); // produto novo: volta para a lista
        if (urlModelo) {
          if (urlModeloLocal) URL.revokeObjectURL(urlModeloLocal);
          urlModeloLocal = "";
        }
        removerModelo = false;
      } finally {
        salvando = false;
        if (botao.isConnected) {
          botao.disabled = false;
          botao.textContent = "Salvar produto";
        }
      }
    }

    // quando os dados mudam (ex.: IA terminou), atualiza o que vem do servidor
    function sincronizar() {
      if (!p) return;
      const novo = estado.banco.produtos.find((x) => x.id === p.id);
      if (!novo) return fechar();
      const mudou3d = novo.modelo3d !== p.modelo3d || novo.modeloStatus !== p.modeloStatus;
      p = novo;
      $("[data-titulo-editor]", caixa).textContent = p.nome;
      if (mudou3d && !modelo) {
        desenharPalco();
        acompanharIA();
      }
      desenharIA();
    }

    desenharFotos("imagens");
    desenharFotos("angulos");
    desenharPalco();
    desenharIA();
    desenharExcluir();
    acompanharIA();
    editor = { sincronizar, fechar };
  }

  desenharLista();
  return {
    atualizar() {
      desenharLista();
      editor?.sincronizar();
    },
    destruir: () => editor?.fechar(),
  };
}
