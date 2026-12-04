// Painel administrativo: menu, alertas de pedidos/orçamentos novos e troca de páginas (#/pedidos, #/produtos…).

import { $, api, desenhar, html } from "../ui/dom.js";
import { icone } from "../ui/icones.js";
import { moeda, tempoRelativo } from "../comum/formato.js";
import { aoMudarDados, avisar, carregarDados, estado } from "./comum.js";
import { abrirTrocarSenha } from "./minha-conta.js";

const MENU = [
  { id: "painel", rotulo: "Painel", icone: "painel" },
  { id: "pedidos", rotulo: "Pedidos", icone: "pedidos", contador: "pedidos" },
  { id: "orcamentos", rotulo: "Orçamentos", icone: "orcamento", contador: "orcamentos" },
  { id: "produtos", rotulo: "Produtos", icone: "caixa" },
  { id: "clientes", rotulo: "Clientes", icone: "clientes" },
  { id: "precificacao", rotulo: "Precificação", icone: "calculadora" },
  { id: "financeiro", rotulo: "Financeiro", icone: "carteira" },
  { id: "links", rotulo: "Links de catálogo", icone: "link" },
  { id: "usuarios", rotulo: "Usuários", icone: "chave", contador: "pedidosSenha", soDono: true },
  { id: "configuracoes", rotulo: "Configurações", icone: "engrenagem" },
];
const menuVisivel = () => MENU.filter((m) => !m.soDono || estado.eu?.papel === "dono");

const PAGINAS = {
  painel: () => import("./paginas/painel.js"),
  pedidos: () => import("./paginas/pedidos.js"),
  orcamentos: () => import("./paginas/orcamentos.js"),
  produtos: () => import("./paginas/produtos.js"),
  clientes: () => import("./paginas/clientes.js"),
  precificacao: () => import("./paginas/precificacao.js"),
  financeiro: () => import("./paginas/financeiro.js"),
  links: () => import("./paginas/links.js"),
  usuarios: () => import("./paginas/usuarios.js"),
  configuracoes: () => import("./paginas/configuracoes.js"),
};

let novidades = { pedidos: [], orcamentos: [], pedidosSenha: 0 };
let paginaAtual = null;

const marca = () => html`<a href="#/painel" class="flex items-center gap-2.5 px-2">
  <img src="/marca/marca.webp" alt="" width="36" height="35" class="h-9 w-9" />
  <span>
    <span class="block font-display text-sm tracking-[0.06em]"><span class="texto-prata">TRIO</span><span class="texto-azul">3D</span></span>
    <span class="block text-[11px] text-texto-3">Painel</span>
  </span>
</a>`;

const botaoSair = () =>
  html`<button type="button" data-sair class="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm text-texto-2 hover:bg-superficie-2 hover:text-texto">${icone("sair", 18)} Sair</button>`;

/** Quem está logado + trocar a senha. */
const quemSou = () =>
  html`<div class="mb-1 rounded-xl border border-borda bg-superficie px-3 py-2.5">
    <p class="truncate text-sm font-medium">${estado.eu?.nome ?? ""} ${estado.eu?.papel === "dono" ? html`<span class="selo ml-1 border-azul/40 bg-azul/10 text-[10px] text-azul-claro">Dono</span>` : ""}</p>
    <p class="truncate text-xs text-texto-3">${estado.eu?.email ?? ""}</p>
    <button type="button" data-trocar-senha class="mt-1.5 cursor-pointer text-xs font-medium text-azul-claro hover:underline">Trocar minha senha</button>
  </div>`;

