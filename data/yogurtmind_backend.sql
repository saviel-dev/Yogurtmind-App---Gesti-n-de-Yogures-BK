-- Script SQL consolidado de Yogurtmind para Supabase.
-- Ejecutar completo en SQL Editor para instalar todos los módulos; no hace falta ejecutar los scripts modulares después.
-- Los scripts modulares se conservan para aplicar cambios por sección.
begin;

-- Base de datos y seguridad

-- Perfiles vinculados a Supabase Auth. La autenticación y las contraseñas pertenecen a auth.users.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Cada negocio funciona como un espacio de trabajo aislado.
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  logo_url text,
  currency_symbol text not null default 'Bs' check (currency_symbol in ('Bs', '$')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Los roles se asignan por negocio; nunca se confía en metadatos modificables del usuario.
create table if not exists public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  sku text,
  stock integer not null default 0 check (stock >= 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  low_stock_threshold integer not null default 10 check (low_stock_threshold >= 0),
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  whatsapp text check (whatsapp is null or whatsapp ~ '^\+584[0-9]{9}$'),
  notes text not null default '',
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  payment_condition text not null check (payment_condition in ('cash', 'credit')),
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  total_amount numeric(14, 2) not null check (total_amount > 0),
  sold_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete restrict
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  sale_id uuid not null,
  product_id uuid not null,
  product_name text not null check (char_length(btrim(product_name)) between 1 and 100),
  quantity integer not null check (quantity > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  line_total numeric(14, 2) generated always as (quantity * unit_price) stored,
  created_at timestamptz not null default now(),
  foreign key (sale_id, business_id)
    references public.sales (id, business_id) on delete cascade,
  foreign key (product_id, business_id)
    references public.products (id, business_id) on delete restrict
);

create table if not exists public.receivables (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid,
  sale_id uuid,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  whatsapp text check (whatsapp is null or whatsapp ~ '^\+584[0-9]{9}$'),
  description text not null default '',
  original_amount numeric(14, 2) not null check (original_amount > 0),
  due_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  unique (sale_id),
  foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete restrict,
  foreign key (sale_id, business_id)
    references public.sales (id, business_id) on delete restrict
);

create table if not exists public.receivable_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  receivable_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  payment_method text not null default 'other'
    check (payment_method in ('cash', 'transfer', 'mobile_payment', 'other')),
  paid_at timestamptz not null default now(),
  notes text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (receivable_id, business_id)
    references public.receivables (id, business_id) on delete cascade
);

create table if not exists public.movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  movement_type text not null check (movement_type in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) between 1 and 500),
  amount numeric(14, 2) not null check (amount > 0),
  payment_method text not null default 'other'
    check (payment_method in ('cash', 'transfer', 'mobile_payment', 'other')),
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Registro auditable de entradas, salidas y correcciones de existencias.
create table if not exists public.inventory_adjustments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null,
  quantity_change integer not null check (quantity_change <> 0),
  reason text not null check (char_length(btrim(reason)) between 1 and 300),
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (product_id, business_id)
    references public.products (id, business_id) on delete restrict
);

-- Mantiene los saldos derivados de los pagos, sin duplicar el saldo en cada cuenta.
create or replace view public.receivable_balances
with (security_invoker = true)
as
select
  r.id,
  r.business_id,
  r.customer_id,
  r.sale_id,
  r.customer_name,
  r.whatsapp,
  r.description,
  r.original_amount,
  coalesce(sum(p.amount), 0)::numeric(14, 2) as paid_amount,
  greatest(r.original_amount - coalesce(sum(p.amount), 0), 0)::numeric(14, 2) as balance,
  case
    when coalesce(sum(p.amount), 0) >= r.original_amount then 'paid'
    when coalesce(sum(p.amount), 0) > 0 then 'partial'
    else 'pending'
  end as status,
  r.due_at,
  r.created_by,
  r.created_at,
  r.updated_at
from public.receivables as r
left join public.receivable_payments as p
  on p.receivable_id = r.id and p.business_id = r.business_id
group by r.id;

-- Comprueba membresías sin exponer la tabla interna en las políticas RLS.
create or replace function public.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members as member
    where member.business_id = p_business_id
      and member.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_business_role(p_business_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members as member
    where member.business_id = p_business_id
      and member.user_id = (select auth.uid())
      and member.role = any (p_roles)
  );
$$;

-- Crea el perfil al registrar un usuario en Supabase Auth; nunca copia contraseñas.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Actualiza updated_at automáticamente en las tablas que lo incluyen.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Bloquea abonos que excedan el saldo y serializa pagos simultáneos de una misma cuenta.
create or replace function public.validate_receivable_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_original_amount numeric(14, 2);
  v_paid_amount numeric(14, 2);
