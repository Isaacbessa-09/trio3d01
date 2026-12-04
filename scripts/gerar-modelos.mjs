// Gera os modelos 3D (.glb) dos produtos de exemplo, em metros (tamanho real para AR).
// Uso: node scripts/gerar-modelos.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const SAIDA = path.join(process.cwd(), "public", "modelos");
mkdirSync(SAIDA, { recursive: true });

// ---------- Geometria ----------
function malha() {
  return { p: [], i: [] };
}
function addV(m, x, y, z) {
  m.p.push(x, y, z);
  return m.p.length / 3 - 1;
}
function tri(m, a, b, c) {
  m.i.push(a, b, c);
}
function quad(m, a, b, c, d) {
  m.i.push(a, b, c, a, c, d);
}
function juntar(...ms) {
  const r = malha();
  for (const m of ms) {
    const off = r.p.length / 3;
    r.p.push(...m.p);
    r.i.push(...m.i.map((x) => x + off));
  }
  return r;
}
function transformar(m, { tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  const r = malha();
  r.i = [...m.i];
  for (let k = 0; k < m.p.length; k += 3) {
    let [x, y, z] = [m.p[k] * s, m.p[k + 1] * s, m.p[k + 2] * s];
    // rotação X
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    // rotação Y
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    // rotação Z
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    r.p.push(x + tx, y + ty, z + tz);
  }
  return r;
}

/** Fator de raio para um polígono regular de n lados (1 nos vértices). */
function poligono(n, giro = 0) {
  return (t) => {
    const setor = (2 * Math.PI) / n;
    const a = (((t - giro) % setor) + setor) % setor;
    return Math.cos(Math.PI / n) / Math.cos(a - setor / 2);
  };
}

/**
 * Revolução de um perfil 2D [[r, y], ...] em torno do eixo Y.
 * radial(t, y) multiplica o raio, torcao(y) gira a seção.
 */
function revolver(perfil, segs, radial = () => 1, torcao = () => 0) {
  const m = malha();
  const linhas = perfil.map(([r, y]) => {
    const anel = [];
    for (let s = 0; s < segs; s++) {
      const t = (s / segs) * Math.PI * 2;
      const tt = t + torcao(y);
      const rr = r * radial(t, y);
      anel.push(addV(m, Math.cos(tt) * rr, y, Math.sin(tt) * rr));
    }
    return anel;
  });
  for (let j = 0; j < linhas.length - 1; j++) {
    for (let s = 0; s < segs; s++) {
      const s2 = (s + 1) % segs;
      quad(m, linhas[j][s], linhas[j + 1][s], linhas[j + 1][s2], linhas[j][s2]);
    }
  }
  return m;
}

/** Perfil de recipiente com parede e fundo: raio externo em função da altura. */
function perfilRecipiente(raioExt, altura, parede, fundo, passos = 40) {
  const ext = [];
  const int = [];
  for (let k = 0; k <= passos; k++) {
    const y = (k / passos) * altura;
    ext.push([raioExt(y / altura), y]);
  }
  for (let k = passos; k >= 0; k--) {
    const y = fundo + (k / passos) * (altura - fundo);
    int.push([Math.max(0.0005, raioExt(y / altura) - parede), y]);
  }
  return [[0.0001, 0], ...ext, ...int, [0.0001, fundo]];
}

function caixa(lx, ly, lz) {
  const m = malha();
  const [x, y, z] = [lx / 2, ly / 2, lz / 2];
  const faces = [
    [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],
    [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]],
    [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]],
    [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]],
    [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]],
    [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]],
  ];
  for (const f of faces) {
    const ids = f.map((v) => addV(m, ...v));
    quad(m, ...ids);
  }
  return m;
}

/** Extrusão de anel (contorno externo + furo com mesma quantidade de pontos). */
function extrudarAnel(externo, interno, altura) {
  const m = malha();
  const n = externo.length;
  const camada = (pts, y) => pts.map(([x, z]) => addV(m, x, y, z));
  const eb = camada(externo, 0), et = camada(externo, altura);
  const ib = camada(interno, 0), it = camada(interno, altura);
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    quad(m, eb[k], et[k], et[k2], eb[k2]); // parede externa
    quad(m, ib[k2], it[k2], it[k], ib[k]); // parede interna
    quad(m, et[k], it[k], it[k2], et[k2]); // tampa
    quad(m, eb[k2], ib[k2], ib[k], eb[k]); // fundo
  }
  return m;
}

