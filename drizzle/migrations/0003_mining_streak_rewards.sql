-- Streak bonus entries are now allowed in the gaming ledger
alter table public.gaming_credit_ledger drop constraint gaming_entry_type;
alter table public.gaming_credit_ledger add constraint gaming_entry_type
  check (entry_type in ('referral_reward', 'welcome_bonus', 'session_redeemed', 'expiry', 'reversal', 'streak_bonus'));

-- Consecutive-day mining streak, counted in Asia/Kolkata calendar days.
-- A streak survives until the member misses a full day; the most recent
-- claim may be yesterday (today not yet mined) without breaking it.
create or replace function public.get_mining_streak()
returns integer
language plpgsql stable security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_anchor date;
  d date;
begin
  if v_user is null then return 0; end if;
  select max(d) into v_anchor from (
    select distinct (claimed_at at time zone 'Asia/Kolkata')::date as d
    from public.mining_sessions
    where user_id = v_user and status = 'claimed'
  ) s;
  if v_anchor is null then return 0; end if;
  if v_anchor < v_today - 1 then return 0; end if;
  d := v_anchor;
  while exists (
    select 1 from public.mining_sessions
    where user_id = v_user and status = 'claimed'
      and (claimed_at at time zone 'Asia/Kolkata')::date = d
  ) loop
    d := d - 1;
  end loop;
  return (v_anchor - d)::integer;
end $$;

-- Claim now also pays streak bonus gaming minutes: every 7 consecutive
-- mining days adds 30 minutes, every 14 adds 60 minutes.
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
  v_streak integer;
  v_bonus integer;
  v_gbalance integer;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_s from public.mining_sessions
  where user_id = v_user and status = 'active'
  for update;
  if not found then raise exception 'NO_ACTIVE_SESSION'; end if;

  -- Early claims allowed: the user may cash out at any moment after one
  -- full minute of mining; the daily cap and session length still bound earnings.
  v_elapsed_min := floor(extract(epoch from (now() - v_s.started_at)) / 60)::integer;
  if v_elapsed_min < 1 then raise exception 'TOO_EARLY'; end if;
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

  -- Streak bonus: 7 consecutive mining days -> 30 min free gaming, 14 -> 60 min.
  v_streak := public.get_mining_streak();
  if v_streak > 0 and v_streak % 7 = 0 then
    v_bonus := case when v_streak % 14 = 0 then 60 else 30 end;
    update public.gaming_credit_wallets
    set balance_minutes = balance_minutes + v_bonus,
        total_earned_minutes = total_earned_minutes + v_bonus,
        updated_at = now()
    where user_id = v_user
    returning balance_minutes into v_gbalance;
    insert into public.gaming_credit_ledger (user_id, entry_type, amount_minutes, balance_after_minutes, reference_id)
    values (v_user, 'streak_bonus', v_bonus, v_gbalance, v_s.id);
  end if;

  return v_s;
end $$;

revoke execute on function public.get_mining_streak() from public;
grant execute on function public.get_mining_streak() to authenticated, service_role;