begin
  select receivable.original_amount
    into v_original_amount
  from public.receivables as receivable
  where receivable.id = new.receivable_id
    and receivable.business_id = new.business_id
  for update;

  if not found then
    raise exception 'La cuenta por cobrar no existe en este negocio.';
  end if;

  select coalesce(sum(payment.amount), 0)
    into v_paid_amount
  from public.receivable_payments as payment
  where payment.receivable_id = new.receivable_id
    and payment.business_id = new.business_id;

  if v_paid_amount + new.amount > v_original_amount then
    raise exception 'El abono supera el saldo pendiente de la cuenta.';
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Completa perfiles para cuentas que ya existían antes de instalar el esquema.
insert into public.profiles (id, email, full_name)
select
  user_account.id,
  coalesce(user_account.email, ''),
  coalesce(nullif(btrim(user_account.raw_user_meta_data ->> 'full_name'), ''), '')
from auth.users as user_account
on conflict (id) do nothing;

drop trigger if exists validate_receivable_payment_before_insert on public.receivable_payments;
create trigger validate_receivable_payment_before_insert
  before insert on public.receivable_payments
  for each row execute function public.validate_receivable_payment();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists businesses_set_updated_at on public.businesses;
create trigger businesses_set_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();
drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
drop trigger if exists customers_set_updated_at on public.customers;
create trigger customers_set_updated_at before update on public.customers
  for each row execute function public.set_updated_at();
drop trigger if exists sales_set_updated_at on public.sales;
create trigger sales_set_updated_at before update on public.sales
  for each row execute function public.set_updated_at();
drop trigger if exists receivables_set_updated_at on public.receivables;
create trigger receivables_set_updated_at before update on public.receivables
  for each row execute function public.set_updated_at();
drop trigger if exists movements_set_updated_at on public.movements;
create trigger movements_set_updated_at before update on public.movements
  for each row execute function public.set_updated_at();

-- Índices para consultas por negocio, historial y relaciones.
create index if not exists business_members_user_idx on public.business_members (user_id);
create index if not exists products_business_active_name_idx on public.products (business_id, is_active, name);
create unique index if not exists products_business_sku_idx
  on public.products (business_id, sku) where sku is not null;
create index if not exists customers_business_name_idx on public.customers (business_id, name);
create index if not exists sales_business_sold_at_idx on public.sales (business_id, sold_at desc);
create index if not exists sales_business_customer_idx on public.sales (business_id, customer_id);
create index if not exists sale_items_sale_idx on public.sale_items (business_id, sale_id);
create index if not exists sale_items_product_idx on public.sale_items (business_id, product_id);
create index if not exists receivables_business_created_at_idx on public.receivables (business_id, created_at desc);
create index if not exists receivables_business_customer_idx on public.receivables (business_id, customer_id);
create index if not exists receivable_payments_account_paid_at_idx
  on public.receivable_payments (business_id, receivable_id, paid_at desc);
create index if not exists movements_business_occurred_at_idx
  on public.movements (business_id, occurred_at desc);
create index if not exists inventory_adjustments_product_date_idx
  on public.inventory_adjustments (business_id, product_id, occurred_at desc);

-- Activa RLS en todas las tablas con datos de usuarios o negocios.
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.receivables enable row level security;
alter table public.receivable_payments enable row level security;
alter table public.movements enable row level security;
alter table public.inventory_adjustments enable row level security;

-- Las políticas se recrean para permitir volver a ejecutar este esquema.
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists businesses_select_member on public.businesses;
create policy businesses_select_member on public.businesses
  for select to authenticated
  using (public.is_business_member(id) or created_by = (select auth.uid()));

drop policy if exists businesses_insert_creator on public.businesses;
create policy businesses_insert_creator on public.businesses
  for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists businesses_update_managers on public.businesses;
create policy businesses_update_managers on public.businesses
  for update to authenticated
  using (public.has_business_role(id, array['owner', 'admin']))
  with check (public.has_business_role(id, array['owner', 'admin']));

drop policy if exists businesses_delete_owner on public.businesses;
create policy businesses_delete_owner on public.businesses
  for delete to authenticated
  using (public.has_business_role(id, array['owner']));

drop policy if exists business_members_select_member on public.business_members;
create policy business_members_select_member on public.business_members
  for select to authenticated
  using (public.is_business_member(business_id));

drop policy if exists business_members_insert_managed on public.business_members;
create policy business_members_insert_managed on public.business_members
  for insert to authenticated
  with check (
    (business_members.user_id = (select auth.uid()) and role = 'owner' and exists (
      select 1 from public.businesses as business
      where business.id = business_members.business_id
        and business.created_by = (select auth.uid())
    ))
    or (
      role in ('admin', 'staff')
      and public.has_business_role(business_members.business_id, array['owner', 'admin'])
    )
  );

drop policy if exists business_members_update_managed on public.business_members;
create policy business_members_update_managed on public.business_members
  for update to authenticated
  using (
    role <> 'owner'
    and public.has_business_role(business_id, array['owner', 'admin'])
  )
  with check (
    role in ('admin', 'staff')
    and public.has_business_role(business_id, array['owner', 'admin'])
  );

drop policy if exists business_members_delete_managed on public.business_members;
create policy business_members_delete_managed on public.business_members
  for delete to authenticated
  using (
    role <> 'owner'
    and public.has_business_role(business_id, array['owner', 'admin'])
  );