/** Extrusão de forma convexa/estrelada (leque a partir do centro). */
function extrudarLeque(contorno, altura) {
  const m = malha();
  const n = contorno.length;
  const cb = addV(m, 0, 0, 0), ct = addV(m, 0, altura, 0);
  const b = contorno.map(([x, z]) => addV(m, x, 0, z));
  const t = contorno.map(([x, z]) => addV(m, x, altura, z));
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    quad(m, b[k], t[k], t[k2], b[k2]);
    tri(m, ct, t[k2], t[k]);
    tri(m, cb, b[k], b[k2]);
  }
  return m;
}

function circulo(r, n, fn = () => 1) {
  return Array.from({ length: n }, (_, k) => {
    const t = (k / n) * Math.PI * 2;
    return [Math.cos(t) * r * fn(t), Math.sin(t) * r * fn(t)];
  });
}

function toro(R, r, segs = 64, lados = 24) {
  const m = malha();
  const g = [];
  for (let a = 0; a < segs; a++) {
    const u = (a / segs) * Math.PI * 2;
    g.push([]);
    for (let b = 0; b < lados; b++) {
      const v = (b / lados) * Math.PI * 2;
      g[a].push(addV(m, (R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)));
    }
  }
  for (let a = 0; a < segs; a++)
    for (let b = 0; b < lados; b++) quad(m, g[a][b], g[a][(b + 1) % lados], g[(a + 1) % segs][(b + 1) % lados], g[(a + 1) % segs][b]);
  return m;
}

/** Tubo ao longo de uma curva fechada (transporte paralelo). */
function tubo(curva, raio, segs = 400, lados = 20) {
  const pts = Array.from({ length: segs }, (_, k) => curva((k / segs) * Math.PI * 2));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = (a) => {
    const l = Math.hypot(...a) || 1;
    return a.map((x) => x / l);
  };
  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tang = pts.map((p, k) => norm(sub(pts[(k + 1) % segs], pts[(k - 1 + segs) % segs])));
  let nrm = norm(cruz(tang[0], [0, 1, 0.3]));
  const m = malha();
  const g = [];
  for (let k = 0; k < segs; k++) {
    const t = tang[k];
    const d = nrm[0] * t[0] + nrm[1] * t[1] + nrm[2] * t[2];
    nrm = norm([nrm[0] - d * t[0], nrm[1] - d * t[1], nrm[2] - d * t[2]]);
    const bi = cruz(t, nrm);
    g.push([]);
    for (let l = 0; l < lados; l++) {
      const v = (l / lados) * Math.PI * 2;
      const c = Math.cos(v) * raio, s = Math.sin(v) * raio;
      g[k].push(addV(m, pts[k][0] + nrm[0] * c + bi[0] * s, pts[k][1] + nrm[1] * c + bi[1] * s, pts[k][2] + nrm[2] * c + bi[2] * s));
    }
  }
  for (let k = 0; k < segs; k++)
    for (let l = 0; l < lados; l++) quad(m, g[k][l], g[(k + 1) % segs][l], g[(k + 1) % segs][(l + 1) % lados], g[k][(l + 1) % lados]);
  return m;
}

function icosaedro(r) {
  const f = (1 + Math.sqrt(5)) / 2;
  const v = [
    [-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f],
    [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1],
  ].map((p) => {
    const l = Math.hypot(...p);
    return p.map((x) => (x / l) * r);
  });
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const m = malha();
  for (const [a, b, c] of faces) tri(m, addV(m, ...v[a]), addV(m, ...v[b]), addV(m, ...v[c]));
  return m;
}

