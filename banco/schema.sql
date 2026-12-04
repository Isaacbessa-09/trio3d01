-- Trio3D · estrutura do banco (Postgres: Neon)
-- Pode rodar quantas vezes quiser (não apaga nada).
-- Só o servidor do site acessa o banco, pela DATABASE_URL.

create table if not exists config (
  id int primary key check (id = 1),
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['categorias','produtos','clientes','pedidos','orcamentos','movimentos','precificacoes','usuarios','links'] loop
    execute format('create table if not exists %I (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now())', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

alter table config enable row level security;

create index if not exists pedidos_criado_em on pedidos (((dados->>'criadoEm')));
create index if not exists pedidos_telefone on pedidos (((dados->>'clienteTelefone')));

-- Visões para consultar fácil no painel do Neon (Tables / SQL Editor)
create or replace view vw_pedidos with (security_invoker = on) as
select
  (dados->>'numero')::int            as numero,
  (dados->>'criadoEm')::timestamptz  as criado_em,
  dados->>'clienteNome'              as cliente,
  dados->>'clienteTelefone'          as telefone,
  dados->>'status'                   as situacao,
  (dados->>'total')::numeric         as total,
  (dados->>'custoTotal')::numeric    as custo,
  id
from pedidos
order by 1 desc;

create or replace view vw_clientes with (security_invoker = on) as
select
  dados->>'nome'                      as nome,
  id                                  as telefone,
  dados->'endereco'->>'cidade'        as cidade,
  dados->'endereco'->>'uf'            as uf,
  (dados->>'criadoEm')::timestamptz   as cliente_desde
from clientes
order by 1;