drop policy if exists products_select_member on public.products;
create policy products_select_member on public.products
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists products_insert_member on public.products;
create policy products_insert_member on public.products
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
drop policy if exists products_update_member on public.products;
create policy products_update_member on public.products
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));
drop policy if exists products_delete_manager on public.products;
create policy products_delete_manager on public.products
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

drop policy if exists customers_select_member on public.customers;
create policy customers_select_member on public.customers
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists customers_insert_member on public.customers;
create policy customers_insert_member on public.customers
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
drop policy if exists customers_update_member on public.customers;
create policy customers_update_member on public.customers
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));
drop policy if exists customers_delete_manager on public.customers;
create policy customers_delete_manager on public.customers
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

drop policy if exists sales_select_member on public.sales;
create policy sales_select_member on public.sales
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists sales_insert_member on public.sales;
create policy sales_insert_member on public.sales
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
drop policy if exists sales_update_manager on public.sales;
create policy sales_update_manager on public.sales
  for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));
drop policy if exists sales_delete_manager on public.sales;
create policy sales_delete_manager on public.sales
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

drop policy if exists sale_items_select_member on public.sale_items;
create policy sale_items_select_member on public.sale_items
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists sale_items_insert_member on public.sale_items;
create policy sale_items_insert_member on public.sale_items
  for insert to authenticated
  with check (
    public.is_business_member(sale_items.business_id)
    and exists (
      select 1 from public.sales as sale
      where sale.id = sale_items.sale_id
        and sale.business_id = sale_items.business_id
    )
  );
drop policy if exists sale_items_update_manager on public.sale_items;
create policy sale_items_update_manager on public.sale_items
  for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));
drop policy if exists sale_items_delete_manager on public.sale_items;
create policy sale_items_delete_manager on public.sale_items
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

drop policy if exists receivables_select_member on public.receivables;
create policy receivables_select_member on public.receivables
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists receivables_insert_member on public.receivables;
create policy receivables_insert_member on public.receivables
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
drop policy if exists receivables_update_manager on public.receivables;
create policy receivables_update_manager on public.receivables
  for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));
drop policy if exists receivables_delete_manager on public.receivables;
create policy receivables_delete_manager on public.receivables
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

drop policy if exists receivable_payments_select_member on public.receivable_payments;
create policy receivable_payments_select_member on public.receivable_payments
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists receivable_payments_insert_member on public.receivable_payments;
create policy receivable_payments_insert_member on public.receivable_payments
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));

drop policy if exists movements_select_member on public.movements;
create policy movements_select_member on public.movements
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists movements_insert_member on public.movements;
create policy movements_insert_member on public.movements
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
drop policy if exists movements_update_manager on public.movements;
create policy movements_update_manager on public.movements
  for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));
drop policy if exists movements_delete_manager on public.movements;
create policy movements_delete_manager on public.movements
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

drop policy if exists inventory_adjustments_select_member on public.inventory_adjustments;
create policy inventory_adjustments_select_member on public.inventory_adjustments
  for select to authenticated using (public.is_business_member(business_id));
drop policy if exists inventory_adjustments_insert_member on public.inventory_adjustments;
create policy inventory_adjustments_insert_member on public.inventory_adjustments
  for insert to authenticated
  with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
drop policy if exists inventory_adjustments_delete_manager on public.inventory_adjustments;
create policy inventory_adjustments_delete_manager on public.inventory_adjustments
  for delete to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

-- Concede únicamente los permisos usados por las políticas y la aplicación autenticada.
revoke all on public.profiles, public.businesses, public.business_members,
  public.products, public.customers, public.sales, public.sale_items,
  public.receivables, public.receivable_payments, public.movements,
  public.inventory_adjustments from anon, authenticated;
revoke all on public.receivable_balances from anon, authenticated;

revoke all on function public.is_business_member(uuid) from public, anon;
revoke all on function public.has_business_role(uuid, text[]) from public, anon;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.validate_receivable_payment() from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.businesses to authenticated;
grant select, insert, update, delete on public.business_members to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.sales to authenticated;
grant select, insert, update, delete on public.sale_items to authenticated;
grant select, insert, update, delete on public.receivables to authenticated;
grant select, insert on public.receivable_payments to authenticated;
grant select, insert, update, delete on public.movements to authenticated;
grant select, insert, delete on public.inventory_adjustments to authenticated;
grant select on public.receivable_balances to authenticated;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.has_business_role(uuid, text[]) to authenticated;


-- Inventario

-- Impide nombres duplicados entre productos activos, ignorando mayúsculas y espacios externos.
create unique index if not exists products_business_name_normalized_idx
  on public.products (business_id, lower(btrim(name)))
  where is_active;

