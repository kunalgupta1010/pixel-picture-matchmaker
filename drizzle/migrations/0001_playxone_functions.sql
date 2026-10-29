-- PlayXone Network: trusted SECURITY DEFINER functions + provisioning trigger.

-- ============ Provisioning on signup ============
create or replace function public.generate_referral_code()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  c text;
begin
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.profiles where referral_code = c);
  end loop;
  return c;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email, referral_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    new.email,
    public.generate_referral_code()
  );
  insert into public.px_wallets (user_id) values (new.id);
  insert into public.store_credit_wallets (user_id) values (new.id);
  insert into public.gaming_credit_wallets (user_id) values (new.id);
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  insert into public.audit_logs (actor_id, event_type, details)
  values (new.id, 'account_created', jsonb_build_object('email', new.email));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ Mining ============
create or replace function public.start_mining_session()
returns public.mining_sessions
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  cfg public.network_config%rowtype;
  v_last_claim timestamptz;
  v_session public.mining_sessions%rowtype;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into cfg from public.network_config where id = 1;
  if not found then raise exception 'NETWORK_NOT_CONFIGURED'; end if;

  if exists (select 1 from public.mining_sessions where user_id = v_user and status = 'active') then
    raise exception 'SESSION_ALREADY_ACTIVE';
  end if;

  select max(claimed_at) into v_last_claim
  from public.mining_sessions
  where user_id = v_user and status = 'claimed';
  if v_last_claim is not null
     and v_last_claim + make_interval(mins => cfg.cooldown_minutes) > now() then
    raise exception 'COOLDOWN_ACTIVE';
  end if;

  insert into public.mining_sessions (
    user_id, network_version, rate_millipx_per_hour, max_session_minutes, deadline_at
  ) values (
    v_user, cfg.network_version, cfg.mining_rate_millipx_per_hour,
    cfg.max_session_minutes, now() + make_interval(mins => cfg.max_session_minutes)
  ) returning * into v_session;

  insert into public.audit_logs (actor_id, event_type, details)
  values (v_user, 'mining_started', jsonb_build_object('session_id', v_session.id));
  return v_session;
end $$;

create or replace function public.claim_mining_session()
returns public.mining_sessions
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_s public.mining_sessions%rowtype;
  v_daily_cap integer;
  v_elapsed_min integer;
  v_capped_min integer;
  v_mined_today_min integer;
  v_cap_remaining integer;
  v_earned bigint;
  v_new_balance bigint;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_s from public.mining_sessions
  where user_id = v_user and status = 'active'
  for update;
  if not found then raise exception 'NO_ACTIVE_SESSION'; end if;

  -- Server clock only: claiming before the session deadline is rejected.
  if now() < v_s.deadline_at then raise exception 'SESSION_NOT_COMPLETE'; end if;

  v_elapsed_min := floor(extract(epoch from (now() - v_s.started_at)) / 60)::integer;
  v_capped_min := least(v_elapsed_min, v_s.max_session_minutes);

  select daily_cap_minutes into v_daily_cap from public.network_config where id = 1;
  select coalesce(sum(s.earned_minutes), 0) into v_mined_today_min
  from public.mining_sessions s
  where s.user_id = v_user
    and s.status = 'claimed'
    and (s.claimed_at at time zone 'Asia/Kolkata')::date
        = (now() at time zone 'Asia/Kolkata')::date;
  v_cap_remaining := greatest(v_daily_cap - v_mined_today_min, 0);
  v_capped_min := least(v_capped_min, v_cap_remaining);

  v_earned := (v_capped_min * v_s.rate_millipx_per_hour) / 60; -- integer math only

  update public.mining_sessions
  set status = 'claimed', claimed_at = now(),
      earned_minutes = v_capped_min, earned_millipx = v_earned
  where id = v_s.id
  returning * into v_s;

  if v_earned > 0 then
    update public.px_wallets
    set balance_millipx = balance_millipx + v_earned,
        total_earned_millipx = total_earned_millipx + v_earned,
        updated_at = now()
    where user_id = v_user
    returning balance_millipx into v_new_balance;
    insert into public.px_ledger (user_id, entry_type, amount_millipx, balance_after_millipx, reference_id)
    values (v_user, 'mining', v_earned, v_new_balance, v_s.id);
  end if;

  return v_s;