// ---------- Normais ----------
function normaisSuaves(m) {
  const n = new Float32Array(m.p.length);
  for (let k = 0; k < m.i.length; k += 3) {
    const [a, b, c] = [m.i[k] * 3, m.i[k + 1] * 3, m.i[k + 2] * 3];
    const u = [m.p[b] - m.p[a], m.p[b + 1] - m.p[a + 1], m.p[b + 2] - m.p[a + 2]];
    const v = [m.p[c] - m.p[a], m.p[c + 1] - m.p[a + 1], m.p[c + 2] - m.p[a + 2]];
    const cx = u[1] * v[2] - u[2] * v[1], cy = u[2] * v[0] - u[0] * v[2], cz = u[0] * v[1] - u[1] * v[0];
    for (const x of [a, b, c]) {
      n[x] += cx;
      n[x + 1] += cy;
      n[x + 2] += cz;
    }
  }
  for (let k = 0; k < n.length; k += 3) {
    const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1;
    n[k] /= l;
    n[k + 1] /= l;
    n[k + 2] /= l;
  }
  return n;
}
/** Desindexa para sombreamento chapado (faces retas). */
function chapar(m) {
  const r = malha();
  for (let k = 0; k < m.i.length; k++) {
    const x = m.i[k] * 3;
    r.p.push(m.p[x], m.p[x + 1], m.p[x + 2]);
    r.i.push(k);
  }
  return r;
}

// ---------- Escrita GLB ----------
function escreverGlb(nome, partes) {
  const buffers = [];
  let deslocamento = 0;
  const json = {
    asset: { version: "2.0", generator: "Trio3D gerador" },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  };
  const addView = (arr, alvo) => {
    const bytes = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    json.bufferViews.push({ buffer: 0, byteOffset: deslocamento, byteLength: bytes.length, target: alvo });
    buffers.push(bytes, Buffer.alloc(pad));
    deslocamento += bytes.length + pad;
    return json.bufferViews.length - 1;
  };

  // Centraliza no chão (y mínimo = 0) e no eixo XZ
  const todas = partes.flatMap((p) => p.malha.p);
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < todas.length; k += 3)
    for (let e = 0; e < 3; e++) {
      mn[e] = Math.min(mn[e], todas[k + e]);
      mx[e] = Math.max(mx[e], todas[k + e]);
    }
  const off = [-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2];

  for (const parte of partes) {
    let m = parte.malha;
    if (parte.chapado) m = chapar(m);
    const pos = new Float32Array(m.p.length);
    for (let k = 0; k < m.p.length; k += 3) for (let e = 0; e < 3; e++) pos[k + e] = m.p[k + e] + off[e];
    const nor = normaisSuaves(m);
    const idx = new Uint32Array(m.i);
    const pmn = [Infinity, Infinity, Infinity], pmx = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < pos.length; k += 3)
      for (let e = 0; e < 3; e++) {
        pmn[e] = Math.min(pmn[e], pos[k + e]);
        pmx[e] = Math.max(pmx[e], pos[k + e]);
      }
    const vp = addView(pos, 34962);
    json.accessors.push({ bufferView: vp, componentType: 5126, count: pos.length / 3, type: "VEC3", min: pmn, max: pmx });
    const ap = json.accessors.length - 1;
    const vn = addView(nor, 34962);
    json.accessors.push({ bufferView: vn, componentType: 5126, count: nor.length / 3, type: "VEC3" });
    const an = json.accessors.length - 1;
    const vi = addView(idx, 34963);
    json.accessors.push({ bufferView: vi, componentType: 5125, count: idx.length, type: "SCALAR" });
    const ai = json.accessors.length - 1;
    json.materials.push({
      name: parte.nome ?? "material",
      pbrMetallicRoughness: { baseColorFactor: [...parte.cor, 1], metallicFactor: parte.metal ?? 0, roughnessFactor: parte.rugosidade ?? 0.5 },
      doubleSided: true,
    });
    json.meshes.push({ primitives: [{ attributes: { POSITION: ap, NORMAL: an }, indices: ai, material: json.materials.length - 1 }] });
    json.nodes.push({ mesh: json.meshes.length - 1, name: parte.nome ?? "parte" });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }

  const bin = Buffer.concat(buffers);
  json.buffers[0].byteLength = bin.length;
  let jsonBuf = Buffer.from(JSON.stringify(json));
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const cab = Buffer.alloc(12);
  cab.writeUInt32LE(0x46546c67, 0);
  cab.writeUInt32LE(2, 4);
  cab.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
  const cj = Buffer.alloc(8);
  cj.writeUInt32LE(jsonBuf.length, 0);
  cj.writeUInt32LE(0x4e4f534a, 4);
  const cb = Buffer.alloc(8);
  cb.writeUInt32LE(bin.length, 0);
  cb.writeUInt32LE(0x004e4942, 4);
  writeFileSync(path.join(SAIDA, `${nome}.glb`), Buffer.concat([cab, cj, jsonBuf, cb, bin]));
  console.log(`✓ ${nome}.glb  (${((mx[0] - mn[0]) * 100).toFixed(1)} × ${((mx[1] - mn[1]) * 100).toFixed(1)} × ${((mx[2] - mn[2]) * 100).toFixed(1)} cm)`);
}

