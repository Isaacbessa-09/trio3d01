// Regras do financeiro:
// - Pedido conta como venda quando está Confirmado, Em produção, Pronto ou Entregue (Novo e Cancelado não contam).
// - Faturamento = vendas + entradas avulsas.
// - Custo = custo de produção dos itens vendidos + despesas.
// - Lucro = faturamento - custo.
// - Investimentos (dinheiro tirado para investir no negócio) não mudam o lucro, mudam o caixa.
// - Caixa = lucro - investimentos.
export const STATUS_VENDA = new Set(["confirmado", "producao", "pronto", "entregue"]);
export const ehVenda = (p) => STATUS_VENDA.has(p.status);
export const NOMES_PERIODO = {
    mes: "Este mês",
    "30d": "30 dias",
    "90d": "90 dias",
    ano: "Este ano",
    tudo: "Tudo",
};
export function inicioDoPeriodo(p, agora = new Date()) {
    switch (p) {
        case "mes":
            return new Date(agora.getFullYear(), agora.getMonth(), 1);
        case "30d":
            return new Date(agora.getTime() - 30 * 86400000);
        case "90d":
            return new Date(agora.getTime() - 90 * 86400000);
        case "ano":
            return new Date(agora.getFullYear(), 0, 1);
        default:
            return new Date(0);
    }
}
export function resumo(b, periodo) {
    const ini = inicioDoPeriodo(periodo).getTime();
    const noPeriodo = (iso) => new Date(iso).getTime() >= ini;
    const vendas = b.pedidos.filter((p) => ehVenda(p) && noPeriodo(p.criadoEm));
    const movs = b.movimentos.filter((m) => noPeriodo(`${m.data}T12:00:00`));
    const soma = (tipo) => movs.filter((m) => m.tipo === tipo).reduce((s, m) => s + m.valor, 0);
    const receitaVendas = vendas.reduce((s, p) => s + p.total, 0);
    const custoVendas = vendas.reduce((s, p) => s + p.custoTotal, 0);
    const entradas = soma("entrada");
    const despesas = soma("despesa");
    const investimentos = soma("investimento");
    const faturamento = receitaVendas + entradas;
    const custo = custoVendas + despesas;
    const lucro = faturamento - custo;
    return {
        faturamento,
        custo,
        custoVendas,
        despesas,
        lucro,
        margem: faturamento > 0 ? lucro / faturamento : 0,
        investimentos,
        caixa: lucro - investimentos,
        pedidos: vendas.length,
        ticketMedio: vendas.length ? receitaVendas / vendas.length : 0,
        pendentes: b.pedidos.filter((p) => p.status === "novo").length,
    };
}
/** Série mensal dos últimos N meses. */
export function serieMensal(b, meses = 6) {
    const agora = new Date();
    const lista = Array.from({ length: meses }, (_, k) => {
        const d = new Date(agora.getFullYear(), agora.getMonth() - (meses - 1 - k), 1);
        return { chave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, rotulo: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), faturamento: 0, custo: 0, lucro: 0 };
    });
    const idx = new Map(lista.map((m, i) => [m.chave, i]));
    for (const p of b.pedidos) {
        if (!ehVenda(p))
            continue;
        const i = idx.get(p.criadoEm.slice(0, 7));
        if (i === undefined)
            continue;
        lista[i].faturamento += p.total;
        lista[i].custo += p.custoTotal;
    }
    for (const m of b.movimentos) {
        const i = idx.get(m.data.slice(0, 7));
        if (i === undefined)
            continue;
        if (m.tipo === "entrada")
            lista[i].faturamento += m.valor;
        if (m.tipo === "despesa")
            lista[i].custo += m.valor;
    }
    lista.forEach((m) => (m.lucro = m.faturamento - m.custo));
    return lista;
}
export function maisVendidos(b, periodo, limite = 5) {
    const ini = inicioDoPeriodo(periodo).getTime();
    const m = new Map();
    for (const p of b.pedidos) {
        if (!ehVenda(p) || new Date(p.criadoEm).getTime() < ini)
            continue;
        for (const it of p.itens) {
            // peça personalizada (lançada à mão) não tem produto: agrupa pelo nome
            const chave = it.produtoId || it.nome;
            const x = m.get(chave) ?? { nome: it.nome, quantidade: 0, receita: 0 };
            x.quantidade += it.quantidade;
            x.receita += it.preco * it.quantidade;
            m.set(chave, x);
        }
    }
    return [...m.values()].sort((a, b) => b.receita - a.receita).slice(0, limite);
}
