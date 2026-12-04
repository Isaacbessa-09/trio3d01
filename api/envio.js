// Autoriza o painel a enviar fotos e modelos 3D direto do navegador para o Vercel Blob
// (assim o arquivo não passa pelo limite de 4,5 MB das funções da Vercel).

import { handleUpload } from "@vercel/blob/client";
import { prepararSessao, usuarioDaSessao } from "../servidor/auth.js";
import { ler } from "../servidor/banco.js";
import { PASTA_BLOB } from "../servidor/arquivos.js";
import { json } from "../servidor/http.js";

export async function POST(request) {
  const body = await request.json();
  try {
    const resposta = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (caminho) => {
        await prepararSessao();
        if (!usuarioDaSessao(request, await ler())) throw new Error("Entre no painel de novo.");
        if (!new RegExp(`^${PASTA_BLOB}/[\\w-]+\\.(jpg|png|webp|gif|glb)$`).test(caminho)) throw new Error("Arquivo inválido.");
        const modelo = caminho.endsWith(".glb");
        return {
          allowedContentTypes: modelo ? ["model/gltf-binary", "application/octet-stream"] : ["image/jpeg", "image/png", "image/webp", "image/gif"],
          maximumSizeInBytes: (modelo ? 50 : 12) * 1024 * 1024,
          addRandomSuffix: true,
          cacheControlMaxAge: 31536000,
        };
      },
    });
    return json(resposta);
  } catch (e) {
    // o @vercel/blob no navegador lê a mensagem do campo "error"
    return json({ error: e instanceof Error ? e.message : "Erro no envio." }, 400);
  }
}