end $$;

-- ============ Pricing ============
create or replace function public.current_price_paise()
returns integer
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select new_price_paise from public.price_history
     where effective_at <= now() order by effective_at desc limit 1),
    0
  )
$$;

create or replace function public.publish_price(
  p_new_price_paise integer,
  p_effective_at timestamptz,
  p_note text default null
)
returns public.price_history
language plpgsql security definer set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_prev integer;
  v_row public.price_history%rowtype;
begin
  if v_admin is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_admin, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;
  if p_new_price_paise is null or p_new_price_paise <= 0 or p_new_price_paise >= 100000 then
    raise exception 'INVALID_PRICE';
  end if;
  if p_effective_at is null or p_effective_at <= now() then
    raise exception 'EFFECTIVE_MUST_BE_FUTURE';
  end if;
  -- Prevent overlapping conflicting schedules: at most one future price at a time.
  if exists (select 1 from public.price_history where effective_at > now()) then
    raise exception 'SCHEDULE_CONFLICT';
  end if;

  select new_price_paise into v_prev from public.price_history
  where effective_at <= now() order by effective_at desc limit 1;

  insert into public.price_history (admin_id, previous_price_paise, new_price_paise, note, effective_at)
  values (v_admin, v_prev, p_new_price_paise, p_note, p_effective_at)
  returning * into v_row;

  insert into public.staff_actions (actor_id, action, target_type, target_id, before_value, after_value, note)
  values (
    v_admin, 'publish_price', 'price_history', v_row.id,
    jsonb_build_object('current_price_paise', v_prev),
    jsonb_build_object('new_price_paise', p_new_price_paise, 'effective_at', p_effective_at),
    p_note
  );
  return v_row;
end $$;

create or replace function public.price_change_preview(p_new_price_paise integer)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_current integer;
  v_outstanding bigint;
  v_liability bigint;
begin
  if v_admin is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_admin, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;
  v_current := public.current_price_paise();
  select coalesce(sum(balance_millipx), 0) into v_outstanding from public.px_wallets;
  select coalesce(sum(balance_paise), 0) into v_liability from public.store_credit_wallets;
  return jsonb_build_object(
    'current_price_paise', v_current,
    'new_price_paise', p_new_price_paise,
    'outstanding_px_millipx', v_outstanding,
    'theoretical_exposure_at_current_paise', (v_outstanding * v_current) / 1000,
    'theoretical_exposure_at_new_paise', (v_outstanding * p_new_price_paise) / 1000,
    'issued_store_credit_liability_paise', v_liability,
    'label_note', 'Theoretical exposure is not an obligation until PX is redeemed; issued store credit is a real liability.'
  );
end $$;