-- Valida el nombre en la base de datos antes de crear o editar un producto.
create or replace function public.is_product_name_available(
  p_business_id uuid,
  p_name text,
  p_exclude_id uuid default null
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    char_length(btrim(coalesce(p_name, ''))) > 0
    and public.is_business_member(p_business_id)
    and not exists (
      select 1
      from public.products as product
      where product.business_id = p_business_id
        and product.is_active
        and lower(btrim(product.name)) = lower(btrim(p_name))
        and (p_exclude_id is null or product.id <> p_exclude_id)
    );
$$;

revoke all on function public.is_product_name_available(uuid, text, uuid) from public, anon;
grant execute on function public.is_product_name_available(uuid, text, uuid) to authenticated;


-- Movimientos de inventario

create or replace function public.create_inventory_adjustment(
  p_business_id uuid,
  p_product_id uuid,
  p_direction text,
  p_quantity integer,
  p_reason text
)
returns table (
  id uuid,
  product_id uuid,
  product_name text,
  quantity_change integer,
  stock_after integer,
  reason text,
  occurred_at timestamptz,
  created_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_quantity_change integer;
  v_product_name text;
  v_stock_after integer;
  v_adjustment_id uuid;
  v_occurred_at timestamptz;
  v_created_at timestamptz;
  v_reason text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para ajustar el inventario.'
      using errcode = '28000';
  end if;

  if p_business_id is null or not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio.'
      using errcode = '42501';
  end if;

  if p_direction is null or p_direction not in ('entry', 'exit') then
    raise exception 'El tipo debe ser entry o exit.'
      using errcode = '22023';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'La cantidad debe ser mayor que cero.'
      using errcode = '22023';
  end if;

  v_reason := btrim(coalesce(p_reason, ''));
  if char_length(v_reason) not between 1 and 300 then
    raise exception 'El motivo es obligatorio y no puede superar 300 caracteres.'
      using errcode = '22023';
  end if;

  v_quantity_change := case
    when p_direction = 'entry' then p_quantity
    else -p_quantity
  end;

  update public.products as product
  set stock = product.stock + v_quantity_change
  where product.id = p_product_id
    and product.business_id = p_business_id
    and product.is_active
    and (p_direction = 'entry' or product.stock >= p_quantity)
  returning product.name, product.stock
    into v_product_name, v_stock_after;

  if not found then
    if p_direction = 'exit' and exists (
      select 1
      from public.products as product
      where product.id = p_product_id
        and product.business_id = p_business_id
        and product.is_active
        and product.stock < p_quantity
    ) then
      raise exception 'No hay stock suficiente para realizar esta salida.'
        using errcode = '23514';
    end if;

    raise exception 'El producto no existe o está inactivo en este negocio.'
      using errcode = 'P0002';
  end if;

  insert into public.inventory_adjustments (
    business_id,
    product_id,
    quantity_change,
    reason,
    created_by
  )
  values (
    p_business_id,
    p_product_id,
    v_quantity_change,
    v_reason,
    auth.uid()
  )
  returning inventory_adjustments.id, inventory_adjustments.occurred_at, inventory_adjustments.created_at
    into v_adjustment_id, v_occurred_at, v_created_at;

  return query
  select
    v_adjustment_id,
    p_product_id,
    v_product_name,
    v_quantity_change,
    v_stock_after,
    v_reason,
    v_occurred_at,
    v_created_at;
end;
$$;

revoke all on function public.create_inventory_adjustment(uuid, uuid, text, integer, text) from public, anon;
grant execute on function public.create_inventory_adjustment(uuid, uuid, text, integer, text) to authenticated;


-- Ventas y cuentas por cobrar

drop function if exists public.create_sale_with_receivable(uuid, text, text, jsonb);

create or replace function public.create_sale_with_receivable(
  p_business_id uuid,
  p_customer_name text,
  p_payment_condition text,
  p_whatsapp text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_customer_name text := btrim(coalesce(p_customer_name, ''));
  v_whatsapp text := nullif(btrim(coalesce(p_whatsapp, '')), '');
  v_sale_id uuid;
  v_receivable_id uuid;
  v_sold_at timestamptz;
  v_created_at timestamptz;
  v_total_amount numeric(14, 2);
  v_description text;
  v_items jsonb;
  v_receivable jsonb;
  v_movements jsonb;
  v_product_stocks jsonb;
  v_item_count integer;
  v_unique_product_count integer;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para registrar una venta.'
      using errcode = '28000';
  end if;

  if p_business_id is null or not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio.'
      using errcode = '42501';
  end if;

  if char_length(v_customer_name) not between 1 and 120 then
    raise exception 'El nombre del cliente es obligatorio y no puede superar 120 caracteres.'
      using errcode = '22023';
  end if;

  if p_payment_condition is null or p_payment_condition not in ('cash', 'credit') then
    raise exception 'La condición de pago debe ser cash o credit.'
      using errcode = '22023';
  end if;

  if v_whatsapp is not null and v_whatsapp !~ '^\+584[0-9]{9}$' then
    raise exception 'El WhatsApp debe tener el formato +584xxxxxxxxx.'
      using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Agrega al menos un producto a la venta.'
      using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un producto a la venta.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as item(value)
    where jsonb_typeof(item.value) is distinct from 'object'
      or jsonb_typeof(item.value -> 'productId') is distinct from 'string'
      or jsonb_typeof(item.value -> 'quantity') is distinct from 'number'
      or coalesce(item.value ->> 'quantity', '') !~ '^[1-9][0-9]*$'
  ) then
    raise exception 'Cada producto debe incluir un identificador y una cantidad entera positiva.'
      using errcode = '22023';
  end if;

  select count(*), count(distinct item."productId")
    into v_item_count, v_unique_product_count
  from jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer);

  if v_item_count <> v_unique_product_count then
    raise exception 'No repitas productos en la venta.'
      using errcode = '22023';
  end if;

  perform product.id
  from public.products as product
  join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
    on item."productId" = product.id
  where product.business_id = p_business_id
  order by product.id
  for update;

  if (
    select count(*)
    from public.products as product
    join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
      on item."productId" = product.id
    where product.business_id = p_business_id
      and product.is_active
  ) <> v_item_count then
    raise exception 'Uno o más productos no existen o están inactivos en este negocio.'
      using errcode = 'P0002';
  end if;

  if exists (
    select 1
    from public.products as product
    join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
      on item."productId" = product.id
    where product.business_id = p_business_id
      and product.stock < item.quantity
  ) then
    raise exception 'No hay stock suficiente para completar la venta.'
      using errcode = '23514';
  end if;

  select
    sum(product.unit_price * item.quantity)::numeric(14, 2),
    string_agg(item.quantity::text || ' × ' || product.name, ', ' order by product.name)
    into v_total_amount, v_description
  from public.products as product
  join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
    on item."productId" = product.id
  where product.business_id = p_business_id
    and product.is_active;

  if v_total_amount is null or v_total_amount <= 0 then
    raise exception 'El total de la venta debe ser mayor que cero.'
      using errcode = '22023';
  end if;

  insert into public.sales (
    business_id,
    customer_name,
    payment_condition,
    status,
    total_amount,
    created_by
  )
  values (
    p_business_id,
    v_customer_name,
    p_payment_condition,
    'completed',
    v_total_amount,
    v_user_id
  )
  returning id, sold_at, created_at into v_sale_id, v_sold_at, v_created_at;

  insert into public.sale_items (
    business_id,
    sale_id,
    product_id,
    product_name,
    quantity,
    unit_price
  )
  select
    p_business_id,
    v_sale_id,
    product.id,
    product.name,
    item.quantity,
    product.unit_price
  from public.products as product
  join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
    on item."productId" = product.id
  where product.business_id = p_business_id
    and product.is_active;

  update public.products as product
  set stock = product.stock - item.quantity
  from jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
  where product.id = item."productId"
    and product.business_id = p_business_id;

  insert into public.inventory_adjustments (
    business_id,
    product_id,
    quantity_change,
    reason,
    created_by
  )
  select
    p_business_id,
    product.id,
    -item.quantity,
    'Salida por venta ' || v_sale_id::text,
    v_user_id
  from public.products as product
  join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
    on item."productId" = product.id
  where product.business_id = p_business_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'productId', sale_item.product_id,
        'name', sale_item.product_name,
        'quantity', sale_item.quantity,
        'unitPrice', sale_item.unit_price,
        'lineTotal', sale_item.line_total
      )
      order by sale_item.product_name
    ),
    '[]'::jsonb
  )
  into v_items
  from public.sale_items as sale_item
  where sale_item.business_id = p_business_id
    and sale_item.sale_id = v_sale_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', adjustment.id,
        'product_id', adjustment.product_id,
        'product_name', product.name,
        'quantity_change', adjustment.quantity_change,
        'stock_after', product.stock,
        'reason', adjustment.reason,
        'occurred_at', adjustment.occurred_at,
        'created_at', adjustment.created_at
      )
      order by adjustment.created_at desc
    ),
    '[]'::jsonb
  )
  into v_movements
  from public.inventory_adjustments as adjustment
  join public.products as product
    on product.id = adjustment.product_id
    and product.business_id = adjustment.business_id
  where adjustment.business_id = p_business_id
    and adjustment.reason = 'Salida por venta ' || v_sale_id::text;

  select coalesce(
    jsonb_agg(jsonb_build_object('id', product.id, 'stock', product.stock)),
    '[]'::jsonb
  )
  into v_product_stocks
  from public.products as product
  join jsonb_to_recordset(p_items) as item("productId" uuid, quantity integer)
    on item."productId" = product.id
  where product.business_id = p_business_id;

  if p_payment_condition = 'credit' then
    insert into public.receivables (
      business_id,
      sale_id,
      customer_name,
      whatsapp,
      description,
      original_amount,
      created_by
    )
    values (
      p_business_id,
      v_sale_id,
      v_customer_name,
      v_whatsapp,
      v_description,
      v_total_amount,
      v_user_id
    )
    returning id into v_receivable_id;

    v_receivable := jsonb_build_object(
      'id', v_receivable_id,
      'business_id', p_business_id,
      'sale_id', v_sale_id,
      'customer_name', v_customer_name,
      'description', v_description,
      'whatsapp', v_whatsapp,
      'original_amount', v_total_amount,
      'paid_amount', 0,
      'balance', v_total_amount,
      'status', 'pending',
      'created_at', v_created_at
    );
  end if;

  return jsonb_build_object(
    'id', v_sale_id,
    'business_id', p_business_id,
    'customer_name', v_customer_name,
    'payment_condition', p_payment_condition,
    'status', 'completed',
    'total_amount', v_total_amount,
    'sold_at', v_sold_at,
    'created_at', v_created_at,
    'items', v_items,
    'receivable', v_receivable,
    'movements', v_movements,
    'product_stocks', v_product_stocks
  );
