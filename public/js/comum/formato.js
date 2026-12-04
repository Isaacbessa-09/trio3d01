const moedaFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numeroFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const moeda = (v) => moedaFmt.format(Number.isFinite(v) ? v : 0);
export const numero = (v) => numeroFmt.format(v);
export function dataCurta(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}
export function dataHora(iso) {
    const d = new Date(iso);
    return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
export function tempoRelativo(iso) {
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60)
        return "agora";
    const m = Math.round(s / 60);
    if (m < 60)
        return `há ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24)
        return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? "ontem" : `há ${d} dias`;
}
export function slugificar(texto) {
    return texto
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
}
export function enderecoEmLinha(e) {
    if (!e)
        return "";
    const p1 = [e.rua, e.numero].filter(Boolean).join(", ");
    const p2 = [e.complemento, e.bairro].filter(Boolean).join(" - ");
    const p3 = [e.cidade, e.uf].filter(Boolean).join("/");
    return [p1, p2, p3, e.cep ? `CEP ${e.cep}` : ""].filter(Boolean).join(" · ");
}
export const NOMES_STATUS_PEDIDO = {
    novo: "Novo",
    confirmado: "Confirmado",
    producao: "Em produção",
    pronto: "Pronto",
    entregue: "Entregue",
    cancelado: "Cancelado",
};
export const NOMES_STATUS_ORCAMENTO = {
    novo: "Novo",
    respondido: "Respondido",
    aprovado: "Aprovado",
    recusado: "Recusado",
};
export const NOMES_ORIGEM_PEDIDO = {
    site: "Site",
    link: "Link de catálogo",
    instagram: "Instagram",
    whatsapp: "WhatsApp",
    conhecido: "Conhecido / particular",
    presencial: "Presencial / feira",
    outro: "Outro",
};
/** Lê um valor digitado em reais: "1.234,50", "12,5", "12.50" ou "12". Devolve 0 se não der. */
export function lerValor(texto) {
    let s = String(texto ?? "").replace(/[^\d.,]/g, "");
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if (/\.\d{1,2}$/.test(s)) s = s.replace(/\.(?=.*\.)/g, "");
    else s = s.replace(/\./g, "");
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
}