-- ============ PX redemption -> store credit ============
create or replace function public.redeem_px(
  p_px_millipx bigint,
  p_idempotency_key text default null
)
returns public.redemption_receipts
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  cfg public.admin_settings%rowtype;
  v_existing public.redemption_receipts%rowtype;
  v_wallet public.px_wallets%rowtype;
  v_price integer;
  v_price_effective_at timestamptz;
  v_credit bigint;
  v_liability bigint;
  v_sc_balance bigint;
  v_receipt public.redemption_receipts%rowtype;
  v_px_balance bigint;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;

  -- Idempotency: return the original receipt for a repeated request.
  if p_idempotency_key is not null then
    select * into v_existing from public.redemption_receipts
    where user_id = v_user and idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
  end if;

  select * into cfg from public.admin_settings where id = 1;
  if p_px_millipx is null or p_px_millipx <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if p_px_millipx < cfg.min_redemption_px_millipx then raise exception 'BELOW_MIN_REDEMPTION'; end if;
  if p_px_millipx > cfg.max_px_per_redemption_millipx then raise exception 'REDEMPTION_CAP_EXCEEDED'; end if;

  select new_price_paise, effective_at into v_price, v_price_effective_at
  from public.price_history where effective_at <= now() order by effective_at desc limit 1;
  if v_price is null or v_price <= 0 then raise exception 'NO_PRICE_PUBLISHED'; end if;

  select * into v_wallet from public.px_wallets where user_id = v_user for update;
  if not found then raise exception 'WALLET_MISSING'; end if;
  if v_wallet.balance_millipx < p_px_millipx then raise exception 'INSUFFICIENT_PX'; end if;

  v_credit := (p_px_millipx * v_price) / 1000; -- integer paise math only
  if v_credit <= 0 then raise exception 'CREDIT_TOO_SMALL'; end if;

  select coalesce(sum(balance_paise), 0) into v_liability from public.store_credit_wallets;
  if v_liability + v_credit > cfg.store_credit_liability_limit_paise then
    raise exception 'LIABILITY_LIMIT_EXCEEDED';
  end if;

  insert into public.redemption_receipts (
    receipt_no, user_id, px_amount_millipx, price_paise_per_px, credit_issued_paise,
    price_snapshot, idempotency_key
  ) values (
    'RDM-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
    v_user, p_px_millipx, v_price, v_credit,
    jsonb_build_object('price_paise_per_px', v_price, 'effective_at', v_price_effective_at),
    p_idempotency_key
  ) returning * into v_receipt;

  update public.px_wallets
  set balance_millipx = balance_millipx - p_px_millipx,
      total_redeemed_millipx = total_redeemed_millipx + p_px_millipx,
      updated_at = now()
  where user_id = v_user
  returning balance_millipx into v_px_balance;
  insert into public.px_ledger (user_id, entry_type, amount_millipx, balance_after_millipx, reference_id, idempotency_key)
  values (v_user, 'redemption', -p_px_millipx, v_px_balance, v_receipt.id, p_idempotency_key);

  update public.store_credit_wallets
  set balance_paise = balance_paise + v_credit,
      total_issued_paise = total_issued_paise + v_credit,
      updated_at = now()
  where user_id = v_user
  returning balance_paise into v_sc_balance;
  insert into public.store_credit_ledger (user_id, entry_type, amount_paise, balance_after_paise, reference_id, description)
  values (v_user, 'redemption', v_credit, v_sc_balance, v_receipt.id,
          'Redeemed ' || (p_px_millipx / 1000)::text || ' PX at ' || v_price || ' paise/PX');

  return v_receipt;
end $$;

-- ============ Store-credit purchases ============
create or replace function public.purchase_reward(
  p_reward_id uuid,
  p_quantity integer,
  p_idempotency_key text default null
)
returns public.purchases
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_reward public.rewards%rowtype;
  v_existing public.purchases%rowtype;
  v_wallet public.store_credit_wallets%rowtype;
  v_total bigint;
  v_balance bigint;
  v_purchase public.purchases%rowtype;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_idempotency_key is not null then
    select * into v_existing from public.purchases
    where user_id = v_user and idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 10 then raise exception 'INVALID_QUANTITY'; end if;

  select * into v_reward from public.rewards where id = p_reward_id for update;
  if not found then raise exception 'REWARD_NOT_FOUND'; end if;
  if not v_reward.is_active then raise exception 'REWARD_INACTIVE'; end if;
  if v_reward.payment_type <> 'store_credit' then raise exception 'NOT_STORE_CREDIT_REWARD'; end if;
  if v_reward.stock < p_quantity then raise exception 'OUT_OF_STOCK'; end if;

  v_total := v_reward.price_paise * p_quantity;
  select * into v_wallet from public.store_credit_wallets where user_id = v_user for update;
  if not found then raise exception 'WALLET_MISSING'; end if;
  if v_wallet.balance_paise < v_total then raise exception 'INSUFFICIENT_STORE_CREDIT'; end if;

  insert into public.purchases (
    receipt_no, user_id, total_paise, idempotency_key
  ) values (
    'PUR-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
    v_user, v_total, p_idempotency_key
  ) returning * into v_purchase;

  insert into public.purchase_items (purchase_id, reward_id, description, quantity, unit_price_paise, line_total_paise)
  values (v_purchase.id, v_reward.id, v_reward.title, p_quantity, v_reward.price_paise, v_total);

  update public.rewards set stock = stock - p_quantity, updated_at = now() where id = v_reward.id;

  update public.store_credit_wallets
  set balance_paise = balance_paise - v_total,
      total_spent_paise = total_spent_paise + v_total,
      updated_at = now()
  where user_id = v_user
  returning balance_paise into v_balance;
  insert into public.store_credit_ledger (user_id, entry_type, amount_paise, balance_after_paise, reference_id, description, idempotency_key)
  values (v_user, 'purchase', -v_total, v_balance, v_purchase.id,
          v_reward.title || ' x' || p_quantity, p_idempotency_key);

  return v_purchase;