end;
$$;

revoke all on function public.create_sale_with_receivable(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.create_sale_with_receivable(uuid, text, text, text, jsonb) to authenticated;

create or replace function public.undo_sale_creation(
  p_business_id uuid,
  p_sale_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_created_at timestamptz;
  v_created_by uuid;
  v_status text;
  v_receivable_id uuid;
  v_product_stocks jsonb;
  v_movements jsonb;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para deshacer la venta.'
      using errcode = '28000';
  end if;

  if p_business_id is null or not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio.'
      using errcode = '42501';
  end if;

  select sale.created_at, sale.created_by, sale.status
    into v_created_at, v_created_by, v_status
  from public.sales as sale
  where sale.id = p_sale_id
    and sale.business_id = p_business_id
  for update;

  if not found then
    raise exception 'La venta ya no existe o no pertenece a este negocio.'
      using errcode = 'P0002';
  end if;

  if v_created_by is distinct from v_user_id then
    raise exception 'Solo puedes deshacer una venta que acabas de crear.'
      using errcode = '42501';
  end if;

  if v_status <> 'completed' then
    raise exception 'Esta venta ya fue anulada o no se puede deshacer.'
      using errcode = '22023';
  end if;

  if clock_timestamp() >= v_created_at + interval '30 seconds' then
    raise exception 'El tiempo para deshacer la venta ya expiró.'
      using errcode = '22023';
  end if;

  perform item.id
  from public.sale_items as item
  where item.sale_id = p_sale_id
    and item.business_id = p_business_id
  order by item.product_id
  for update;

  if not exists (
    select 1
    from public.sale_items as item
    where item.sale_id = p_sale_id
      and item.business_id = p_business_id
  ) then
    raise exception 'La venta no tiene productos que se puedan restituir.'
      using errcode = '23514';
  end if;

  select account.id
    into v_receivable_id
  from public.receivables as account
  where account.sale_id = p_sale_id
    and account.business_id = p_business_id
  for update;

  if found and exists (
    select 1
    from public.receivable_payments as payment
    where payment.business_id = p_business_id
      and payment.receivable_id = v_receivable_id
  ) then
    raise exception 'No se puede deshacer una venta a crédito que ya tiene abonos.'
      using errcode = '23514';
  end if;

  perform product.id
  from public.products as product
  join public.sale_items as item
    on item.product_id = product.id
    and item.business_id = product.business_id
  where item.sale_id = p_sale_id
    and item.business_id = p_business_id
  order by product.id
  for update;

  update public.products as product
  set stock = product.stock + item.quantity
  from public.sale_items as item
  where item.sale_id = p_sale_id
    and item.business_id = p_business_id
    and item.product_id = product.id
    and item.business_id = product.business_id;

  insert into public.inventory_adjustments (
    business_id,
    product_id,
    quantity_change,
    reason,
    created_by
  )
  select
    p_business_id,
    item.product_id,
    item.quantity,
    'Reverso por anulación de venta ' || p_sale_id::text,
    v_user_id
  from public.sale_items as item
  where item.sale_id = p_sale_id
    and item.business_id = p_business_id;

  if v_receivable_id is not null then
    delete from public.receivables as account
    where account.id = v_receivable_id
      and account.business_id = p_business_id;
  end if;

  update public.sales as sale
  set status = 'cancelled'
  where sale.id = p_sale_id
    and sale.business_id = p_business_id;

  select coalesce(
    jsonb_agg(jsonb_build_object('id', product.id, 'stock', product.stock)),
    '[]'::jsonb
  )
  into v_product_stocks
  from public.products as product
  join public.sale_items as item
    on item.product_id = product.id
    and item.business_id = product.business_id
  where item.sale_id = p_sale_id
    and item.business_id = p_business_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', adjustment.id,
        'product_id', adjustment.product_id,
        'product_name', product.name,
        'quantity_change', adjustment.quantity_change,
        'stock_after', product.stock,
        'reason', adjustment.reason,
        'occurred_at', adjustment.occurred_at,
        'created_at', adjustment.created_at
      )
      order by adjustment.created_at desc
    ),
    '[]'::jsonb
  )
  into v_movements
  from public.inventory_adjustments as adjustment
  join public.products as product
    on product.id = adjustment.product_id
    and product.business_id = adjustment.business_id
  where adjustment.business_id = p_business_id
    and adjustment.reason = 'Reverso por anulación de venta ' || p_sale_id::text;

  return jsonb_build_object(
    'sale_id', p_sale_id,
    'receivable_id', v_receivable_id,
    'product_stocks', v_product_stocks,
    'movements', v_movements
  );
