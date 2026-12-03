-- Esquema inicial de Yogurtmind para Supabase.
-- Ejecutar en el SQL Editor del proyecto. No se crean usuarios ni se guardan contraseñas.
-- La lógica transaccional de ventas e inventario se implementará durante la fase de backend.

begin;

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

commit;
