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

  return v_s;
end $$;