end $$;

-- Staff/admin: record a manual counter spend against a customer's store credit.
create or replace function public.staff_spend_store_credit(
  p_user_id uuid,
  p_amount_paise bigint,
  p_description text,
  p_idempotency_key text default null
)
returns public.purchases
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_existing public.purchases%rowtype;
  v_balance bigint;
  v_purchase public.purchases%rowtype;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_staff_member() then raise exception 'FORBIDDEN_STAFF_ONLY'; end if;
  if p_idempotency_key is not null then
    select * into v_existing from public.purchases where user_id = p_user_id and idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if p_description is null or length(trim(p_description)) = 0 then raise exception 'DESCRIPTION_REQUIRED'; end if;

  update public.store_credit_wallets
  set balance_paise = balance_paise - p_amount_paise,
      total_spent_paise = total_spent_paise + p_amount_paise,
      updated_at = now()
  where user_id = p_user_id
  returning balance_paise into v_balance;
  if not found then raise exception 'WALLET_MISSING'; end if;
  if v_balance < 0 then raise exception 'INSUFFICIENT_STORE_CREDIT'; end if;

  insert into public.purchases (
    receipt_no, user_id, total_paise, served_by, idempotency_key
  ) values (
    'PUR-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
    p_user_id, p_amount_paise, v_actor, p_idempotency_key
  ) returning * into v_purchase;

  insert into public.purchase_items (purchase_id, description, quantity, unit_price_paise, line_total_paise)
  values (v_purchase.id, p_description, 1, p_amount_paise, p_amount_paise);

  insert into public.store_credit_ledger (user_id, entry_type, amount_paise, balance_after_paise, reference_id, description, idempotency_key)
  values (p_user_id, 'purchase', -p_amount_paise, v_balance, v_purchase.id, p_description, p_idempotency_key);

  insert into public.staff_actions (actor_id, action, target_type, target_id, after_value)
  values (v_actor, 'counter_spend', 'purchases', v_purchase.id,
          jsonb_build_object('user_id', p_user_id, 'amount_paise', p_amount_paise, 'description', p_description));
  return v_purchase;
end $$;

create or replace function public.refund_purchase(p_purchase_id uuid)
returns public.purchases
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_purchase public.purchases%rowtype;
  it record;
  v_balance bigint;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_staff_member() then raise exception 'FORBIDDEN_STAFF_ONLY'; end if;

  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  if v_purchase.status <> 'completed' then raise exception 'ALREADY_REFUNDED'; end if;

  update public.purchases set status = 'refunded', refunded_at = now() where id = v_purchase.id returning * into v_purchase;

  for it in select * from public.purchase_items where purchase_id = v_purchase.id loop
    if it.reward_id is not null then
      update public.rewards set stock = stock + it.quantity, updated_at = now() where id = it.reward_id;
    end if;
  end loop;

  update public.store_credit_wallets
  set balance_paise = balance_paise + v_purchase.total_paise,
      total_spent_paise = total_spent_paise - v_purchase.total_paise,
      updated_at = now()
  where user_id = v_purchase.user_id
  returning balance_paise into v_balance;
  insert into public.store_credit_ledger (user_id, entry_type, amount_paise, balance_after_paise, reference_id, description)
  values (v_purchase.user_id, 'refund', v_purchase.total_paise, v_balance, v_purchase.id,
          'Refund of ' || v_purchase.receipt_no);

  insert into public.staff_actions (actor_id, action, target_type, target_id, before_value, after_value)
  values (v_actor, 'refund_purchase', 'purchases', v_purchase.id,
          jsonb_build_object('status', 'completed'), jsonb_build_object('status', 'refunded'));
  return v_purchase;
