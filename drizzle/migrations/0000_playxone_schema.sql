-- PlayXone Network: tables, grants, RLS. Functions live in the next migration.
-- Money: integer paise. PX: integer milliPX (1000 milliPX = 1 PX).

-- ============ Roles ============
create type public.app_role as enum ('admin', 'staff', 'moderator', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "roles readable by owner only"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select public.has_role(auth.uid(), 'admin') $$;

create or replace function public.is_staff_member()
returns boolean
language sql stable security definer set search_path = public
as $$ select public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'staff') $$;

-- ============ Profiles ============
create table public.profiles (
  id uuid primary key,
  display_name text,
  email text,
  avatar_url text,
  notification_prefs jsonb not null default
    jsonb_build_object('price_updates', true, 'mining_reminders', true, 'referral_updates', true),
  referral_code text not null unique constraint referral_code_format check (referral_code ~ '^[A-Z0-9]{6,10}$'),
  referred_by uuid references public.profiles(id) on delete set null,
  referred_at timestamptz,
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_referred_by_idx on public.profiles (referred_by);
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, notification_prefs) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "users read own profile" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_staff_member());
create policy "users update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ============ Network config (immutable after launch) ============
create table public.network_config (
  id smallint primary key default 1 check (id = 1),
  network_version text not null default 'PX-NET-V1',
  mining_rate_millipx_per_hour bigint not null default 1000
    constraint mining_rate_positive check (mining_rate_millipx_per_hour > 0),
  max_session_minutes integer not null default 720
    constraint max_session_positive check (max_session_minutes > 0),
  daily_cap_minutes integer not null default 1440
    constraint daily_cap_positive check (daily_cap_minutes > 0),
  cooldown_minutes integer not null default 30
    constraint cooldown_non_negative check (cooldown_minutes >= 0),
  activated_at timestamptz not null default now(),
  terms_version text not null default 'v1',
  tagline text not null default 'Mine PX. Track value. Play more.'
);
grant select on public.network_config to anon, authenticated, service_role;
alter table public.network_config enable row level security;
create policy "network config is public" on public.network_config
  for select to anon, authenticated using (true);

-- ============ Admin settings (admin-editable limits) ============
create table public.admin_settings (
  id smallint primary key default 1 check (id = 1),
  min_redemption_px_millipx bigint not null default 10000,
  max_px_per_redemption_millipx bigint not null default 500000,
  store_credit_liability_limit_paise bigint not null default 100000000,
  referral_reward_minutes integer not null default 60,
  welcome_bonus_minutes integer not null default 30,
  referral_claim_window_days integer not null default 14,
  updated_at timestamptz not null default now()
);
grant select on public.admin_settings to authenticated;
grant all on public.admin_settings to service_role;
alter table public.admin_settings enable row level security;
create policy "admins read settings" on public.admin_settings
  for select to authenticated using (public.is_admin());

-- ============ Mining sessions ============
create table public.mining_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  network_version text not null,
  rate_millipx_per_hour bigint not null constraint rate_positive check (rate_millipx_per_hour > 0),
  max_session_minutes integer not null constraint max_session_positive check (max_session_minutes > 0),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  claimed_at timestamptz,
  earned_minutes integer not null default 0 constraint earned_minutes_non_negative check (earned_minutes >= 0),
  earned_millipx bigint not null default 0 constraint earned_non_negative check (earned_millipx >= 0),
  status text not null default 'active' constraint mining_status check (status in ('active', 'claimed', 'voided')),
  constraint deadline_after_start check (deadline_at > started_at)
);
create unique index one_active_session_per_user on public.mining_sessions (user_id) where status = 'active';
create index mining_sessions_user_idx on public.mining_sessions (user_id, claimed_at desc);
grant select on public.mining_sessions to authenticated;
grant all on public.mining_sessions to service_role;
alter table public.mining_sessions enable row level security;
create policy "users read own sessions" on public.mining_sessions
  for select to authenticated using (user_id = auth.uid());