function rotaAtual() {
  const [caminho, busca] = location.hash.replace(/^#\/?/, "").split("?");
  const ok = PAGINAS[caminho] && menuVisivel().some((m) => m.id === caminho);
  return { pagina: ok ? caminho : "painel", params: Object.fromEntries(new URLSearchParams(busca ?? "")) };
}

function desenharMenu() {
  const { pagina } = rotaAtual();
  const nav = html`${menuVisivel().map((m) => {
    const ativo = m.id === pagina;
    const c = m.contador ? novidades[m.contador] : 0;
    const qtd = Array.isArray(c) ? c.length : Number(c) || 0;
    return html`<a href="#/${m.id}" ${ativo ? html`aria-current="page"` : ""} class="relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${ativo ? "bg-gradient-to-r from-azul/25 to-azul/5 text-white" : "text-texto-2 hover:bg-superficie-2 hover:text-texto"}">
      ${ativo ? html`<span class="absolute inset-y-2 left-0 w-[3px] rounded-full bg-azul-claro shadow-[0_0_10px_#1f8bff]"></span>` : ""}
      ${icone(m.icone, 19, ativo ? "text-azul-claro" : "")} ${m.rotulo}
      ${qtd ? html`<span class="numeros ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-azul-forte px-1.5 text-[11px] font-bold text-white">${qtd}</span>` : ""}
    </a>`;
  })}`;
  for (const el of document.querySelectorAll("[data-nav]")) desenhar(el, nav);

  const total = novidades.pedidos.length + novidades.orcamentos.length;
  const sino = $("#sino");
  sino.setAttribute("aria-label", `Notificações, ${total} novas`);
  const bolinha = $("#sino-total");
  bolinha.textContent = total;
  bolinha.hidden = total === 0;
  desenhar(
    $("#sino-lista"),
    total === 0
      ? html`<p class="px-4 py-8 text-center text-sm text-texto-3">Nada novo por enquanto.</p>`
      : html`<ul class="max-h-80 divide-y divide-borda overflow-y-auto">
          ${novidades.pedidos.map(
            (p) => html`<li><a href="#/pedidos?abrir=${p.id}" class="flex gap-3 px-4 py-3 hover:bg-superficie">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-azul/15 text-azul-claro">${icone("pedidos", 17)}</span>
              <span class="min-w-0 flex-1 text-sm"><span class="block font-medium">Pedido #${p.numero} · ${moeda(p.total)}</span><span class="block truncate text-xs text-texto-3">${p.nome} · ${tempoRelativo(p.criadoEm)}</span></span>
            </a></li>`,
          )}
          ${novidades.orcamentos.map(
            (o) => html`<li><a href="#/orcamentos?abrir=${o.id}" class="flex gap-3 px-4 py-3 hover:bg-superficie">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-roxo/15 text-roxo">${icone("orcamento", 17)}</span>
              <span class="min-w-0 flex-1 text-sm"><span class="block font-medium">Orçamento #${o.numero}</span><span class="block truncate text-xs text-texto-3">${o.nome} · ${tempoRelativo(o.criadoEm)}</span></span>
            </a></li>`,
          )}
        </ul>`,
  );
}

function desenharCasca() {
  desenhar(
    $("#app"),
    html`
      <aside class="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-borda bg-fundo-2 p-4 lg:flex">
        ${marca()}
        <nav class="mt-6 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" aria-label="Painel" data-nav></nav>
        <div class="space-y-1 border-t border-borda pt-4">
          ${quemSou()}
          <a href="/" target="_blank" class="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm text-texto-2 hover:bg-superficie-2 hover:text-texto">${icone("externo", 18)} Ver catálogo</a>
          ${botaoSair()}
        </div>
      </aside>

      <header class="vidro sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-4 lg:ml-64 lg:px-8">
        <button type="button" class="botao-icone lg:hidden" id="abrir-menu" aria-label="Abrir menu">${icone("menu")}</button>
        <div class="lg:hidden">${marca()}</div>
        <div class="ml-auto flex items-center gap-2">
          <button type="button" id="ativar-alertas" hidden class="botao botao-fantasma hidden text-xs sm:inline-flex">${icone("sino", 16)} Ativar alertas no computador</button>
          <div class="relative">
            <button type="button" id="sino" class="botao-icone relative" aria-expanded="false">
              ${icone("sino")}
              <span id="sino-total" hidden class="numeros absolute right-1.5 top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-erro px-1 text-[10px] font-bold text-white shadow-[0_0_10px_#ff5a6e]">0</span>
            </button>
            <div id="sino-caixa" hidden>
              <div class="fixed inset-0 z-40" data-fechar-sino aria-hidden="true"></div>
              <div class="aviso-entra absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-borda-forte bg-fundo-2 shadow-2xl">
                <p class="border-b border-borda px-4 py-3 text-sm font-semibold">Novidades</p>
                <div id="sino-lista"></div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div id="menu-celular" hidden class="sobreposicao fixed inset-0 z-50 lg:hidden">
        <div class="absolute inset-0 bg-black/70" data-fechar-menu aria-hidden="true"></div>
        <div class="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-borda bg-fundo-2 p-4" style="animation: gaveta-entra 380ms var(--ease-saida) both">
          <div class="flex items-center justify-between">${marca()}<button type="button" class="botao-icone" data-fechar-menu aria-label="Fechar menu">${icone("fechar")}</button></div>
          <nav class="mt-6 flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Painel" data-nav></nav>
          ${quemSou()}
          ${botaoSair()}
        </div>
      </div>

      <main id="conteudo" class="px-4 py-6 lg:ml-64 lg:px-8 lg:py-8"></main>`,
  );

  const caixaSino = $("#sino-caixa");
  $("#sino").addEventListener("click", () => {
    caixaSino.hidden = !caixaSino.hidden;
    $("#sino").setAttribute("aria-expanded", String(!caixaSino.hidden));
  });
  caixaSino.addEventListener("click", (e) => {
    if (e.target.closest("[data-fechar-sino], a")) caixaSino.hidden = true;
  });
  const menu = $("#menu-celular");
  $("#abrir-menu").addEventListener("click", () => (menu.hidden = false));
  menu.addEventListener("click", (e) => {
    if (e.target.closest("[data-fechar-menu], a")) menu.hidden = true;
  });
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-trocar-senha]")) {
      menu.hidden = true;
      return abrirTrocarSenha();
    }
    if (!e.target.closest("[data-sair]")) return;
    await api("/api/admin", { acao: "sair" }).catch(() => {});
    location.replace("/admin/entrar");
  });

  // alertas do sistema (notificação do Windows/celular)
  const alertas = $("#ativar-alertas");
  if ("Notification" in window && Notification.permission === "default") {
    alertas.hidden = false;
    alertas.addEventListener("click", async () => {
      await Notification.requestPermission();
      alertas.hidden = true;
    });
  }
}

