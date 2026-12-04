# Trio3D · catálogo e painel

Site da Trio3D (impressão 3D personalizada) feito em **HTML, CSS e JavaScript puro**, com:

- **Loja** (`public/index.html`): abertura animada, catálogo em fileiras por categoria (deslizam sozinhas e dá para arrastar), preço "de/por", produtos personalizáveis (o cliente escreve o texto), 3D e realidade aumentada, carrinho com checkout para o WhatsApp, conta pelo celular e pedido de orçamento com imagens.
- **Painel** (`public/admin/`): dashboard financeiro, pedidos (do site ou **lançados à mão**: Instagram, WhatsApp, conhecido, feira), orçamentos, produtos (fotos, 3D, IA), clientes, precificação (várias peças de uma vez, histórico por pessoa), financeiro (lançamentos filtrados por semana ou mês), links de catálogo, usuários e configurações. Pedidos guardam quem lançou, de quem é o cliente e o histórico de alterações.
- **Links de catálogo** (`/l/<código>`): página só com os produtos escolhidos. O pedido feito por ela fica como cliente de quem criou o link. Link fechado volta para o site normal.
- **Backend**: 3 funções da Vercel na pasta `api/`, banco **Neon (Postgres)** e arquivos no **Vercel Blob**.

## Estrutura

```
public/            o site (vai para a Vercel do jeito que está)
  index.html       loja
  link.html        página dos links de catálogo (/l/<código>)
  admin/           painel (index.html), login (entrar.html) e criar senha (acesso.html)
  js/comum/        regras usadas no navegador e no servidor (telefone, preços, financeiro)
  js/ui/           peças de tela (janelas, ícones, 3D, envio de arquivos)
  js/loja/         loja
  js/admin/        painel
  css/site.css     CSS final (gerado, não edite)
  vendor/          bibliotecas: model-viewer (3D/AR), QR code, envio ao Blob
  robots.txt, sitemap.xml, site.webmanifest, ícones, og.jpg, 404.html
api/               funções da Vercel: loja.js, admin.js, envio.js
servidor/          código do servidor usado pelas funções (banco, login, arquivos, IA)
estilos/site.css   fonte do CSS (Tailwind 4) → gera public/css/site.css
banco/schema.sql   tabelas do Postgres
scripts/           dev.mjs (rodar no PC), migrar-banco.mjs, vendor.mjs, gerar-modelos.mjs
```

## Rodar no computador

```bash
npm install
npm run dev          # http://localhost:3200
```

Sem `DATABASE_URL` no `.env.local`, os dados ficam em `dados/banco.json` e as fotos em `dados/uploads`.
Com `DATABASE_URL` e `BLOB_READ_WRITE_TOKEN`, usa o Neon e o Vercel Blob de verdade.

Painel: `http://localhost:3200/admin`.

## Logins do painel

- Cada pessoa entra com **o próprio e-mail e senha**. O dono (Isaac) já vem cadastrado, **sem senha**: no primeiro acesso ele digita só o e-mail, toca em Entrar e cria a senha dele.
- **Só o dono** vê a página **Usuários**: cadastra sócio (nome + e-mail), gera o link de primeiro acesso e manda pelo WhatsApp. O sócio abre o link e cria a senha (o link vale 7 dias e serve uma vez).
- "Esqueci a senha" na tela de entrar avisa só o dono, que gera um link de senha nova em **Usuários**.
- Qualquer um troca a própria senha em **Trocar minha senha** (menu da esquerda).
- As senhas ficam guardadas só como hash (scrypt), nunca em texto.
- O login é assinado com um segredo que o site gera sozinho e guarda no banco (tabela `segredos`). `SESSAO_SEGREDO` é opcional: se existir, é usado no lugar.
- `ADMIN_USUARIO` / `ADMIN_SENHA` continuam funcionando como **entrada de emergência do dono**.

## Variáveis (`.env.local` no PC, "Environment Variables" na Vercel)

| Variável | Para quê |
|---|---|
| `ADMIN_USUARIO`, `ADMIN_SENHA` | entrada de emergência do dono |
| `SESSAO_SEGREDO` | opcional: o site gera um sozinho e guarda no banco |
| `DATABASE_URL` | Neon, endereço **com `-pooler`** (a Vercel preenche sozinha ao conectar o Neon) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (a Vercel preenche sozinha ao conectar o Blob) |
| `MESHY_API_KEY` | opcional: gerar 3D com IA a partir de fotos |

## Publicar (Vercel + Neon + Blob)

1. Na Vercel, no projeto → **Storage**: crie um **Neon** e um **Blob (Public)** e conecte os dois ao projeto. No Blob, marque **"Add a read-write token env var to this connection"** (sem o `BLOB_READ_WRITE_TOKEN` o envio de fotos não funciona). Para criar as tabelas sem usar o PC, rode `banco/schema.sql` no SQL Editor do Neon. (Tabelas novas, como `usuarios` e `links`, são criadas sozinhas pelo site.)
2. Opcional: em **Settings → Environment Variables**, adicione `ADMIN_USUARIO` e `ADMIN_SENHA` (entrada de emergência do dono).
3. No PC: `npx.cmd vercel env pull .env.vercel` (baixa as chaves da Vercel para esse arquivo).
4. Copie seus dados atuais para o Neon e o Blob: `npm.cmd run migrar`.
5. Publique: `npx.cmd vercel --prod`.

Quando tiver o endereço final (ou um domínio próprio), troque `https://trio3d.vercel.app` em `public/index.html`, `public/robots.txt` e `public/sitemap.xml`.

## Regras de cálculo

- **Precificação**: filamento = (preço do rolo ÷ kg) × peso usado · energia = kW × horas × tarifa · depreciação = (valor da impressora ÷ vida útil) × horas × % (ou valor em R$) · falha = (filamento + energia + depreciação) × taxa · custo unitário = custo do lote ÷ peças · consumidor = custo × (1 + margem) · lojista = custo × (1 + margem × % do lojista).
- **Financeiro**: venda conta a partir de “Confirmado” · faturamento = vendas + entradas avulsas · custo = produção + despesas · lucro = faturamento − custo · caixa = lucro − dinheiro tirado para investir.

## Outros comandos

- `npm run css`: gera o CSS final (a Vercel roda isso sozinha no deploy).
- `npm run vendor`: atualiza as bibliotecas em `public/vendor`.
- Efeitos completos num PC com "reduzir animações": no console do navegador, `localStorage["trio3d:movimento-total"]="1"`.

A versão antiga em Next.js ficou guardada em `_versao-next/` (não vai para a Vercel). Pode apagar quando quiser.