end;
$$;

revoke all on function public.undo_sale_creation(uuid, uuid) from public, anon;
grant execute on function public.undo_sale_creation(uuid, uuid) to authenticated;

create or replace function public.create_receivable_payment(
  p_business_id uuid,
  p_receivable_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_notes text := btrim(coalesce(p_notes, ''));
  v_payment_id uuid;
  v_payment_receivable_id uuid;
  v_payment_amount numeric(14, 2);
  v_payment_method text;
  v_paid_at timestamptz;
  v_payment_created_at timestamptz;
  v_payment jsonb;
  v_receivable jsonb;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para registrar un abono.'
      using errcode = '28000';
  end if;

  if p_business_id is null or not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio.'
      using errcode = '42501';
  end if;

  if p_receivable_id is null or not exists (
    select 1
    from public.receivables as receivable
    where receivable.id = p_receivable_id
      and receivable.business_id = p_business_id
  ) then
    raise exception 'La cuenta por cobrar no existe en este negocio.'
      using errcode = 'P0002';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto del abono debe ser mayor que cero.'
      using errcode = '22023';
  end if;

  if p_payment_method is null or p_payment_method not in ('cash', 'transfer', 'mobile_payment', 'other') then
    raise exception 'Selecciona una forma de pago válida.'
      using errcode = '22023';
  end if;

  if char_length(v_notes) > 300 then
    raise exception 'La nota no puede superar 300 caracteres.'
      using errcode = '22023';
  end if;

  insert into public.receivable_payments (
    business_id,
    receivable_id,
    amount,
    payment_method,
    notes,
    created_by
  )
  values (
    p_business_id,
    p_receivable_id,
    p_amount,
    p_payment_method,
    v_notes,
    v_user_id
  )
  returning id, receivable_id, amount, payment_method, paid_at, created_at
    into v_payment_id, v_payment_receivable_id, v_payment_amount,
      v_payment_method, v_paid_at, v_payment_created_at;

  v_payment := jsonb_build_object(
    'id', v_payment_id,
    'receivable_id', v_payment_receivable_id,
    'amount', v_payment_amount,
    'payment_method', v_payment_method,
    'paid_at', v_paid_at,
    'created_at', v_payment_created_at
  );

  select jsonb_build_object(
    'id', account.id,
    'business_id', account.business_id,
    'customer_id', account.customer_id,
    'sale_id', account.sale_id,
    'customer_name', account.customer_name,
    'whatsapp', account.whatsapp,
    'description', account.description,
    'original_amount', account.original_amount,
    'paid_amount', coalesce(sum(payment.amount), 0)::numeric(14, 2),
    'balance', greatest(
      account.original_amount - coalesce(sum(payment.amount), 0),
      0
    )::numeric(14, 2),
    'status', case
      when coalesce(sum(payment.amount), 0) >= account.original_amount then 'paid'
      when coalesce(sum(payment.amount), 0) > 0 then 'partial'
      else 'pending'
    end,
    'due_at', account.due_at,
    'created_by', account.created_by,
    'created_at', account.created_at
  )
    into v_receivable
  from public.receivables as account
  left join public.receivable_payments as payment
    on payment.receivable_id = account.id
    and payment.business_id = account.business_id
  where account.id = p_receivable_id
    and account.business_id = p_business_id
  group by account.id;

  if v_payment is null or v_receivable is null then
    raise exception 'No se pudo devolver el abono y el saldo actualizado.'
      using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'payment', v_payment,
    'receivable', v_receivable
  );
