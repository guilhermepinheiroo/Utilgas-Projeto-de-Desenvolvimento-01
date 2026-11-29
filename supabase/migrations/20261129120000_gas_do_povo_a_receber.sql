create table public.precos_gas_do_povo (
  id            bigint generated always as identity primary key,
  valor         numeric(10,2) not null check (valor > 0),
  vigente_desde date not null unique,
  usuario_id    uuid references public.perfis (id),
  criado_em     timestamptz not null default now()
);

alter table public.precos_gas_do_povo enable row level security;

comment on table public.precos_gas_do_povo is
  'Preço de referência do P13 no Gás do Povo, definido por portaria do governo: é o que a Caixa paga à revenda por recarga, não o preço de venda da revenda. Cada registro vale de vigente_desde até o registro seguinte.';
comment on column public.precos_gas_do_povo.usuario_id is
  'Quem cadastrou ou alterou o preço por último.';

create or replace function public.gas_do_povo_a_receber(p_inicio date, p_fim date)
returns table (
  dia                date,
  recargas           bigint,
  recargas_sem_preco bigint,
  valor_a_receber    numeric
)
language sql
stable
set search_path = ''
as $$
  with recargas as (
    select (v.criado_em at time zone 'America/Sao_Paulo')::date as dia,
           i.quantidade
      from public.vendas v
      join public.itens_venda i on i.venda_id = v.id
      join public.produtos p on p.id = i.produto_id
     where v.forma_pagamento = 'gas_do_povo'
       and v.status <> 'cancelada'
       and p.categoria = 'gas'
       and p.nome ~* '(^|[^[:alnum:]])P13([^[:alnum:]]|$)'
       and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
  ),
  com_preco as (
    select r.dia,
           r.quantidade,
           (select pr.valor
              from public.precos_gas_do_povo pr
             where pr.vigente_desde <= r.dia
             order by pr.vigente_desde desc
             limit 1) as preco
      from recargas r
  )
  select dia,
         sum(quantidade)::bigint,
         coalesce(sum(quantidade) filter (where preco is null), 0)::bigint,
         coalesce(sum(quantidade * preco), 0)::numeric
    from com_preco
   group by dia
   order by dia;
$$;

comment on function public.gas_do_povo_a_receber(date, date) is
  'Uma linha por dia (fuso de Brasília) com recarga do Gás do Povo entre p_inicio e p_fim. Recarga = unidade de P13 (mesma regra da registrar_venda) em venda Gás do Povo não cancelada. valor_a_receber usa o preço de referência vigente no dia; recargas de dias sem preço cadastrado ficam em recargas_sem_preco, fora do valor.';

revoke execute on function public.gas_do_povo_a_receber(date, date)
  from public, anon, authenticated;
grant execute on function public.gas_do_povo_a_receber(date, date) to service_role;
