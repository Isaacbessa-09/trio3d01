// Envio de arquivos pelo navegador.
// 1) Fotos são reduzidas (máx. 1600 px, WEBP) antes de sair do celular/computador.
// 2) No painel, o arquivo vai direto para o Vercel Blob (autorizado por /api/envio),
//    sem passar pelo limite de 4,5 MB das funções da Vercel. No computador, vai para /api/admin.

import { api } from "./dom.js";

/** Reduz uma foto para no máximo `lado` px no maior lado, em WEBP. GIF e arquivos que não são imagem passam direto. */
export async function comprimirImagem(arquivo, lado = 1600, qualidade = 0.84) {
  if (!arquivo.type.startsWith("image/") || arquivo.type === "image/gif") return arquivo;
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * escala), h = Math.round(bitmap.height * escala);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise((r) => canvas.toBlob(r, "image/webp", qualidade));
    if (!blob || blob.size >= arquivo.size) return arquivo;
    return new File([blob], arquivo.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return arquivo;
  }
}

/** Envia um arquivo do painel e devolve a URL final. */
export async function enviarArquivo(arquivo) {
  const final = await comprimirImagem(arquivo);
  const ext = final.name.toLowerCase().endsWith(".glb") ? "glb" : (final.type.split("/")[1] ?? "").replace("jpeg", "jpg");
  const p = await api("/api/admin", { acao: "prepararEnvio", ext });
  if (!p.ok) throw new Error(p.erro);

  if (p.modo === "local") {
    const fd = new FormData();
    fd.set("arquivo", final);
    const r = await api("/api/admin", fd);
    if (!r.ok) throw new Error(r.erro);
    return r.url;
  }

  const { upload } = await import("/vendor/blob-client.js");
  try {
    const blob = await upload(p.caminho, final, {
      access: "public",
      handleUploadUrl: "/api/envio",
      contentType: final.type || (ext === "glb" ? "model/gltf-binary" : undefined),
    });
    return blob.url;
  } catch (e) {
    throw new Error(`Falha ao enviar ${arquivo.name}: ${e instanceof Error ? e.message : "erro"}`);
  }
}