end;
$$;

revoke all on function public.create_receivable_payment(uuid, uuid, numeric, text, text) from public, anon;
grant execute on function public.create_receivable_payment(uuid, uuid, numeric, text, text) to authenticated;

create or replace function public.undo_receivable_creation(
  p_business_id uuid,
  p_receivable_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_created_at timestamptz;
  v_created_by uuid;
  v_sale_id uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para deshacer la cuenta.'
      using errcode = '28000';
  end if;

  if p_business_id is null or not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio.'
      using errcode = '42501';
  end if;

  select account.created_at, account.created_by, account.sale_id
    into v_created_at, v_created_by, v_sale_id
  from public.receivables as account
  where account.id = p_receivable_id
    and account.business_id = p_business_id
  for update;

  if not found then
    raise exception 'La cuenta ya no existe o no pertenece a este negocio.'
      using errcode = 'P0002';
  end if;

  if v_created_by is distinct from v_user_id or v_sale_id is not null then
    raise exception 'Solo puedes deshacer una cuenta independiente que acabas de crear.'
      using errcode = '42501';
  end if;

  if clock_timestamp() >= v_created_at + interval '15 seconds' then
    raise exception 'El tiempo para deshacer la cuenta ya expiró.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.receivable_payments as payment
    where payment.business_id = p_business_id
      and payment.receivable_id = p_receivable_id
  ) then
    raise exception 'No se puede deshacer una cuenta que ya tiene abonos.'
      using errcode = '23514';
  end if;

  delete from public.receivables as account
  where account.id = p_receivable_id
    and account.business_id = p_business_id;

  return true;
