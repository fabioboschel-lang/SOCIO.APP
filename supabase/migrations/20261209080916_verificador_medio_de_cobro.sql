begin;

create schema if not exists passflow_private;
revoke all on schema passflow_private from public;
grant usage on schema passflow_private to authenticated;

create or replace function passflow_private.tiene_medio_de_cobro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public."MercadoPago" where "ID usuario" = (select auth.uid())
  ) or exists (
    select 1 from public."MercadoPagoCheckoutAPI" where socioid = (select auth.uid())
  );
$$;

revoke all on function passflow_private.tiene_medio_de_cobro() from public, anon;
grant execute on function passflow_private.tiene_medio_de_cobro() to authenticated;

create or replace function public.tiene_medio_de_cobro()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select passflow_private.tiene_medio_de_cobro();
$$;

revoke all on function public.tiene_medio_de_cobro() from public, anon;
grant execute on function public.tiene_medio_de_cobro() to authenticated;

commit;