// ---------- Cores ----------
const AZUL_SEDA = { cor: [0.05, 0.36, 0.95], metal: 0.55, rugosidade: 0.28 };
const PRATA = { cor: [0.82, 0.84, 0.88], metal: 0.9, rugosidade: 0.25 };
const BRANCO = { cor: [0.93, 0.93, 0.95], metal: 0, rugosidade: 0.55 };
const PRETO = { cor: [0.06, 0.07, 0.09], metal: 0.1, rugosidade: 0.45 };
const AZUL = { cor: [0.08, 0.45, 1.0], metal: 0.1, rugosidade: 0.4 };
const CINZA = { cor: [0.42, 0.45, 0.5], metal: 0.05, rugosidade: 0.5 };

// ---------- Produtos ----------
// Vaso Espiral: hexágono torcido 120°
{
  const h = 0.22;
  const perfil = perfilRecipiente((t) => 0.05 + 0.012 * Math.sin(t * Math.PI) - 0.008 * t, h, 0.002, 0.004, 80);
  escreverGlb("vaso-espiral", [
    { malha: revolver(perfil, 6 * 12, poligono(6), (y) => (y / h) * ((2 * Math.PI) / 3)), ...AZUL_SEDA, nome: "vaso" },
  ]);
}

// Luminária Onda
{
  const h = 0.2;
  const cupula = perfilRecipiente((t) => 0.085 - 0.03 * t * t, h, 0.0016, 0.0016, 60).filter((_, k, a) => k > 0 && k < a.length - 1);
  const ondas = revolver(cupula.map(([r, y]) => [r, y + 0.04]), 144, (t) => 1 + 0.06 * Math.sin(t * 12));
  const base = revolver(perfilRecipiente(() => 0.05, 0.04, 0.05, 0.04, 2), 64);
  const soquete = revolver(perfilRecipiente(() => 0.018, 0.035, 0.018, 0.035, 2).map(([r, y]) => [r, y + 0.04]), 32);
  escreverGlb("luminaria-onda", [
    { malha: ondas, ...BRANCO, nome: "cupula" },
    { malha: base, ...PRETO, nome: "base" },
    { malha: soquete, ...PRATA, nome: "soquete" },
  ]);
}

// Cachepô facetado (octógono low-poly)
{
  const perfil = [[0.0001, 0], [0.045, 0], [0.062, 0.05], [0.065, 0.11], [0.058, 0.11], [0.055, 0.052], [0.04, 0.006], [0.0001, 0.006]];
  escreverGlb("cachepo-facetado", [{ malha: revolver(perfil, 8, () => 1, (y) => (y > 0.05 ? Math.PI / 8 : 0)), ...BRANCO, chapado: true, nome: "cachepo" }]);
}

// Porta-canetas colmeia
{
  const tuboHex = (altura) => revolver(perfilRecipiente(() => 0.03, altura, 0.002, 0.003, 2), 6 * 8, poligono(6));
  const d = 0.03 * Math.sqrt(3) + 0.001;
  escreverGlb("porta-canetas-colmeia", [
    { malha: tuboHex(0.12), ...PRETO, nome: "alto" },
    { malha: transformar(tuboHex(0.095), { tx: d * Math.cos(Math.PI / 6), tz: d * Math.sin(Math.PI / 6) }), ...AZUL, nome: "medio" },
    { malha: transformar(tuboHex(0.07), { tx: d * Math.cos(-Math.PI / 6), tz: d * Math.sin(-Math.PI / 6) }), ...PRATA, nome: "baixo" },
  ]);
}

