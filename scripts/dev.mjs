// Servidor para rodar o site no computador, igual ao que a Vercel faz:
// - arquivos de /public (com endereços "limpos": /admin/entrar → /admin/entrar.html)
// - funções de /api (loja, admin, envio)
// - /arquivos/* → fotos enviadas, guardadas em dados/uploads (quando não há Vercel Blob)
// - recompila o CSS (Tailwind) sozinho quando você muda HTML ou JS
//
// Uso: npm run dev            (porta 3200)
//      npm run dev -- --port 4000

import http from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = process.cwd();
const PUBLICO = path.join(RAIZ, "public");
const UPLOADS = path.join(RAIZ, "dados", "uploads");
const i = process.argv.indexOf("--port");
const PORTA = Number(i > -1 ? process.argv[i + 1] : process.env.PORT) || 3200;

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
};

async function existe(arquivo) {
  try {
    return (await fs.stat(arquivo)).isFile();
  } catch {
    return false;
  }
}

/** Acha o arquivo de /public para um endereço, como a Vercel com cleanUrls. */
async function arquivoPublico(rota) {
  const limpo = path.normalize(decodeURIComponent(rota)).replace(/^([/\\])+/, "");
  const base = path.join(PUBLICO, limpo);
  if (!base.startsWith(PUBLICO)) return null;
  for (const c of [base, `${base}.html`, path.join(base, "index.html")]) if (await existe(c)) return c;
  return null;
}

function enviarArquivo(res, arquivo, status = 200) {
  res.writeHead(status, { "Content-Type": TIPOS[path.extname(arquivo).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-cache" });
  createReadStream(arquivo).pipe(res);
}

async function chamarFuncao(nome, req, res) {
  const arquivo = path.join(RAIZ, "api", `${nome}.js`);
  if (!/^[\w-]+$/.test(nome) || !(await existe(arquivo))) {
    res.writeHead(404).end("Função não encontrada");
    return;
  }
  const modulo = await import(`${pathToFileURL(arquivo).href}?v=${(await fs.stat(arquivo)).mtimeMs}`);
  const fn = modulo[req.method];
  if (!fn) {
    res.writeHead(405).end("Método não permitido");
    return;
  }
  const corpo = ["GET", "HEAD"].includes(req.method) ? undefined : await new Promise((ok) => {
    const partes = [];
    req.on("data", (p) => partes.push(p));
    req.on("end", () => ok(Buffer.concat(partes)));
  });
  const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: corpo });
  const resposta = await fn(request);
  const cabecalhos = {};
  resposta.headers.forEach((v, k) => (cabecalhos[k] = v));
  res.writeHead(resposta.status, cabecalhos);
  res.end(Buffer.from(await resposta.arrayBuffer()));
}

const servidor = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://x");
    if (pathname.startsWith("/api/")) return await chamarFuncao(pathname.slice(5).replace(/\/$/, ""), req, res);
    if (pathname.startsWith("/arquivos/")) {
      const nome = path.basename(pathname);
      const arquivo = path.join(UPLOADS, nome);
      if (/^[\w.-]+$/.test(nome) && (await existe(arquivo))) return enviarArquivo(res, arquivo);
      return res.writeHead(404).end();
    }
    // links de catálogo (/l/codigo) abrem a mesma página, como o "rewrites" do vercel.json
    if (/^\/l\/[\w-]+\/?$/.test(pathname)) return enviarArquivo(res, path.join(PUBLICO, "link.html"));
    const arquivo = await arquivoPublico(pathname);
    if (arquivo) return enviarArquivo(res, arquivo);
    return enviarArquivo(res, path.join(PUBLICO, "404.html"), 404);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end("Erro no servidor local");
  }
});

servidor.listen(PORTA, () => {
  console.log(`Trio3D rodando em http://localhost:${PORTA}`);
  console.log(process.env.DATABASE_URL ? "Banco: Postgres (Neon)" : "Banco: arquivo dados/banco.json");
});

// CSS: recompila quando HTML/JS mudam
const css = spawn(process.execPath, [path.join(RAIZ, "node_modules", "@tailwindcss", "cli", "dist", "index.mjs"), "-i", "estilos/site.css", "-o", "public/css/site.css", "--watch=always"], {
  cwd: RAIZ,
  stdio: ["ignore", "ignore", "inherit"],
});
process.on("exit", () => css.kill());
