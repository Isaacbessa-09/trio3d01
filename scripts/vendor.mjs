// Copia/empacota as bibliotecas de terceiros usadas no navegador para public/vendor.
// Rode só quando atualizar alguma delas: npm run vendor
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

mkdirSync("public/vendor", { recursive: true });

// 3D e realidade aumentada (Google model-viewer, já vem num arquivo só)
copyFileSync("node_modules/@google/model-viewer/dist/model-viewer.min.js", "public/vendor/model-viewer.min.js");

// QR code para abrir o produto no celular
writeFileSync("scripts/.entrada-qr.mjs", 'export { toString } from "qrcode/lib/browser.js";\n');
await build({ entryPoints: ["scripts/.entrada-qr.mjs"], bundle: true, format: "esm", minify: true, outfile: "public/vendor/qrcode.js", platform: "browser" });

// Envio direto do navegador para o Vercel Blob (painel)
writeFileSync("scripts/.entrada-blob.mjs", 'export { upload } from "@vercel/blob/client";\n');
await build({ entryPoints: ["scripts/.entrada-blob.mjs"], bundle: true, format: "esm", minify: true, outfile: "public/vendor/blob-client.js", platform: "browser", define: { "process.env.NODE_ENV": '"production"' } });

console.log("Bibliotecas copiadas para public/vendor.");
