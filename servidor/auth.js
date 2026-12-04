import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { lerCookie } from "./http.js";
import { segredoDoSite } from "./banco.js";

// Login do painel: cada pessoa entra com e-mail e senha (coleção "usuarios").
// - A senha nunca é guardada: só o "hash" scrypt (senhaHash).
// - O cookie leva o id da pessoa, a "versão" da sessão e a validade, assinados com um segredo:
//   SESSAO_SEGREDO (se existir nas variáveis) ou um segredo que o próprio site gera e guarda no banco.
//   Trocar a senha aumenta a versão e derruba as sessões antigas.
// - Convites e "esqueci a senha" usam links de uso único: o banco guarda só o hash do código.

const COOKIE = "trio3d_admin";
const DURACAO_S = 60 * 60 * 24 * 7;

/** Dono (usuário total). Criado sozinho na primeira vez que o painel abre, SEM senha:
 *  no primeiro acesso ele digita o e-mail e cria a própria senha. */
export const DONO_INICIAL = {
  id: "dono",
  nome: "Isaac",
  email: "isaaclimabessa@gmail.com",
  papel: "dono",
  senhaHash: null,
};

const g = globalThis;
const segredoDaVariavel = () => {
  const s = process.env.SESSAO_SEGREDO;
  return s && s.length >= 16 ? s : null;
};

/** Chame no começo de cada função da API: carrega o segredo do banco quando não há SESSAO_SEGREDO. */
export async function prepararSessao() {
  if (segredoDaVariavel() || g.__trio3dSegredo) return;
  g.__trio3dSegredo = await segredoDoSite();
}

function segredo() {
  const s = segredoDaVariavel() ?? g.__trio3dSegredo;
  if (!s) throw new Error("Segredo do login não carregado.");
  return s;
}

const assinatura = (texto) => createHmac("sha256", segredo()).update(texto).digest("base64url");

function iguais(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- Senhas ----------
export function gerarHash(senha) {
  const sal = randomBytes(16);
  const h = scryptSync(String(senha), sal, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$${sal.toString("base64url")}$${h.toString("base64url")}`;
}

export function conferirHash(senha, hash) {
  const [tipo, n, sal, h] = String(hash ?? "").split("$");
  if (tipo !== "scrypt" || !sal || !h) {
    // gasta o mesmo tempo, para não mostrar quem existe
    scryptSync("x", "trio3d", 32, { N: 16384, r: 8, p: 1 });
    return false;
  }
  const calc = scryptSync(String(senha ?? ""), Buffer.from(sal, "base64url"), 32, { N: Number(n) || 16384, r: 8, p: 1 });
  return iguais(calc.toString("base64url"), h);
}

export function validarSenhaNova(senha) {
  const s = String(senha ?? "");
  if (s.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (s.length > 200) return "Senha grande demais.";
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return "Use letras e números na senha.";
  return "";
}

// ---------- Links de uso único (convite e redefinir senha) ----------
export const hashToken = (t) => createHash("sha256").update(String(t)).digest("hex");
export function novoToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

// ---------- Sessão ----------
/** Lê o cookie e devolve { uid, versao } se a assinatura e a validade estiverem certas. */
export function lerSessao(request) {
  const valor = lerCookie(request, COOKIE);
  if (!valor) return null;
  const partes = valor.split(".");
  if (partes.length !== 4) return null;
  const [uid, versao, exp, sig] = partes;
  if (!iguais(sig, assinatura(`${uid}.${versao}.${exp}`))) return null;
  if (!(Number(exp) > Date.now())) return null;
  return { uid, versao: Number(versao) };
}

/** Pessoa logada (ou null), conferindo no banco se ela continua ativa e com a mesma versão de sessão. */
export function usuarioDaSessao(request, banco) {
  const s = lerSessao(request);
  if (!s) return null;
  const u = (banco.usuarios ?? []).find((x) => x.id === s.uid);
  if (!u || !u.ativo || (u.versao ?? 1) !== s.versao) return null;
  return u;
}

const seguro = (request) => new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";

export function cookieSessao(request, usuario) {
  const exp = String(Date.now() + DURACAO_S * 1000);
  const base = `${usuario.id}.${usuario.versao ?? 1}.${exp}`;
  return `${COOKIE}=${base}.${assinatura(base)}; Path=/; Max-Age=${DURACAO_S}; HttpOnly; SameSite=Lax${seguro(request) ? "; Secure" : ""}`;
}

export function cookieSair(request) {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${seguro(request) ? "; Secure" : ""}`;
}

/**
 * Login de emergência do dono: o usuário e a senha antigos (ADMIN_USUARIO / ADMIN_SENHA nas variáveis da Vercel).
 * Serve para o dono entrar se esquecer a própria senha. Sem essas variáveis, não funciona.
 */
export function credenciaisDeEmergencia(usuario, senha) {
  const u = process.env.ADMIN_USUARIO ?? "";
  const s = process.env.ADMIN_SENHA ?? "";
  if (!u || !s) return false;
  const okU = iguais(assinatura(String(usuario ?? "").trim().toLowerCase()), assinatura(u.toLowerCase()));
  const okS = iguais(assinatura(String(senha ?? "")), assinatura(s));
  return okU && okS;
}
