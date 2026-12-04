// Gráfico mensal do painel: barras de faturamento e custo + linha de lucro, com dica ao passar o mouse e versão em tabela.
// Cores validadas no fundo escuro (#0d1322): azul, laranja, verde. Lucro é linha (marca diferente das barras).

import { html, desenhar } from "../ui/dom.js";
import { moeda } from "../comum/formato.js";

export const COR = { faturamento: "#1f8bff", custo: "#d07a2a", lucro: "#1fa35c" };

const compacto = (v) =>
  Math.abs(v) >= 1000
    ? `${v < 0 ? "-" : ""}R$ ${(Math.abs(v) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
    : `${v < 0 ? "-" : ""}R$ ${Math.abs(Math.round(v))}`;

function escalaBonita(max, min) {
  const faixa = Math.max(max, 1) - Math.min(min, 0);
  const bruto = faixa / 4;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto) ?? bruto;
  const topo = passo * Math.ceil(Math.max(max, 1) / passo);
  const base = passo * Math.floor(Math.min(min, 0) / passo);
  return { topo, base, passos: Array.from({ length: Math.round((topo - base) / passo) + 1 }, (_, i) => base + i * passo) };
}

export function montarGrafico(alvo, dados) {
  let tabela = false;
  const L = 640, A = 260, mE = 64, mD = 12, mT = 12, mB = 28;
  const { topo, base, passos } = escalaBonita(Math.max(...dados.flatMap((d) => [d.faturamento, d.custo, d.lucro])), Math.min(0, ...dados.map((d) => d.lucro)));
  const y = (v) => mT + (A - mT - mB) * (1 - (v - base) / (topo - base));
  const largGrupo = (L - mE - mD) / dados.length;
  const largBarra = Math.min(22, largGrupo / 3.4);
  const cx = (i) => mE + largGrupo * i + largGrupo / 2;
  const caminhoLucro = dados.map((d, i) => `${i ? "L" : "M"}${cx(i)},${y(d.lucro)}`).join(" ");

  // topo arredondado de 4px, base reta no eixo
  const barra = (x, v, cor) => {
    const h = Math.max(0, y(0) - y(v));
    const r = Math.min(4, h);
    const yt = y(v);
    return `<path d="M${x},${y(0)} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + largBarra - r} Q${x + largBarra},${yt} ${x + largBarra},${yt + r} V${y(0)} Z" fill="${cor}"/>`;
  };

  function svg() {
    let s = `<svg viewBox="0 0 ${L} ${A}" class="h-auto w-full" role="img" aria-label="Faturamento, custo e lucro por mês">`;
    for (const p of passos)
      s += `<line x1="${mE}" x2="${L - mD}" y1="${y(p)}" y2="${y(p)}" stroke="#1c2540" ${p === 0 ? "" : 'stroke-dasharray="3 4"'}/><text x="${mE - 8}" y="${y(p) + 4}" text-anchor="end" class="numeros fill-texto-3 text-[10px]">${compacto(p)}</text>`;
    dados.forEach((d, i) => {
      s += `<g data-grupo="${i}" style="transition:opacity 150ms"><rect data-faixa x="${mE + largGrupo * i + 2}" y="${mT}" width="${largGrupo - 4}" height="${A - mT - mB}" rx="8" fill="#1f8bff" opacity="0"/>`;
      s += barra(cx(i) - largBarra - 1, d.faturamento, COR.faturamento) + barra(cx(i) + 1, d.custo, COR.custo);
      s += `<text x="${cx(i)}" y="${A - 8}" text-anchor="middle" class="fill-texto-3 text-[11px] capitalize">${d.rotulo}</text></g>`;
    });
    s += `<path d="${caminhoLucro}" fill="none" stroke="${COR.lucro}" stroke-width="2" stroke-linejoin="round"/>`;
    dados.forEach((d, i) => (s += `<circle data-ponto="${i}" cx="${cx(i)}" cy="${y(d.lucro)}" r="4" fill="#0d1322" stroke="${COR.lucro}" stroke-width="2"/>`));
    dados.forEach((_, i) => (s += `<rect data-alvo="${i}" x="${mE + largGrupo * i}" y="0" width="${largGrupo}" height="${A}" fill="transparent"/>`));
    return s + "</svg>";
  }

  function desenharTudo() {
    desenhar(
      alvo,
      html`<div class="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-texto-2">
          <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-sm" style="background:${COR.faturamento}"></span>Faturamento</span>
          <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-sm" style="background:${COR.custo}"></span>Custo</span>
          <span class="flex items-center gap-2"><span class="h-0.5 w-4 rounded" style="background:${COR.lucro}"></span><span class="-ml-3 h-2 w-2 rounded-full border-2" style="border-color:${COR.lucro};background:#0d1322"></span>Lucro</span>
          <button type="button" data-alternar class="ml-auto cursor-pointer text-azul-claro hover:underline">${tabela ? "Ver gráfico" : "Ver tabela"}</button>
        </div>
        ${tabela
          ? html`<div class="overflow-x-auto"><table class="w-full text-sm">
              <thead class="text-left text-xs text-texto-3"><tr><th class="py-2 font-medium">Mês</th><th class="py-2 text-right font-medium">Faturamento</th><th class="py-2 text-right font-medium">Custo</th><th class="py-2 text-right font-medium">Lucro</th></tr></thead>
              <tbody class="numeros divide-y divide-borda">${dados.map((d) => html`<tr><td class="py-2 capitalize">${d.rotulo}</td><td class="py-2 text-right">${moeda(d.faturamento)}</td><td class="py-2 text-right">${moeda(d.custo)}</td><td class="py-2 text-right">${moeda(d.lucro)}</td></tr>`)}</tbody>
            </table></div>`
          : html`<div class="relative" data-area><div data-svg></div><div data-dica hidden class="pointer-events-none absolute top-2 z-10 w-48 rounded-xl border border-borda-forte bg-fundo-2/95 p-3 text-xs shadow-xl backdrop-blur"></div></div>`}`,
    );
    alvo.querySelector("[data-alternar]").addEventListener("click", () => {
      tabela = !tabela;
      desenharTudo();
    });
    if (tabela) return;
    const area = alvo.querySelector("[data-svg]");
    area.innerHTML = svg();
    const dica = alvo.querySelector("[data-dica]");
    const focar = (i) => {
      area.querySelectorAll("[data-grupo]").forEach((g) => (g.style.opacity = i === null || Number(g.dataset.grupo) === i ? "1" : "0.45"));
      area.querySelectorAll("[data-faixa]").forEach((f, k) => f.setAttribute("opacity", k === i ? "0.07" : "0"));
      area.querySelectorAll("[data-ponto]").forEach((c, k) => c.setAttribute("r", k === i ? "5.5" : "4"));
      if (i === null) return (dica.hidden = true);
      const d = dados[i];
      dica.hidden = false;
      dica.style.left = `clamp(0px, calc(${(cx(i) / L) * 100}% - 96px), calc(100% - 192px))`;
      desenhar(
        dica,
        html`<p class="mb-2 font-semibold capitalize text-texto">${d.rotulo}</p>
          ${["faturamento", "custo", "lucro"].map(
            (k) => html`<p class="flex items-center justify-between gap-3 py-0.5 text-texto-2"><span class="flex items-center gap-2 capitalize"><span class="h-2 w-2 rounded-sm" style="background:${COR[k]}"></span>${k}</span><span class="numeros font-medium text-texto">${moeda(d[k])}</span></p>`,
          )}`,
      );
    };
    area.querySelectorAll("[data-alvo]").forEach((r) => {
      const i = Number(r.dataset.alvo);
      r.addEventListener("pointerenter", () => focar(i));
      r.addEventListener("pointerleave", () => focar(null));
      r.addEventListener("click", () => focar(i));
    });
  }
  desenharTudo();
}
