alter table public.perfis
  add column email text,
  add column status_acesso text not null default 'aprovado'
    check (status_acesso in ('pendente', 'aprovado', 'recusado')),
  add column decidido_por uuid references public.perfis (id),
  add column decidido_em timestamptz;

update public.perfis p
   set email = u.email
  from auth.users u
 where u.id = p.id;

create unique index perfis_email_unico
  on public.perfis (lower(email))
  where email is not null;

create index perfis_decidido_por_idx on public.perfis (decidido_por);

create or replace function public.criar_perfil_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, nome, email, ativo, status_acesso)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Usuário'
    ),
    new.email,
    false,
    'pendente'
  );
  return new;
end;
$$;

create or replace function public.sincronizar_email_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.perfis
     set email = new.email
   where id = new.id;
  return new;
end;
$$;

create trigger trg_auth_user_sincronizar_email
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.sincronizar_email_perfil();

alter table public.vendas
  add column valor_caixa numeric(10,2) check (valor_caixa is null or valor_caixa >= 0);

comment on column public.vendas.valor_caixa is
  'Snapshot do valor que a Caixa deve pagar à revenda por esta venda do Gás do Povo; não compõe o total devido pelo cliente. NULL indica venda não elegível ou venda antiga sem snapshot.';

create or replace function public.registrar_venda(
  p_dados jsonb,
  p_usuario_id uuid default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_origem         text    := p_dados->>'origem';
  v_forma          text    := p_dados->>'forma_pagamento';
  v_cliente_id     bigint;
  v_endereco_id    bigint;
  v_obs            text    := nullif(btrim(coalesce(p_dados->>'observacao_entregador', '')), '');
  v_venda_id       bigint;
  v_entrega_id     bigint;
  v_regiao         text;
  v_regiao_id      bigint;
  v_regiao_ativa   boolean;
  v_taxa           numeric(10,2) := 0;
  v_subtotal       numeric(10,2) := 0;
  v_desconto       numeric(10,2) := 0;
  v_bruto          numeric(10,2);
  v_item_sub       numeric(10,2);
  v_preco_caixa    numeric(10,2);
  v_valor_caixa    numeric(10,2) := 0;
  v_tem_p13        boolean := false;
  v_data_venda     date := (now() at time zone 'America/Sao_Paulo')::date;
  r                record;
  v_prod           record;
  v_maquininha_id  bigint;
  v_bandeira_id    bigint;
  v_meio_cartao    record;
begin
  v_cliente_id  := nullif(p_dados->>'cliente_id', '')::bigint;
  v_endereco_id := nullif(p_dados->>'endereco_id', '')::bigint;
  v_maquininha_id := nullif(p_dados->>'maquininha_id', '')::bigint;
  v_bandeira_id   := nullif(p_dados->>'bandeira_id', '')::bigint;

  if v_origem is null or v_origem not in ('atendimento', 'portaria') then
    raise exception 'origem invalida' using errcode = 'UG422';
  end if;

  if v_forma is null
     or v_forma not in ('pix', 'dinheiro', 'cartao_credito', 'cartao_debito', 'gas_do_povo') then
    raise exception 'forma_pagamento invalida' using errcode = 'UG422';
  end if;

  if v_forma in ('cartao_credito', 'cartao_debito') then
    if v_maquininha_id is null or v_bandeira_id is null then
      raise exception 'pagamento com cartao exige maquininha e bandeira' using errcode = 'UG422';
    end if;

    select nome, ativo into v_meio_cartao from public.maquininhas where id = v_maquininha_id;
    if not found then
      raise exception 'maquininha nao encontrada: %', v_maquininha_id using errcode = 'UG404';
    elsif not v_meio_cartao.ativo then
      raise exception 'maquininha inativa: %', v_meio_cartao.nome using errcode = 'UG422';
    end if;

    select nome, ativo into v_meio_cartao from public.bandeiras where id = v_bandeira_id;
    if not found then
      raise exception 'bandeira nao encontrada: %', v_bandeira_id using errcode = 'UG404';
    elsif not v_meio_cartao.ativo then
      raise exception 'bandeira inativa: %', v_meio_cartao.nome using errcode = 'UG422';
    end if;
  elsif v_maquininha_id is not null or v_bandeira_id is not null then
    raise exception 'maquininha e bandeira so valem para pagamento com cartao'
      using errcode = 'UG422';
  end if;

  if jsonb_typeof(p_dados->'itens') is distinct from 'array'
     or jsonb_array_length(p_dados->'itens') = 0 then
    raise exception 'a venda precisa de ao menos um item' using errcode = 'UG422';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_dados->'itens') i
     where (i->>'produto_id') is null
        or coalesce((i->>'quantidade')::int, 0) <= 0
        or coalesce((i->>'desconto')::numeric, 0) < 0
  ) then
    raise exception 'item invalido (produto_id, quantidade > 0 e desconto >= 0)'
      using errcode = 'UG422';
  end if;

  if v_origem = 'atendimento' then
    if v_cliente_id is null or v_endereco_id is null then
      raise exception 'atendimento exige cliente_id e endereco_id' using errcode = 'UG422';
    end if;
  elsif v_endereco_id is not null then
    raise exception 'venda de portaria nao tem endereco de entrega' using errcode = 'UG422';
  end if;

  if v_cliente_id is not null
     and not exists (select 1 from public.clientes where id = v_cliente_id) then
    raise exception 'cliente nao encontrado: %', v_cliente_id using errcode = 'UG404';
  end if;

  if v_endereco_id is not null then
    select e.regiao_id
      into v_regiao_id
      from public.enderecos e
     where e.id = v_endereco_id
       and e.cliente_id = v_cliente_id;
    if not found then
      raise exception 'endereco % nao encontrado para o cliente %',
        v_endereco_id, v_cliente_id using errcode = 'UG404';
    end if;

    if v_regiao_id is not null then
      select rg.nome, coalesce(rg.taxa_entrega, 0), rg.ativo
        into v_regiao, v_taxa, v_regiao_ativa
        from public.regioes rg
       where rg.id = v_regiao_id
       for share;
      if not found then
        raise exception 'regiao do endereco nao encontrada' using errcode = 'UG404';
      elsif not v_regiao_ativa then
        raise exception 'regiao inativa; atualize o endereco do cliente antes da venda'
          using errcode = 'UG422';
      end if;
    end if;
  end if;

  if v_forma = 'gas_do_povo' then
    select pr.valor
      into v_preco_caixa
      from public.precos_gas_do_povo pr
     where pr.vigente_desde <= v_data_venda
     order by pr.vigente_desde desc
     limit 1;
    if not found then
      raise exception 'preco do Gas do Povo nao cadastrado para a data da venda'
        using errcode = 'UG422';
    end if;
  end if;

  insert into public.vendas
    (cliente_id, origem, forma_pagamento, maquininha_id, bandeira_id,
     subtotal, desconto, taxa_entrega, total, valor_caixa, status, usuario_id)
  values
    (v_cliente_id, v_origem, v_forma, v_maquininha_id, v_bandeira_id,
     0, 0, v_taxa, v_taxa, 0, 'concluida', p_usuario_id)
  returning id into v_venda_id;

  for r in
    select (i->>'produto_id')::bigint                    as produto_id,
           sum((i->>'quantidade')::int)                  as quantidade,
           sum(coalesce((i->>'desconto')::numeric, 0))   as desconto
      from jsonb_array_elements(p_dados->'itens') i
     group by 1
     order by 1
  loop
    update public.produtos p
       set estoque_atual = p.estoque_atual - r.quantidade,
           estoque_vazio = p.estoque_vazio
                           + case when p.controla_vazio then r.quantidade else 0 end
     where p.id = r.produto_id
       and p.ativo
       and p.estoque_atual >= r.quantidade
    returning p.nome, p.preco, p.controla_vazio, p.categoria
      into v_prod;

    if not found then
      select p.nome, p.ativo, p.estoque_atual
        into v_prod
        from public.produtos p
       where p.id = r.produto_id;
      if not found then
        raise exception 'produto nao encontrado: %', r.produto_id using errcode = 'UG404';
      elsif not v_prod.ativo then
        raise exception 'produto inativo: %', v_prod.nome using errcode = 'UG422';
      else
        raise exception 'estoque insuficiente de % (disponivel %, pedido %)',
          v_prod.nome, v_prod.estoque_atual, r.quantidade using errcode = 'UG409';
      end if;
    end if;

    v_bruto := v_prod.preco * r.quantidade;
    if r.desconto > v_bruto then
      raise exception 'desconto maior que o valor do item %', v_prod.nome
        using errcode = 'UG422';
    end if;

    v_item_sub := v_bruto - r.desconto;
    if v_forma = 'gas_do_povo'
       and v_prod.categoria = 'gas'
       and v_prod.nome ~* '(^|[^[:alnum:]])P13([^[:alnum:]]|$)' then
      v_item_sub := 0;
      v_tem_p13 := true;
      v_valor_caixa := v_valor_caixa + (v_preco_caixa * r.quantidade);
    end if;

    insert into public.itens_venda
      (venda_id, produto_id, quantidade, preco_unitario, desconto, subtotal)
    values
      (v_venda_id, r.produto_id, r.quantidade, v_prod.preco,
       case when v_item_sub = 0 and v_forma = 'gas_do_povo'
                  and v_prod.categoria = 'gas'
                  and v_prod.nome ~* '(^|[^[:alnum:]])P13([^[:alnum:]]|$)'
            then v_bruto else r.desconto end,
       v_item_sub);

    insert into public.movimentacoes_estoque
      (produto_id, tipo, tipo_estoque, quantidade, origem, venda_id, usuario_id)
    values
      (r.produto_id, 'saida', 'cheio', r.quantidade, 'venda', v_venda_id, p_usuario_id);

    if v_prod.controla_vazio then
      insert into public.movimentacoes_estoque
        (produto_id, tipo, tipo_estoque, quantidade, origem, venda_id, usuario_id)
      values
        (r.produto_id, 'entrada', 'vazio', r.quantidade, 'venda', v_venda_id, p_usuario_id);
    end if;

    v_subtotal := v_subtotal + v_item_sub;
    if not (v_forma = 'gas_do_povo'
            and v_prod.categoria = 'gas'
            and v_prod.nome ~* '(^|[^[:alnum:]])P13([^[:alnum:]]|$)') then
      v_desconto := v_desconto + r.desconto;
    else
      v_desconto := v_desconto + v_bruto;
    end if;
  end loop;

  if v_forma = 'gas_do_povo' and not v_tem_p13 then
    raise exception 'Gás do Povo exige botijao P13' using errcode = 'UG422';
  end if;

  update public.vendas
     set subtotal = v_subtotal,
         desconto = v_desconto,
         taxa_entrega = v_taxa,
         total = v_subtotal + v_taxa,
         valor_caixa = v_valor_caixa
   where id = v_venda_id;

  if v_origem = 'atendimento' then
    insert into public.entregas (venda_id, endereco_id, observacao)
    values (v_venda_id, v_endereco_id, v_obs)
    returning id into v_entrega_id;
  end if;

  return jsonb_build_object(
    'venda', (select to_jsonb(v) from public.vendas v where v.id = v_venda_id),
    'itens', (
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'produto_id',     i.produto_id,
                 'produto_nome',   p.nome,
                 'quantidade',     i.quantidade,
                 'preco_unitario', i.preco_unitario,
                 'desconto',       i.desconto,
                 'subtotal',       i.subtotal)
               order by i.id), '[]'::jsonb)
        from public.itens_venda i
        join public.produtos p on p.id = i.produto_id
       where i.venda_id = v_venda_id
    ),
    'entrega', case
      when v_entrega_id is null then null
      else jsonb_build_object(
             'id', v_entrega_id,
             'status', 'pendente',
             'regiao', v_regiao,
             'entregador_id', null)
    end
  );