end;
$$;

revoke all on function public.undo_receivable_creation(uuid, uuid) from public, anon;
grant execute on function public.undo_receivable_creation(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';


-- Ajustes y reportes

create index if not exists receivable_payments_business_paid_at_idx
  on public.receivable_payments (business_id, paid_at desc);

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'business-logos',
  'business-logos',
  true,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists business_logos_insert_managers on storage.objects;
create policy business_logos_insert_managers on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'business-logos'
    and case
      when (storage.foldername(name))[1] ~*
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.has_business_role(
        ((storage.foldername(name))[1])::uuid,
        array['owner', 'admin']
      )
      else false
    end
  );

drop policy if exists business_logos_delete_managers on storage.objects;
create policy business_logos_delete_managers on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'business-logos'
    and case
      when (storage.foldername(name))[1] ~*
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.has_business_role(
        ((storage.foldername(name))[1])::uuid,
        array['owner', 'admin']
      )
      else false
    end
  );

create or replace function public.get_business_report_summary(
  p_business_id uuid,
  p_period_start date,
  p_period_end date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_sales_count integer;
  v_sales_amount numeric(14, 2);
  v_cash_sales_amount numeric(14, 2);
  v_payments_amount numeric(14, 2);
  v_receivable_count integer;
  v_receivable_amount numeric(14, 2);
  v_low_stock_count integer;
  v_product_count integer;
  v_daily_sales jsonb;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para consultar reportes.'
      using errcode = '28000';
  end if;

  if p_business_id is null or not public.is_business_member(p_business_id) then
    raise exception 'No tienes acceso a este negocio.'
      using errcode = '42501';
  end if;

  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then
    raise exception 'El período del reporte no es válido.'
      using errcode = '22023';
  end if;

  if p_period_end > p_period_start + 365 then
    raise exception 'El período del reporte no puede superar 366 días.'
      using errcode = '22023';
  end if;

  v_start_at := p_period_start::timestamp at time zone 'America/Caracas';
  v_end_at := (p_period_end + 1)::timestamp at time zone 'America/Caracas';

  select
    count(*)::integer,
    coalesce(sum(sale.total_amount), 0)::numeric(14, 2),
    coalesce(sum(sale.total_amount) filter (where sale.payment_condition = 'cash'), 0)::numeric(14, 2)
  into v_sales_count, v_sales_amount, v_cash_sales_amount
  from public.sales as sale
  where sale.business_id = p_business_id
    and sale.status = 'completed'
    and sale.sold_at >= v_start_at
    and sale.sold_at < v_end_at;

  select coalesce(sum(payment.amount), 0)::numeric(14, 2)
    into v_payments_amount
  from public.receivable_payments as payment
  where payment.business_id = p_business_id
    and payment.paid_at >= v_start_at
    and payment.paid_at < v_end_at;

  select
    count(*)::integer,
    coalesce(sum(balance.balance), 0)::numeric(14, 2)
  into v_receivable_count, v_receivable_amount
  from public.receivable_balances as balance
  where balance.business_id = p_business_id
    and balance.balance > 0;

  select
    count(*) filter (where product.stock < 10)::integer,
    count(*)::integer
  into v_low_stock_count, v_product_count
  from public.products as product
  where product.business_id = p_business_id
    and product.is_active;

  with daily_sales as (
    select
      (sale.sold_at at time zone 'America/Caracas')::date as sale_date,
      coalesce(sum(sale.total_amount), 0)::numeric(14, 2) as amount,
      count(*)::integer as transaction_count
    from public.sales as sale
    where sale.business_id = p_business_id
      and sale.status = 'completed'
      and sale.sold_at >= v_start_at
      and sale.sold_at < v_end_at
    group by (sale.sold_at at time zone 'America/Caracas')::date
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', calendar.day::date,
        'amount', coalesce(daily.amount, 0),
        'count', coalesce(daily.transaction_count, 0)
      )
      order by calendar.day
    ),
    '[]'::jsonb
  )
  into v_daily_sales
  from generate_series(
    p_period_start::timestamp,
    p_period_end::timestamp,
    interval '1 day'
  ) as calendar(day)
  left join daily_sales as daily
    on daily.sale_date = calendar.day::date;

  return jsonb_build_object(
    'businessId', p_business_id,
    'period', jsonb_build_object(
      'startDate', p_period_start,
      'endDate', p_period_end,
      'timeZone', 'America/Caracas'
    ),
    'salesCount', v_sales_count,
    'salesAmount', v_sales_amount,
    'collectedAmount', v_cash_sales_amount + v_payments_amount,
    'receivableCount', v_receivable_count,
    'receivableAmount', v_receivable_amount,
    'lowStockCount', v_low_stock_count,
    'productCount', v_product_count,
    'dailySales', v_daily_sales
  );
end;
$$;

revoke all on function public.get_business_report_summary(uuid, date, date) from public, anon;
grant execute on function public.get_business_report_summary(uuid, date, date) to authenticated;

notify pgrst, 'reload schema';


commit;