async function mostrarPagina() {
  const { pagina, params } = rotaAtual();
  paginaAtual?.destruir?.();
  const modulo = await PAGINAS[pagina]();
  if (rotaAtual().pagina !== pagina) return; // trocou de página enquanto carregava
  // área nova a cada página: os cliques da página anterior não ficam pendurados
  const antigo = $("#conteudo");
  const conteudo = antigo.cloneNode(false);
  antigo.replaceWith(conteudo);
  paginaAtual = modulo.montar(conteudo, params) ?? {};
  const item = MENU.find((m) => m.id === pagina);
  document.title = `${item.rotulo} · Painel Trio3D`;
  desenharMenu();
  window.scrollTo(0, 0);
}

// ---------- Alertas de pedidos e orçamentos novos (a cada 10 s) ----------
function bip() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.16);
      o.stop(ctx.currentTime + i * 0.16 + 0.32);
    });
  } catch {
    /* navegador sem áudio */
  }
}

let conhecidos = null;
async function consultarNovidades() {
  try {
    const n = await api("/api/admin?acao=novidades");
    const ids = [...n.pedidos.map((p) => p.id), ...n.orcamentos.map((o) => o.id)];
    if (conhecidos) {
      const novosPed = n.pedidos.filter((p) => !conhecidos.has(p.id));
      const novosOrc = n.orcamentos.filter((o) => !conhecidos.has(o.id));
      const notificar = (titulo, corpo) => {
        if ("Notification" in window && Notification.permission === "granted") new Notification(titulo, { body: corpo, icon: "/icon-192.png" });
      };
      for (const p of novosPed) {
        avisar(`Novo pedido #${p.numero} de ${p.nome} · ${moeda(p.total)}`, "info", `#/pedidos?abrir=${p.id}`);
        notificar(`Novo pedido #${p.numero}`, `${p.nome} · ${moeda(p.total)}`);
      }
      for (const o of novosOrc) {
        avisar(`Novo orçamento #${o.numero} de ${o.nome}`, "info", `#/orcamentos?abrir=${o.id}`);
        notificar(`Novo orçamento #${o.numero}`, `${o.nome}: ${o.descricao}`);
      }
      if (novosPed.length || novosOrc.length) {
        bip();
        carregarDados();
      }
    }
    conhecidos = new Set(ids);
    novidades = n;
    desenharMenu();
  } catch (e) {
    if (e.status === 401) location.replace("/admin/entrar");
    /* sem internet: tenta de novo */
  }
}

// ---------- Início ----------
async function iniciar() {
  try {
    await carregarDados();
  } catch (e) {
    if (e.status === 401) return;
    desenhar($("#app"), html`<div class="grid min-h-dvh place-items-center p-6 text-center"><div><p class="font-semibold">Não consegui carregar o painel.</p><p class="mt-1 text-sm text-texto-2">${e.status === 500 ? `O servidor respondeu: "${e.message}" Confira na Vercel se o banco (Neon) está conectado a este projeto.` : "Confira a internet e atualize a página."}</p><a class="botao botao-secundario mt-5" href="/admin">Tentar de novo</a></div></div>`);
    return;
  }
  desenharCasca();
  await mostrarPagina();
  window.addEventListener("hashchange", mostrarPagina);
  aoMudarDados(() => {
    paginaAtual?.atualizar?.();
    // pedidos vistos/alterados mudam os contadores do menu
    consultarNovidades();
  });
  consultarNovidades();
  setInterval(consultarNovidades, 10000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && consultarNovidades());
}

iniciar();
