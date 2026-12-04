// Visualizador 3D com o <model-viewer> do Google: 3D girando, câmera livre e realidade aumentada
// (WebXR no Android, Scene Viewer e Quick Look no iPhone).

let carregando = null;
const carregarModelViewer = () => (carregando ??= import("/vendor/model-viewer.min.js"));

/**
 * Coloca um modelo 3D dentro de `alvo`.
 * opções: src, alt, dimensoes (cm, para o AR mostrar o tamanho real), autoGirar, controles, ar, orbita, aoCarregar, aoMudarAR
 * Devolve { ativarAR(), capturar() → Blob, destruir() }.
 */
export function criarVisualizador(alvo, o) {
  const { src, alt = "", dimensoes, autoGirar = true, controles = true, ar = true, orbita = "35deg 72deg 125%", aoCarregar, aoMudarAR } = o;
  const barra = document.createElement("div");
  barra.className = "pointer-events-none absolute inset-x-8 bottom-4 h-0.5 overflow-hidden rounded-full bg-borda";
  barra.setAttribute("aria-hidden", "true");
  barra.innerHTML = `<div class="h-full bg-azul shadow-[0_0_12px_#1f8bff] transition-[width] duration-300" style="width:8%"></div>`;
  alvo.appendChild(barra);

  let el = null;
  let vivo = true;

  carregarModelViewer().then(() => {
    if (!vivo) return;
    el = document.createElement("model-viewer");
    const atributos = {
      src,
      alt,
      "camera-orbit": orbita,
      "shadow-intensity": "1.1",
      "shadow-softness": "0.9",
      exposure: "1.05",
      "environment-image": "neutral",
      "tone-mapping": "neutral",
      "interaction-prompt": "none",
      "rotation-per-second": "18deg",
      "auto-rotate-delay": "0",
      loading: "eager",
      reveal: "auto",
    };
    if (autoGirar) atributos["auto-rotate"] = "";
    if (controles) Object.assign(atributos, { "camera-controls": "", "touch-action": "pan-y" });
    if (ar) Object.assign(atributos, { ar: "", "ar-modes": "webxr scene-viewer quick-look", "ar-scale": "fixed", "ar-placement": "floor" });
    for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
    el.style.cssText = "width:100%;height:100%";
    // esconde o botão padrão de AR (usamos o nosso) e a barra de progresso padrão
    el.innerHTML = `<span slot="ar-button" style="display:none"></span><span slot="progress-bar"></span>`;

    el.addEventListener("progress", (e) => {
      barra.firstElementChild.style.width = `${Math.max(8, e.detail.totalProgress * 100)}%`;
    });
    el.addEventListener("load", () => {
      // corrige a escala quando o modelo veio de outra unidade (ex.: gerado por IA)
      if (dimensoes && dimensoes.altura > 0 && el.getDimensions) {
        const d = el.getDimensions();
        const maiorModelo = Math.max(d.x, d.y, d.z);
        const maiorReal = Math.max(dimensoes.largura, dimensoes.altura, dimensoes.profundidade) / 100;
        if (maiorModelo > 0 && maiorReal > 0) {
          const f = maiorReal / maiorModelo;
          if (Math.abs(f - 1) > 0.08) el.setAttribute("scale", `${f} ${f} ${f}`);
        }
      }
      barra.remove();
      aoMudarAR?.(Boolean(el.canActivateAR));
      aoCarregar?.();
    });
    alvo.insertBefore(el, barra);
  });

  return {
    ativarAR: () => el?.activateAR?.(),
    capturar: async () => (el?.toBlob ? el.toBlob({ mimeType: "image/webp", qualityArgument: 0.92, idealAspect: true }) : null),
    destruir() {
      vivo = false;
      el?.remove();
      barra.remove();
    },
  };
}