end $$;

-- ============ Referrals ============
create or replace function public.claim_referral(p_code text)
returns public.referrals
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_me public.profiles%rowtype;
  v_referrer public.profiles%rowtype;
  cfg public.admin_settings%rowtype;
  v_row public.referrals%rowtype;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into cfg from public.admin_settings where id = 1;
  select * into v_me from public.profiles where id = v_user;
  if not found then raise exception 'PROFILE_MISSING'; end if;
  if v_me.referred_by is not null then raise exception 'ALREADY_REFERRED'; end if;
  if v_me.created_at < now() - make_interval(days => cfg.referral_claim_window_days) then
    raise exception 'REFERRAL_WINDOW_CLOSED';
  end if;

  select * into v_referrer from public.profiles where referral_code = upper(trim(p_code));
  if not found then raise exception 'INVALID_REFERRAL_CODE'; end if;
  if v_referrer.id = v_user then raise exception 'SELF_REFERRAL'; end if;

  insert into public.referrals (referrer_id, referee_id, code_used)
  values (v_referrer.id, v_user, upper(trim(p_code)))
  returning * into v_row;

  update public.profiles set referred_by = v_referrer.id, referred_at = now(), updated_at = now() where id = v_user;
  insert into public.audit_logs (actor_id, event_type, details)
  values (v_user, 'referral_claimed', jsonb_build_object('referrer_id', v_referrer.id, 'code', upper(trim(p_code))));
  return v_row;
end $$;

create or replace function public.verify_referral(
  p_referral_id uuid,
  p_notes text default null
)
returns public.referrals
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  cfg public.admin_settings%rowtype;
  v_ref public.referrals%rowtype;
  v_balance integer;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_staff_member() then raise exception 'FORBIDDEN_STAFF_ONLY'; end if;
  select * into cfg from public.admin_settings where id = 1;

  select * into v_ref from public.referrals where id = p_referral_id for update;
  if not found then raise exception 'REFERRAL_NOT_FOUND'; end if;
  if v_ref.status <> 'pending' then raise exception 'REFERRAL_ALREADY_PROCESSED'; end if;

  update public.referrals
  set status = 'rewarded', verified_by = v_actor, verified_at = now(),
      reward_granted_at = now(), notes = p_notes
  where id = v_ref.id
  returning * into v_ref;

  -- Referrer reward: gaming minutes, never a change to the mining rate.
  if cfg.referral_reward_minutes > 0 then
    update public.gaming_credit_wallets
    set balance_minutes = balance_minutes + cfg.referral_reward_minutes,
        total_earned_minutes = total_earned_minutes + cfg.referral_reward_minutes,
        updated_at = now()
    where user_id = v_ref.referrer_id
    returning balance_minutes into v_balance;
    insert into public.gaming_credit_ledger (user_id, entry_type, amount_minutes, balance_after_minutes, reference_id)
    values (v_ref.referrer_id, 'referral_reward', cfg.referral_reward_minutes, v_balance, v_ref.id);
  end if;

  -- Optional welcome reward for the new customer (0 disables it).
  if cfg.welcome_bonus_minutes > 0 then
    update public.gaming_credit_wallets
    set balance_minutes = balance_minutes + cfg.welcome_bonus_minutes,
        total_earned_minutes = total_earned_minutes + cfg.welcome_bonus_minutes,
        updated_at = now()
    where user_id = v_ref.referee_id
    returning balance_minutes into v_balance;
    insert into public.gaming_credit_ledger (user_id, entry_type, amount_minutes, balance_after_minutes, reference_id)
    values (v_ref.referee_id, 'welcome_bonus', cfg.welcome_bonus_minutes, v_balance, v_ref.id);
  end if;

  insert into public.staff_actions (actor_id, action, target_type, target_id, before_value, after_value, note)
  values (v_actor, 'verify_referral', 'referrals', v_ref.id,
          jsonb_build_object('status', 'pending'),
          jsonb_build_object('status', 'rewarded', 'referrer_minutes', cfg.referral_reward_minutes),
          p_notes);
  return v_ref;
