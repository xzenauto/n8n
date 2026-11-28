-- LaBarranca188 · cuentas familiares
-- Ya aplicado en el proyecto Supabase "Apps Xzen" (migración lb188_esquema_inicial).
-- Se guarda aquí como referencia.

create table public.lb188_perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  usuario text not null unique,
  nombre text not null,
  pareja char(1) not null check (pareja in ('A','B')),
  created_at timestamptz not null default now()
);
comment on table public.lb188_perfiles is 'LaBarranca188 · los 4 usuarios y su pareja (A o B).';

create table public.lb188_cuentas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  clase text not null default 'banco' check (clase in ('efectivo','banco','tarjeta','ahorro','otra')),
  es_conjunta boolean not null default false,
  dueno_id uuid references public.lb188_perfiles(id) on delete cascade,
  pareja char(1) not null check (pareja in ('A','B')),
  visibilidad text not null default 'compartido' check (visibilidad in ('privado','compartido')),
  saldo_inicial numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  constraint lb188_cuenta_dueno check (
    (es_conjunta and dueno_id is null and visibilidad = 'compartido')
    or (not es_conjunta and dueno_id is not null))
);
comment on table public.lb188_cuentas is 'LaBarranca188 · cuentas individuales (con dueño) o conjuntas de la pareja.';

create table public.lb188_movimientos (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.lb188_cuentas(id) on delete cascade,
  usuario_id uuid not null default auth.uid() references public.lb188_perfiles(id) on delete cascade,
  tipo text not null check (tipo in ('ingreso','gasto')),
  monto numeric(14,2) not null check (monto > 0),
  categoria text not null default 'Otros',
  descripcion text,
  fecha date not null default current_date,
  visibilidad text not null default 'compartido' check (visibilidad in ('privado','compartido')),
  created_at timestamptz not null default now()
);
comment on table public.lb188_movimientos is 'LaBarranca188 · ingresos y gastos. Privado = solo quien lo registró; compartido = también su pareja.';
create index lb188_mov_cuenta_idx on public.lb188_movimientos(cuenta_id);
create index lb188_mov_usuario_fecha_idx on public.lb188_movimientos(usuario_id, fecha);

-- Helpers (security definer para evitar recursión de RLS)
create or replace function public.lb188_mi_pareja() returns char(1)
language sql stable security definer set search_path = '' as $$
  select pareja from public.lb188_perfiles where id = auth.uid()
$$;

create or replace function public.lb188_puedo_ver_cuenta(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lb188_cuentas k
    where k.id = c
      and k.pareja = public.lb188_mi_pareja()
      and (k.es_conjunta or k.dueno_id = auth.uid() or k.visibilidad = 'compartido'))
$$;

create or replace function public.lb188_puedo_escribir_cuenta(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lb188_cuentas k
    where k.id = c
      and k.pareja = public.lb188_mi_pareja()
      and (k.es_conjunta or k.dueno_id = auth.uid()))
$$;

-- Movimientos en cuenta conjunta siempre compartidos; en cuenta privada siempre privados
create or replace function public.lb188_mov_normaliza() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k record;
begin
  select es_conjunta, visibilidad into k from public.lb188_cuentas where id = new.cuenta_id;
  if k.es_conjunta then new.visibilidad := 'compartido';
  elsif k.visibilidad = 'privado' then new.visibilidad := 'privado';
  end if;
  return new;
end $$;
create trigger lb188_mov_normaliza before insert or update on public.lb188_movimientos
  for each row execute function public.lb188_mov_normaliza();

revoke all on function public.lb188_mi_pareja() from public, anon;
revoke all on function public.lb188_puedo_ver_cuenta(uuid) from public, anon;
revoke all on function public.lb188_puedo_escribir_cuenta(uuid) from public, anon;
revoke all on function public.lb188_mov_normaliza() from public, anon, authenticated;
grant execute on function public.lb188_mi_pareja() to authenticated;
grant execute on function public.lb188_puedo_ver_cuenta(uuid) to authenticated;
grant execute on function public.lb188_puedo_escribir_cuenta(uuid) to authenticated;

alter table public.lb188_perfiles enable row level security;
alter table public.lb188_cuentas enable row level security;
alter table public.lb188_movimientos enable row level security;
revoke all on public.lb188_perfiles, public.lb188_cuentas, public.lb188_movimientos from anon;

-- Perfiles: me veo a mí y a mi pareja
create policy lb188_perfiles_ver on public.lb188_perfiles for select to authenticated
  using (pareja = public.lb188_mi_pareja());

-- Cuentas
create policy lb188_cuentas_ver on public.lb188_cuentas for select to authenticated
  using (pareja = public.lb188_mi_pareja()
         and (es_conjunta or dueno_id = (select auth.uid()) or visibilidad = 'compartido'));
create policy lb188_cuentas_crear on public.lb188_cuentas for insert to authenticated
  with check (pareja = public.lb188_mi_pareja()
              and ((es_conjunta and dueno_id is null) or dueno_id = (select auth.uid())));
create policy lb188_cuentas_editar on public.lb188_cuentas for update to authenticated
  using (pareja = public.lb188_mi_pareja() and (es_conjunta or dueno_id = (select auth.uid())))
  with check (pareja = public.lb188_mi_pareja()
              and ((es_conjunta and dueno_id is null) or dueno_id = (select auth.uid())));
create policy lb188_cuentas_borrar on public.lb188_cuentas for delete to authenticated
  using (pareja = public.lb188_mi_pareja() and (es_conjunta or dueno_id = (select auth.uid())));

-- Movimientos
create policy lb188_mov_ver on public.lb188_movimientos for select to authenticated
  using (usuario_id = (select auth.uid())
         or (visibilidad = 'compartido' and public.lb188_puedo_ver_cuenta(cuenta_id)));
create policy lb188_mov_crear on public.lb188_movimientos for insert to authenticated
  with check (usuario_id = (select auth.uid()) and public.lb188_puedo_escribir_cuenta(cuenta_id));
create policy lb188_mov_editar on public.lb188_movimientos for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()) and public.lb188_puedo_escribir_cuenta(cuenta_id));
create policy lb188_mov_borrar on public.lb188_movimientos for delete to authenticated
  using (usuario_id = (select auth.uid()));

grant select, insert, update, delete on public.lb188_cuentas, public.lb188_movimientos to authenticated;
grant select on public.lb188_perfiles to authenticated;

-- Los 4 usuarios se crearon en auth.users con correos sintéticos
-- <usuario>@labarranca188.xzenstudio.com y el PIN como contraseña, más una
-- cuenta conjunta inicial por pareja. Los PIN no se guardan en el repositorio.
