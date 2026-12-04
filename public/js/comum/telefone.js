// Validação de telefone brasileiro, sem código por SMS: só confere se o número existe no formato.
const DDDS = new Set([
    11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45,
    46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83,
    84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);
export function soDigitos(valor) {
    return valor.replace(/\D/g, "");
}
/** Remove o 55 do começo quando o número veio com código do país. */
export function normalizarTelefone(valor) {
    let d = soDigitos(valor);
    if (d.length >= 12 && d.startsWith("55"))
        d = d.slice(2);
    if (d.startsWith("0"))
        d = d.replace(/^0+/, "");
    return d;
}
/** Celular brasileiro válido: DDD existente + 9 dígitos começando com 9. */
export function validarCelular(valor) {
    const d = normalizarTelefone(valor);
    if (d.length < 10)
        return { ok: false, erro: "Faltam números. Digite o DDD e o celular." };
    if (d.length > 11)
        return { ok: false, erro: "Número com dígitos demais." };
    const ddd = Number(d.slice(0, 2));
    if (!DDDS.has(ddd))
        return { ok: false, erro: `O DDD ${d.slice(0, 2)} não existe.` };
    const numero = d.slice(2);
    if (numero.length !== 9 || numero[0] !== "9")
        return { ok: false, erro: "Celular precisa ter 9 dígitos e começar com 9." };
    if (/^(\d)\1+$/.test(numero))
        return { ok: false, erro: "Esse número não parece real." };
    return { ok: true, telefone: d };
}
export function formatarTelefone(valor) {
    const d = normalizarTelefone(valor);
    if (d.length === 11)
        return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10)
        return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return valor;
}
/** Máscara enquanto digita. */
export function mascararTelefone(valor) {
    const d = soDigitos(valor).slice(0, 11);
    if (d.length <= 2)
        return d.length ? `(${d}` : "";
    if (d.length <= 6)
        return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10)
        return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
export function linkWhatsapp(telefone, mensagem) {
    return `https://wa.me/55${normalizarTelefone(telefone)}?text=${encodeURIComponent(mensagem)}`;
}