end $$;

create or replace function public.staff_redeem_gaming_minutes(
  p_user_id uuid,
  p_minutes integer
)
returns public.gaming_credit_wallets
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_wallet public.gaming_credit_wallets%rowtype;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_staff_member() then raise exception 'FORBIDDEN_STAFF_ONLY'; end if;
  if p_minutes is null or p_minutes <= 0 then raise exception 'INVALID_MINUTES'; end if;

  update public.gaming_credit_wallets
  set balance_minutes = balance_minutes - p_minutes,
      total_used_minutes = total_used_minutes + p_minutes,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_wallet;
  if not found then raise exception 'WALLET_MISSING'; end if;
  if v_wallet.balance_minutes < 0 then raise exception 'INSUFFICIENT_GAMING_MINUTES'; end if;

  insert into public.gaming_credit_ledger (user_id, entry_type, amount_minutes, balance_after_minutes)
  values (p_user_id, 'session_redeemed', -p_minutes, v_wallet.balance_minutes);
  insert into public.staff_actions (actor_id, action, target_type, target_id, after_value)
  values (v_actor, 'redeem_gaming_minutes', 'gaming_credit_wallets', p_user_id,
          jsonb_build_object('minutes', p_minutes, 'balance_after', v_wallet.balance_minutes));
  return v_wallet;
end $$;

-- ============ Roles (admin only; customers can never self-grant) ============
create or replace function public.grant_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_actor, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;

  insert into public.user_roles (user_id, role, granted_by)
  values (p_user_id, p_role, v_actor)
  on conflict (user_id, role) do nothing;

  insert into public.staff_actions (actor_id, action, target_type, target_id, after_value)
  values (v_actor, 'grant_role', 'user_roles', p_user_id, jsonb_build_object('role', p_role));
  insert into public.audit_logs (actor_id, event_type, severity, details)
  values (v_actor, 'role_granted',
          case when p_role = 'admin' then 'critical' else 'info' end,
          jsonb_build_object('target_user', p_user_id, 'role', p_role));
end $$;

create or replace function public.revoke_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_actor, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;
  if v_actor = p_user_id and p_role = 'admin' then
    raise exception 'CANNOT_REVOKE_OWN_ADMIN';
  end if;

  delete from public.user_roles where user_id = p_user_id and role = p_role;
  insert into public.staff_actions (actor_id, action, target_type, target_id, before_value)
  values (v_actor, 'revoke_role', 'user_roles', p_user_id, jsonb_build_object('role', p_role));
  insert into public.audit_logs (actor_id, event_type, severity, details)
  values (v_actor, 'role_revoked', 'warning',
          jsonb_build_object('target_user', p_user_id, 'role', p_role));
end $$;

-- ============ Admin settings + rewards ============
create or replace function public.admin_update_settings(
  p_min_redemption_px_millipx bigint default null,
  p_max_px_per_redemption_millipx bigint default null,
  p_store_credit_liability_limit_paise bigint default null,
  p_referral_reward_minutes integer default null,
  p_welcome_bonus_minutes integer default null,
  p_referral_claim_window_days integer default null
)
returns public.admin_settings
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_before public.admin_settings%rowtype;
  v_after public.admin_settings%rowtype;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_actor, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;
  select * into v_before from public.admin_settings where id = 1;

  update public.admin_settings set
    min_redemption_px_millipx = coalesce(p_min_redemption_px_millipx, min_redemption_px_millipx),
    max_px_per_redemption_millipx = coalesce(p_max_px_per_redemption_millipx, max_px_per_redemption_millipx),
    store_credit_liability_limit_paise = coalesce(p_store_credit_liability_limit_paise, store_credit_liability_limit_paise),
    referral_reward_minutes = coalesce(p_referral_reward_minutes, referral_reward_minutes),
    welcome_bonus_minutes = coalesce(p_welcome_bonus_minutes, welcome_bonus_minutes),
    referral_claim_window_days = coalesce(p_referral_claim_window_days, referral_claim_window_days),
    updated_at = now()
  where id = 1
  returning * into v_after;

  if v_after.min_redemption_px_millipx <= 0 or v_after.max_px_per_redemption_millipx <= 0
     or v_after.min_redemption_px_millipx > v_after.max_px_per_redemption_millipx
     or v_after.store_credit_liability_limit_paise <= 0
     or v_after.referral_reward_minutes < 0 or v_after.welcome_bonus_minutes < 0
     or v_after.referral_claim_window_days <= 0 then
    raise exception 'INVALID_SETTINGS';
  end if;

  insert into public.staff_actions (actor_id, action, target_type, target_id, before_value, after_value)
  values (v_actor, 'update_settings', 'admin_settings', null,
          to_jsonb(v_before), to_jsonb(v_after));
  return v_after;