-- ============ PX wallet + ledger ============
create table public.px_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance_millipx bigint not null default 0 constraint balance_non_negative check (balance_millipx >= 0),
  total_earned_millipx bigint not null default 0,
  total_redeemed_millipx bigint not null default 0,
  updated_at timestamptz not null default now()
);
create table public.px_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null constraint px_entry_type check (entry_type in ('mining', 'redemption', 'admin_adjustment')),
  amount_millipx bigint not null constraint px_amount_nonzero check (amount_millipx <> 0),
  balance_after_millipx bigint not null,
  reference_id uuid,
  idempotency_key text unique,
  created_at timestamptz not null default now()
);
create index px_ledger_user_idx on public.px_ledger (user_id, created_at desc);
grant select on public.px_wallets to authenticated;
grant select on public.px_ledger to authenticated;
grant all on public.px_wallets to service_role;
grant all on public.px_ledger to service_role;
alter table public.px_wallets enable row level security;
alter table public.px_ledger enable row level security;
create policy "users read own px wallet" on public.px_wallets
  for select to authenticated using (user_id = auth.uid());
create policy "users read own px ledger" on public.px_ledger
  for select to authenticated using (user_id = auth.uid());

-- ============ Price history (append-only, paise per PX) ============
create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id),
  previous_price_paise integer,
  new_price_paise integer not null
    constraint price_valid check (new_price_paise > 0 and new_price_paise < 100000),
  note text,
  effective_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint future_prices_unique UNIQUE (effective_at)
);
create index price_history_effective_idx on public.price_history (effective_at desc);
grant select on public.price_history to authenticated;
grant all on public.price_history to service_role;
alter table public.price_history enable row level security;
create policy "published prices visible, admins see all" on public.price_history
  for select to authenticated
  using (effective_at <= now() or public.is_admin());

-- Public read-only view of the currently effective price (safe published data)
create or replace view public.current_px_price
with (security_barrier = true) as
  select new_price_paise as price_paise_per_px, effective_at
  from public.price_history
  where effective_at <= now()
  order by effective_at desc
  limit 1;
grant select on public.current_px_price to anon, authenticated;

-- ============ Redemption receipts ============
create table public.redemption_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  px_amount_millipx bigint not null constraint px_amount_positive check (px_amount_millipx > 0),
  price_paise_per_px integer not null constraint price_snapshot_positive check (price_paise_per_px > 0),
  credit_issued_paise bigint not null constraint credit_non_negative check (credit_issued_paise >= 0),
  price_snapshot jsonb not null,
  idempotency_key text unique,
  created_at timestamptz not null default now()
);
create index redemption_receipts_user_idx on public.redemption_receipts (user_id, created_at desc);
grant select on public.redemption_receipts to authenticated;
grant select, insert, update, delete on public.redemption_receipts to service_role;
alter table public.redemption_receipts enable row level security;
create policy "users read own receipts" on public.redemption_receipts
  for select to authenticated using (user_id = auth.uid() or public.is_staff_member());

-- ============ Store-credit wallet + ledger ============
create table public.store_credit_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance_paise bigint not null default 0 constraint balance_non_negative check (balance_paise >= 0),
  total_issued_paise bigint not null default 0,
  total_spent_paise bigint not null default 0,
  updated_at timestamptz not null default now()
);
create table public.store_credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null constraint sc_entry_type
    check (entry_type in ('redemption', 'purchase', 'refund', 'expiry', 'admin_adjustment')),
  amount_paise bigint not null constraint sc_amount_nonzero check (amount_paise <> 0),
  balance_after_paise bigint not null,
  reference_id uuid,
  description text,
  idempotency_key text unique,
  created_at timestamptz not null default now()
);
create index store_credit_ledger_user_idx on public.store_credit_ledger (user_id, created_at desc);
grant select on public.store_credit_wallets to authenticated;
grant select on public.store_credit_ledger to authenticated;
grant all on public.store_credit_wallets to service_role;
grant all on public.store_credit_ledger to service_role;
alter table public.store_credit_wallets enable row level security;
alter table public.store_credit_ledger enable row level security;
create policy "users read own store-credit wallet" on public.store_credit_wallets
  for select to authenticated using (user_id = auth.uid());
create policy "users read own store-credit ledger" on public.store_credit_ledger
  for select to authenticated using (user_id = auth.uid());

-- ============ Rewards catalogue ============
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null constraint reward_category
    check (category in ('snack', 'drink', 'gaming_time', 'billiards', 'cafe', 'combo')),
  payment_type text not null constraint reward_payment_type check (payment_type in ('px', 'store_credit')),
  px_price_millipx bigint constraint px_price_positive check (px_price_millipx > 0),
  price_paise bigint constraint price_paise_positive check (price_paise > 0),
  stock integer not null default 0 constraint stock_non_negative check (stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reward_price_present check (
    (payment_type = 'px' and px_price_millipx is not null and price_paise is null) or
    (payment_type = 'store_credit' and price_paise is not null and px_price_millipx is null)
  )
);
grant select on public.rewards to anon, authenticated;
grant all on public.rewards to service_role;
alter table public.rewards enable row level security;
create policy "active rewards public, staff see all" on public.rewards
  for select to anon, authenticated using (is_active or public.is_staff_member());

