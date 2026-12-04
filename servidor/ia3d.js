import { lerArquivoLocal, salvarBytes, MIME_POR_EXT } from "./arquivos.js";

// Geração de modelo 3D a partir de fotos (vários ângulos) usando a API da Meshy.
// Precisa da variável MESHY_API_KEY. Sem a chave, o painel aceita upload manual de .glb.
// Documentação: https://docs.meshy.ai (endpoint Multi-Image to 3D)

const API = "https://api.meshy.ai/openapi/v1/multi-image-to-3d";

export const iaDisponivel = () => Boolean(process.env.MESHY_API_KEY);

const cabecalhos = () => ({ Authorization: `Bearer ${process.env.MESHY_API_KEY}`, "Content-Type": "application/json" });

/** `site` = endereço público do site, para a IA conseguir baixar fotos locais. */
export async function iniciarGeracao3d(fotos, site) {
  if (!iaDisponivel()) throw new Error("Configure MESHY_API_KEY para gerar 3D com IA.");
  if (fotos.length === 0) throw new Error("Envie pelo menos 1 foto do produto (o ideal são 3 ou 4 ângulos).");
  const imagens = await Promise.all(
    fotos.slice(0, 4).map(async (url) => {
      // no Vercel Blob as fotos já têm endereço público: a IA baixa direto
      if (/^https?:\/\//.test(url)) return url;
      if (site && !/localhost|127\.0\.0\.1/.test(site)) return `${site}${url}`;
      const { bytes, ext } = await lerArquivoLocal(url);
      return `data:${MIME_POR_EXT[ext] ?? "image/jpeg"};base64,${bytes.toString("base64")}`;
    }),
  );
  const r = await fetch(API, {
    method: "POST",
    headers: cabecalhos(),
    body: JSON.stringify({ image_urls: imagens, should_texture: true, enable_pbr: true, should_remesh: true, target_polycount: 60000 }),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok || !json.result) throw new Error(json.message ?? `A IA recusou o pedido (HTTP ${r.status}).`);
  return json.result;
}

/** Devolve { estado: "gerando", progresso } | { estado: "pronto", url } | { estado: "erro", mensagem } */
export async function consultarGeracao3d(tarefa) {
  const r = await fetch(`${API}/${tarefa}`, { headers: cabecalhos(), cache: "no-store" });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) return { estado: "erro", mensagem: `Falha ao consultar a IA (HTTP ${r.status}).` };
  if (json.status === "SUCCEEDED" && json.model_urls?.glb) {
    const glb = await fetch(json.model_urls.glb);
    if (!glb.ok) return { estado: "erro", mensagem: "Não consegui baixar o modelo gerado." };
    const url = await salvarBytes(Buffer.from(await glb.arrayBuffer()), "glb");
    return { estado: "pronto", url };
  }
  if (["FAILED", "CANCELED", "EXPIRED"].includes(json.status))
    return { estado: "erro", mensagem: json.task_error?.message || "A IA não conseguiu gerar o modelo. Tente fotos com fundo limpo." };
  return { estado: "gerando", progresso: json.progress ?? 0 };
}