// Suporte de celular
{
  const base = transformar(caixa(0.08, 0.008, 0.09), { ty: 0.004 });
  const encosto = transformar(caixa(0.08, 0.11, 0.008), { rx: -0.45, ty: 0.055, tz: -0.012 });
  const apoio = transformar(caixa(0.08, 0.018, 0.008), { ty: 0.017, tz: 0.038 });
  const pe = transformar(caixa(0.06, 0.006, 0.07), { ty: 0.003, tz: -0.01 });
  escreverGlb("suporte-celular", [{ malha: juntar(base, encosto, apoio, pe), ...PRETO, chapado: true, nome: "suporte" }]);
}

// Organizador hex modular
{
  escreverGlb("organizador-hex", [
    { malha: revolver(perfilRecipiente(() => 0.05, 0.06, 0.0025, 0.003, 2), 6 * 8, poligono(6)), ...CINZA, nome: "modulo" },
  ]);
}

// Porta-copos hexagonal (suporte + 4 bolachas)
{
  const bolacha = (y) => transformar(revolver([[0.0001, 0], [0.047, 0], [0.047, 0.006], [0.0001, 0.006]], 48, poligono(6)), { ty: y });
  const suporte = revolver(perfilRecipiente(() => 0.051, 0.03, 0.003, 0.003, 2), 48, poligono(6));
  escreverGlb("porta-copos", [
    { malha: suporte, ...PRETO, nome: "suporte" },
    { malha: juntar(bolacha(0.003), bolacha(0.0095), bolacha(0.016), bolacha(0.0225)), ...AZUL, nome: "bolachas" },
  ]);
}

// Escultura nó infinito (nó toroidal 2,3)
{
  const R = 0.042, r = 0.018;
  const no = tubo((t) => [(R + r * Math.cos(3 * t)) * Math.cos(2 * t), (R + r * Math.cos(3 * t)) * Math.sin(2 * t) + 0.07, r * Math.sin(3 * t) * 1.6], 0.011, 480, 24);
  const base = revolver([[0.0001, 0], [0.032, 0], [0.03, 0.008], [0.0001, 0.008]], 64);
  escreverGlb("no-infinito", [
    { malha: transformar(no, { ty: 0.006 }), ...PRATA, nome: "no" },
    { malha: base, ...PRETO, nome: "base" },
  ]);
}

// Dado D20
escreverGlb("dado-d20", [{ malha: icosaedro(0.04), ...AZUL, chapado: true, nome: "d20" }]);

// Engrenagem
{
  const dentes = 24;
  const ext = circulo(0.03, dentes * 8, (t) => {
    const fase = ((t / (Math.PI * 2)) * dentes) % 1;
    return fase < 0.4 ? 1 : fase < 0.5 ? 1 - (fase - 0.4) * 1.1 : fase < 0.9 ? 0.89 : 0.89 + (fase - 0.9) * 1.1;
  });
  const furo = circulo(0.006, dentes * 8, (t) => (Math.abs(Math.sin(t)) > 0.97 ? 0.85 : 1));
  escreverGlb("engrenagem", [{ malha: extrudarAnel(ext, furo, 0.01), ...PRETO, nome: "engrenagem" }]);
}

// Chaveiro
{
  const arred = (w, h, rr, n = 10) => {
    const pts = [];
    const cantos = [[w / 2 - rr, h / 2 - rr, 0], [-w / 2 + rr, h / 2 - rr, Math.PI / 2], [-w / 2 + rr, -h / 2 + rr, Math.PI], [w / 2 - rr, -h / 2 + rr, (3 * Math.PI) / 2]];
    for (const [cx, cz, a0] of cantos) for (let k = 0; k <= n; k++) {
      const a = a0 + (k / n) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]);
    }
    return pts;
  };
  const placa = extrudarLeque(arred(0.06, 0.04, 0.008), 0.004);
  const moldura = transformar(extrudarAnel(arred(0.06, 0.04, 0.008), arred(0.052, 0.032, 0.005), 0.002), { ty: 0.004 });
  const argola = transformar(toro(0.009, 0.0016, 48, 12), { tx: -0.037 });
  const losango = transformar(extrudarLeque(circulo(0.008, 4), 0.002), { ty: 0.004, tx: 0.012 });
  escreverGlb("chaveiro", [
    { malha: placa, ...AZUL, nome: "placa" },
    { malha: juntar(moldura, losango), ...PRATA, nome: "relevo" },
    { malha: transformar(argola, { ty: 0.002 }), ...PRATA, nome: "argola" },
  ]);
}