end $$;

create or replace function public.admin_upsert_reward(
  p_reward_id uuid default null,
  p_title text default null,
  p_description text default null,
  p_category text default null,
  p_payment_type text default null,
  p_px_price_millipx bigint default null,
  p_price_paise bigint default null,
  p_stock integer default null,
  p_is_active boolean default null
)
returns public.rewards
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.rewards%rowtype;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_actor, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;

  if p_reward_id is null then
    if p_title is null or p_category is null or p_payment_type is null then
      raise exception 'MISSING_REWARD_FIELDS';
    end if;
    if p_payment_type = 'px' and (p_px_price_millipx is null or p_px_price_millipx <= 0) then
      raise exception 'PX_PRICE_REQUIRED';
    end if;
    if p_payment_type = 'store_credit' and (p_price_paise is null or p_price_paise <= 0) then
      raise exception 'PRICE_REQUIRED';
    end if;
    insert into public.rewards (title, description, category, payment_type, px_price_millipx, price_paise, stock, is_active)
    values (p_title, coalesce(p_description, ''), p_category, p_payment_type, p_px_price_millipx, p_price_paise,
            coalesce(p_stock, 0), coalesce(p_is_active, true))
    returning * into v_row;
  else
    update public.rewards set
      title = coalesce(p_title, title),
      description = coalesce(p_description, description),
      category = coalesce(p_category, category),
      payment_type = coalesce(p_payment_type, payment_type),
      px_price_millipx = coalesce(p_px_price_millipx, px_price_millipx),
      price_paise = coalesce(p_price_paise, price_paise),
      stock = coalesce(p_stock, stock),
      is_active = coalesce(p_is_active, is_active),
      updated_at = now()
    where id = p_reward_id
    returning * into v_row;
    if not found then raise exception 'REWARD_NOT_FOUND'; end if;
  end if;

  insert into public.staff_actions (actor_id, action, target_type, target_id, after_value)
  values (v_actor, 'upsert_reward', 'rewards', v_row.id, to_jsonb(v_row));
  return v_row;
end $$;

-- ============ Account deletion request ============
create or replace function public.request_account_deletion()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.profiles set deletion_requested_at = now(), updated_at = now() where id = v_user;
  insert into public.audit_logs (actor_id, event_type, severity, details)
  values (v_user, 'account_deletion_requested', 'warning', '{}'::jsonb);
end $$;

create or replace function public.cancel_account_deletion()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.profiles set deletion_requested_at = null, updated_at = now() where id = v_user;
  insert into public.audit_logs (actor_id, event_type, details)
  values (v_user, 'account_deletion_cancelled', '{}'::jsonb);
end $$;

-- ============ Admin analytics ============
create or replace function public.get_admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_result jsonb;
  v_outstanding bigint;
  v_price integer;
  v_ist_day timestamptz;
