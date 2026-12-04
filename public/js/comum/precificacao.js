export const OPCOES_DEPRECIACAO = [100, 75, 50, 25];
export const OPCOES_MARGEM = [25, 50, 60, 75, 100];
export const FIXOS_PADRAO = {
    potenciaW: 150,
    tarifaKwh: 0.95,
    valorImpressora: 3500,
    vidaUtilHoras: 5000,
    taxaFalha: 10,
    fatorLojista: 50,
};
export const ENTRADAS_VAZIAS = {
    nome: "",
    precoFilamento: 120,
    pesoRoloKg: 1,
    pesoUsadoG: 0,
    horas: 0,
    minutos: 0,
    quantidade: 1,
    acabamento: 0,
    embalagem: 0,
    extras: 0,
    depreciacao: { modo: "percentual", valor: 100 },
    margem: 100,
};
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
/**
 * Regra de cálculo (documentada no painel):
 * filamento   = (preço do rolo ÷ kg do rolo) × peso usado
 * energia     = potência (kW) × horas × tarifa
 * depreciação = (valor da impressora ÷ vida útil) × horas × % escolhido, ou valor fixo em R$
 * falha       = (filamento + energia + depreciação) × taxa de falha
 * custo lote  = filamento + energia + depreciação + falha + acabamento + embalagem + extras
 * custo unit. = custo lote ÷ quantidade de peças
 * consumidor  = custo unitário × (1 + margem)
 * lojista     = custo unitário × (1 + margem × fator lojista)
 */
export function calcularPreco(e, f) {
    const horas = n(e.horas) + n(e.minutos) / 60;
    const precoKg = n(e.precoFilamento) / (n(e.pesoRoloKg) || 1);
    const filamento = precoKg * (n(e.pesoUsadoG) / 1000);
    const energia = (n(f.potenciaW) / 1000) * horas * n(f.tarifaKwh);
    const depBase = n(f.vidaUtilHoras) > 0 ? (n(f.valorImpressora) / f.vidaUtilHoras) * horas : 0;
    const depreciacao = e.depreciacao.modo === "percentual" ? depBase * (n(e.depreciacao.valor) / 100) : n(e.depreciacao.valor);
    const producao = filamento + energia + depreciacao;
    const falha = producao * (n(f.taxaFalha) / 100);
    const adicionais = n(e.acabamento) + n(e.embalagem) + n(e.extras);
    const custoTotal = producao + falha + adicionais;
    const qtd = Math.max(1, Math.round(n(e.quantidade)) || 1);
    const custoUnitario = custoTotal / qtd;
    const margem = n(e.margem) / 100;
    const precoConsumidor = custoUnitario * (1 + margem);
    const precoLojista = custoUnitario * (1 + margem * (n(f.fatorLojista) / 100));
    return {
        precoKg,
        filamento,
        energia,
        depreciacao,
        falha,
        adicionais,
        custoTotal,
        custoUnitario,
        precoConsumidor,
        precoLojista,
        lucroUnitario: precoConsumidor - custoUnitario,
    };
}
