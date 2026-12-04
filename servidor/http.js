// Ajudantes das funções da Vercel (pasta /api): respostas, cookies e leitura do corpo.

export function json(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cabecalhos },
  });
}

export const erro = (mensagem, status = 400) => json({ ok: false, erro: mensagem }, status);

export function lerCookie(request, nome) {
  const linha = request.headers.get("cookie") ?? "";
  for (const parte of linha.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nome) return decodeURIComponent(v.join("="));
  }
  return "";
}

/** Corpo JSON da requisição (aceita só application/json, o que também barra formulários de outros sites). */
export async function corpoJson(request) {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) throw new Error("Formato inválido.");
  const texto = await request.text();
  if (texto.length > 2_000_000) throw new Error("Dados grandes demais.");
  return texto ? JSON.parse(texto) : {};
}

/** Endereço do site (para montar links absolutos). */
export function origem(request) {
  const h = request.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