begin
  if v_admin is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.has_role(v_admin, 'admin') then raise exception 'FORBIDDEN_NOT_ADMIN'; end if;
  v_ist_day := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_price := public.current_price_paise();
  select coalesce(sum(balance_millipx), 0) into v_outstanding from public.px_wallets;

  select jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'daily_active_miners', (
      select count(distinct user_id) from public.mining_sessions
      where started_at >= v_ist_day or (claimed_at is not null and claimed_at >= v_ist_day)
    ),
    'px_earned_millipx_total', (select coalesce(sum(amount_millipx), 0) from public.px_ledger where entry_type = 'mining'),
    'px_redeemed_millipx_total', (select coalesce(sum(-amount_millipx), 0) from public.px_ledger where entry_type = 'redemption'),
    'outstanding_px_millipx', v_outstanding,
    'current_price_paise', v_price,
    'theoretical_exposure_at_current_paise', (v_outstanding * v_price) / 1000,
    'issued_store_credit_liability_paise', (select coalesce(sum(balance_paise), 0) from public.store_credit_wallets),
    'store_credit_spent_paise', (select coalesce(sum(-amount_paise), 0) from public.store_credit_ledger where entry_type = 'purchase'),
    'redemptions_count', (select count(*) from public.redemption_receipts),
    'successful_referrals', (select count(*) from public.referrals where status = 'rewarded'),
    'pending_referrals', (select count(*) from public.referrals where status = 'pending'),
    'outstanding_gaming_minutes', (select coalesce(sum(balance_minutes), 0) from public.gaming_credit_wallets),
    'low_stock_rewards', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'stock', stock)), '[]'::jsonb)
      from public.rewards where is_active and stock <= 5
    ),
    'recent_security_events', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'event_type', event_type, 'severity', severity,
                                                  'actor_id', actor_id, 'details', details, 'created_at', created_at)), '[]'::jsonb)
      from (select * from public.audit_logs where severity in ('warning', 'critical') order by created_at desc limit 10) t
    )
  ) into v_result;
  return v_result;
end $$;

-- ============ Execution grants ============
revoke execute on function public.has_role(uuid, public.app_role) from public;
revoke execute on function public.is_admin() from public;
revoke execute on function public.is_staff_member() from public;
grant execute on function public.has_role(uuid, public.app_role), public.is_admin(), public.is_staff_member() to authenticated, service_role;

revoke execute on function public.generate_referral_code() from public;
revoke execute on function public.handle_new_user() from public;

revoke execute on function
  public.start_mining_session(), public.claim_mining_session(),
  public.current_price_paise(), public.claim_referral(text),
  public.redeem_px(bigint, text), public.purchase_reward(uuid, integer, text),
  public.request_account_deletion(), public.cancel_account_deletion()
from public;
grant execute on function
  public.start_mining_session(), public.claim_mining_session(),
  public.current_price_paise(), public.claim_referral(text),
  public.redeem_px(bigint, text), public.purchase_reward(uuid, integer, text),
  public.request_account_deletion(), public.cancel_account_deletion()
to authenticated, service_role;

revoke execute on function
  public.publish_price(integer, timestamptz, text), public.price_change_preview(integer),
  public.verify_referral(uuid, text), public.staff_spend_store_credit(uuid, bigint, text, text),
  public.refund_purchase(uuid), public.staff_redeem_gaming_minutes(uuid, integer),
  public.grant_role(uuid, public.app_role), public.revoke_role(uuid, public.app_role),
  public.admin_update_settings(bigint, bigint, bigint, integer, integer, integer),
  public.admin_upsert_reward(uuid, text, text, text, text, bigint, bigint, integer, boolean),
  public.get_admin_stats()
from public;
grant execute on function
  public.publish_price(integer, timestamptz, text), public.price_change_preview(integer),
  public.verify_referral(uuid, text), public.staff_spend_store_credit(uuid, bigint, text, text),
  public.refund_purchase(uuid), public.staff_redeem_gaming_minutes(uuid, integer),
  public.grant_role(uuid, public.app_role), public.revoke_role(uuid, public.app_role),
  public.admin_update_settings(bigint, bigint, bigint, integer, integer, integer),
  public.admin_upsert_reward(uuid, text, text, text, text, bigint, bigint, integer, boolean),
  public.get_admin_stats()
to authenticated, service_role;