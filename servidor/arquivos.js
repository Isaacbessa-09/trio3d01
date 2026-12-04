import { promises as fs } from "node:fs";
import path from "node:path";
import { put } from "@vercel/blob";
import { PASTA_DADOS, novoId } from "./banco.js";

// Arquivos enviados (fotos, referências, modelos 3D).
// Na Vercel: Vercel Blob (público). No computador, sem BLOB_READ_WRITE_TOKEN: pasta /dados/uploads.

export const PASTA_UPLOADS = path.join(PASTA_DADOS, "uploads");
export const PASTA_BLOB = "arquivos";

export const TIPOS = {
  "image/jpeg": { ext: "jpg", mime: "image/jpeg" },
  "image/png": { ext: "png", mime: "image/png" },
  "image/webp": { ext: "webp", mime: "image/webp" },
  "image/gif": { ext: "gif", mime: "image/gif" },
  "model/gltf-binary": { ext: "glb", mime: "model/gltf-binary" },
};

export const MIME_POR_EXT = Object.fromEntries(Object.values(TIPOS).map((t) => [t.ext, t.mime]));

const LIMITE_IMAGEM = 12 * 1024 * 1024;
const LIMITE_MODELO = 50 * 1024 * 1024;

export const usaStorage = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** Id da loja do Blob, tirado do token (vercel_blob_rw_<id>_<segredo>). Aparece no endereço dos arquivos. */
function idDaLoja() {
  return process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3]?.toLowerCase() ?? "";
}

/** Só aceita URLs de arquivos nossos (evita gravar links de fora no banco). */
export function ehUrlNossa(url) {
  if (typeof url !== "string") return false;
  if (/^\/(arquivos|demo|modelos)\/[\w.-]+$/.test(url)) return true;
  const id = idDaLoja();
  return (
    Boolean(id) &&
    /^[a-z0-9]+$/.test(id) &&
    url.startsWith(`https://${id}.public.blob.vercel-storage.com/${PASTA_BLOB}/`) &&
    /^[\w.-]+$/.test(url.split("/").pop() ?? "") &&
    url.split("/").length === 5
  );
}

function tipoDoArquivo(f) {
  if (TIPOS[f.type]) return TIPOS[f.type];
  if (f.name.toLowerCase().endsWith(".glb")) return TIPOS["model/gltf-binary"];
  return null;
}

export function extensaoPermitida(ext, aceita) {
  return aceita === "modelo" ? ext === "glb" : ["jpg", "png", "webp", "gif"].includes(ext);
}

/** Salva um arquivo recebido pelo servidor e devolve a URL. */
export async function salvarArquivo(f, aceita) {
  const tipo = tipoDoArquivo(f);
  if (!tipo) throw new Error(`Formato não aceito: ${f.name}`);
  if (!extensaoPermitida(tipo.ext, aceita)) throw new Error(aceita === "modelo" ? "O modelo 3D precisa ser .glb" : "Envie uma imagem (JPG, PNG ou WEBP).");
  if (f.size > (tipo.ext === "glb" ? LIMITE_MODELO : LIMITE_IMAGEM)) throw new Error(`Arquivo grande demais: ${f.name}`);
  return salvarBytes(Buffer.from(await f.arrayBuffer()), tipo.ext);
}

export async function salvarBytes(bytes, ext) {
  const nome = `${novoId()}.${ext}`;
  if (usaStorage()) {
    const blob = await put(`${PASTA_BLOB}/${nome}`, bytes, { access: "public", contentType: MIME_POR_EXT[ext], addRandomSuffix: false });
    return blob.url;
  }
  await fs.mkdir(PASTA_UPLOADS, { recursive: true });
  await fs.writeFile(path.join(PASTA_UPLOADS, nome), bytes);
  return `/arquivos/${nome}`;
}

/** Lê um arquivo local (/arquivos ou /public). Usado só sem Blob. */
export async function lerArquivoLocal(url) {
  if (url.startsWith("/arquivos/")) {
    const nome = path.basename(url);
    return { bytes: await fs.readFile(path.join(PASTA_UPLOADS, nome)), ext: nome.split(".").pop() ?? "" };
  }
  const caminho = path.join(process.cwd(), "public", path.normalize(url).replace(/^([/\\])+/, ""));
  return { bytes: await fs.readFile(caminho), ext: url.split(".").pop() ?? "" };
}

export function arquivosDoForm(form, campo) {
  return form.getAll(campo).filter((v) => v instanceof File && v.size > 0);
}