-- ============ Purchases (store-credit spends) ============
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  total_paise bigint not null constraint total_non_negative check (total_paise >= 0),
  status text not null default 'completed' constraint purchase_status check (status in ('completed', 'refunded')),
  payment_method text not null default 'store_credit',
  served_by uuid references public.profiles(id),
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  refunded_at timestamptz
);
create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  reward_id uuid references public.rewards(id),
  description text not null,
  quantity integer not null constraint quantity_positive check (quantity > 0),
  unit_price_paise bigint not null constraint unit_price_non_negative check (unit_price_paise >= 0),
  line_total_paise bigint not null constraint line_total_non_negative check (line_total_paise >= 0)
);
create index purchases_user_idx on public.purchases (user_id, created_at desc);
grant select on public.purchases to authenticated;
grant select on public.purchase_items to authenticated;
grant all on public.purchases to service_role;
grant all on public.purchase_items to service_role;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
create policy "users read own purchases, staff read all" on public.purchases
  for select to authenticated using (user_id = auth.uid() or public.is_staff_member());
create policy "users read own purchase items, staff read all" on public.purchase_items
  for select to authenticated
  using (exists (select 1 from public.purchases p where p.id = purchase_id and (p.user_id = auth.uid() or public.is_staff_member())));

-- ============ Referrals ============
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referee_id uuid not null unique references public.profiles(id) on delete cascade,
  code_used text not null,
  status text not null default 'pending' constraint referral_status
    check (status in ('pending', 'verified', 'rewarded', 'rejected')),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  reward_granted_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  constraint no_self_referral check (referrer_id <> referee_id)
);
create index referrals_referrer_idx on public.referrals (referrer_id, created_at desc);
grant select on public.referrals to authenticated;
grant all on public.referrals to service_role;
alter table public.referrals enable row level security;
create policy "participants read own referral rows" on public.referrals
  for select to authenticated using (referrer_id = auth.uid() or referee_id = auth.uid());

-- ============ Gaming-credit wallet + ledger (minutes) ============
create table public.gaming_credit_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance_minutes integer not null default 0 constraint balance_non_negative check (balance_minutes >= 0),
  total_earned_minutes integer not null default 0,
  total_used_minutes integer not null default 0,
  updated_at timestamptz not null default now()
);
create table public.gaming_credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null constraint gaming_entry_type
    check (entry_type in ('referral_reward', 'welcome_bonus', 'session_redeemed', 'expiry', 'reversal')),
  amount_minutes integer not null constraint amount_nonzero check (amount_minutes <> 0),
  balance_after_minutes integer not null constraint balance_non_negative check (balance_after_minutes >= 0),
  reference_id uuid,
  created_at timestamptz not null default now()
);
create index gaming_ledger_user_idx on public.gaming_credit_ledger (user_id, created_at desc);
grant select on public.gaming_credit_wallets to authenticated;
grant select on public.gaming_credit_ledger to authenticated;
grant all on public.gaming_credit_wallets to service_role;
grant all on public.gaming_credit_ledger to service_role;
alter table public.gaming_credit_wallets enable row level security;
alter table public.gaming_credit_ledger enable row level security;
create policy "users read own gaming wallet" on public.gaming_credit_wallets
  for select to authenticated using (user_id = auth.uid());
create policy "users read own gaming ledger" on public.gaming_credit_ledger
  for select to authenticated using (user_id = auth.uid());

-- ============ Staff actions (administrative trail) ============
create table public.staff_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  action text not null,
  target_type text not null,
  target_id uuid,
  before_value jsonb,
  after_value jsonb,
  note text,
  created_at timestamptz not null default now()
);
create index staff_actions_created_idx on public.staff_actions (created_at desc);
grant select on public.staff_actions to authenticated;
grant all on public.staff_actions to service_role;
alter table public.staff_actions enable row level security;
create policy "admins read staff actions" on public.staff_actions
  for select to authenticated using (public.is_admin());

-- ============ Audit logs (security events) ============
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  event_type text not null,
  severity text not null default 'info' constraint audit_severity check (severity in ('info', 'warning', 'critical')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
grant select on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "admins read audit logs" on public.audit_logs
  for select to authenticated using (public.is_admin());