exception
  when invalid_text_representation
     or invalid_parameter_value
     or numeric_value_out_of_range
     or datatype_mismatch
     or check_violation then
    raise exception 'dados invalidos: %', sqlerrm using errcode = 'UG422';
end;
$$;

comment on function public.registrar_venda(jsonb, uuid) is
  'Registra venda, itens, estoque e entrega. O Gás do Povo subsidia apenas P13 e grava separadamente o valor da Caixa vigente. Vendas de endereços em regiões inativas são bloqueadas.';

revoke execute on function public.registrar_venda(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.registrar_venda(jsonb, uuid) to service_role;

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
    select v.id as venda_id,
           (v.criado_em at time zone 'America/Sao_Paulo')::date as dia,
           sum(i.quantidade)::bigint as quantidade,
           v.valor_caixa
      from public.vendas v
      join public.itens_venda i on i.venda_id = v.id
      join public.produtos p on p.id = i.produto_id
     where v.forma_pagamento = 'gas_do_povo'
       and v.status <> 'cancelada'
       and p.categoria = 'gas'
       and p.nome ~* '(^|[^[:alnum:]])P13([^[:alnum:]]|$)'
       and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
     group by v.id, v.criado_em, v.valor_caixa
  ),
  com_preco as (
    select r.dia,
           r.quantidade,
           coalesce(
             r.valor_caixa,
             r.quantidade * (
               select pr.valor
                 from public.precos_gas_do_povo pr
                where pr.vigente_desde <= r.dia
                order by pr.vigente_desde desc
                limit 1
             )
           ) as valor
      from recargas r
  )
  select dia,
         sum(quantidade)::bigint,
         coalesce(sum(quantidade) filter (where valor is null), 0)::bigint,
         coalesce(sum(valor), 0)::numeric
    from com_preco
   group by dia
   order by dia;
$$;

comment on function public.gas_do_povo_a_receber(date, date) is
  'Uma linha por dia (fuso de Brasília) com recargas P13 válidas. Usa o snapshot da venda para novos registros e o preço vigente no dia para vendas antigas.';

revoke execute on function public.gas_do_povo_a_receber(date, date)
  from public, anon, authenticated;
grant execute on function public.gas_do_povo_a_receber(date, date) to service_role;
