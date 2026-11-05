create table public.redemption_vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'PXN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('px','reward')),
  px_amount_millipx bigint,
  reward_id uuid references public.rewards(id),
  quantity integer not null default 1,
  status text not null default 'pending' check (status in ('pending','redeemed','expired')),
  redeemed_by uuid references public.profiles(id),
  redeemed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '2 hours'),
  created_at timestamptz not null default now(),
  constraint voucher_px_amount_required check (kind <> 'px' or (px_amount_millipx is not null and px_amount_millipx > 0)),
  constraint voucher_reward_required check (kind <> 'reward' or reward_id is not null)
);

create index redemption_vouchers_user_idx on public.redemption_vouchers (user_id, status);

GRANT SELECT, INSERT ON public.redemption_vouchers TO authenticated;
GRANT ALL ON public.redemption_vouchers TO service_role;

ALTER TABLE public.redemption_vouchers ENABLE ROW LEVEL SECURITY;

create policy "users read own vouchers, staff read all"
  on public.redemption_vouchers for select to authenticated
  using (user_id = auth.uid() or is_staff_member());

create policy "users create own pending vouchers"
  on public.redemption_vouchers for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

-- Staff/admin scan a customer's voucher code at the counter and settle it:
-- px vouchers convert the customer's PX at the published price and record the
-- purchase; reward vouchers pay from the customer's PX or store credit and
-- decrement stock.
create or replace function public.staff_redeem_voucher(p_code text)
returns public.redemption_vouchers
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_voucher public.redemption_vouchers%rowtype;
  v_reward public.rewards%rowtype;
  v_user uuid;
  v_px bigint;
  v_price integer;
  v_credit bigint;
  v_px_balance bigint;
  v_sc_balance bigint;
  v_purchase public.purchases%rowtype;
  v_vcode text := upper(trim(coalesce(p_code, '')));
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_staff_member() then raise exception 'FORBIDDEN_STAFF_ONLY'; end if;
  if length(v_vcode) = 0 then raise exception 'CODE_REQUIRED'; end if;

  select * into v_voucher from public.redemption_vouchers where code = v_vcode for update;
  if not found then raise exception 'VOUCHER_NOT_FOUND'; end if;
  if v_voucher.status = 'redeemed' then raise exception 'VOUCHER_ALREADY_REDEEMED'; end if;
  if v_voucher.status = 'expired' or v_voucher.expires_at < now() then
    update public.redemption_vouchers set status = 'expired' where id = v_voucher.id;
    raise exception 'VOUCHER_EXPIRED';
  end if;
  v_user := v_voucher.user_id;

  select new_price_paise into v_price
    from public.price_history where effective_at <= now() order by effective_at desc limit 1;
  if v_price is null or v_price <= 0 then raise exception 'NO_PRICE_PUBLISHED'; end if;

  if v_voucher.kind = 'px' then
    v_px := v_voucher.px_amount_millipx;
    v_credit := (v_px * v_price) / 1000;
    if v_credit <= 0 then raise exception 'CREDIT_TOO_SMALL'; end if;

    select balance_millipx into v_px_balance from public.px_wallets where user_id = v_user for update;
    if not found then raise exception 'WALLET_MISSING'; end if;
    if v_px_balance < v_px then raise exception 'INSUFFICIENT_PX'; end if;

    insert into public.purchases (receipt_no, user_id, total_paise, served_by)
    values (
      'PUR-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
        upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
      v_user, v_credit, v_actor
    ) returning * into v_purchase;
    insert into public.purchase_items (purchase_id, description, quantity, unit_price_paise, line_total_paise)
    values (v_purchase.id, 'In-store spend of ' || (v_px / 1000)::text || ' PX', 1, v_credit, v_credit);

    update public.px_wallets
      set balance_millipx = balance_millipx - v_px,
          total_redeemed_millipx = total_redeemed_millipx + v_px,
          updated_at = now()
      where user_id = v_user
      returning balance_millipx into v_px_balance;
    insert into public.px_ledger (user_id, entry_type, amount_millipx, balance_after_millipx, reference_id)
    values (v_user, 'in_store_spend', -v_px, v_px_balance, v_voucher.id);
  else
    select * into v_reward from public.rewards where id = v_voucher.reward_id for update;
    if not found then raise exception 'REWARD_NOT_FOUND'; end if;
    if not v_reward.is_active then raise exception 'REWARD_INACTIVE'; end if;
    if v_reward.stock < v_voucher.quantity then raise exception 'OUT_OF_STOCK'; end if;

    if v_reward.payment_type = 'px' then
      v_px := v_reward.px_price_millipx * v_voucher.quantity;
      select balance_millipx into v_px_balance from public.px_wallets where user_id = v_user for update;
      if not found then raise exception 'WALLET_MISSING'; end if;
      if v_px_balance < v_px then raise exception 'INSUFFICIENT_PX'; end if;
      update public.px_wallets
        set balance_millipx = balance_millipx - v_px,
            total_redeemed_millipx = total_redeemed_millipx + v_px,
            updated_at = now()
        where user_id = v_user
        returning balance_millipx into v_px_balance;
      insert into public.px_ledger (user_id, entry_type, amount_millipx, balance_after_millipx, reference_id)
      values (v_user, 'in_store_spend', -v_px, v_px_balance, v_voucher.id);
      v_credit := null;
    else
      v_credit := v_reward.price_paise * v_voucher.quantity;
      select balance_paise into v_sc_balance from public.store_credit_wallets where user_id = v_user for update;
      if not found then raise exception 'WALLET_MISSING'; end if;
      if v_sc_balance < v_credit then raise exception 'INSUFFICIENT_STORE_CREDIT'; end if;
    end if;

    insert into public.purchases (receipt_no, user_id, total_paise, served_by)
    values (
      'PUR-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
        upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
      v_user, coalesce(v_credit, 0), v_actor
    ) returning * into v_purchase;
    insert into public.purchase_items (purchase_id, reward_id, description, quantity, unit_price_paise, line_total_paise)
    values (
      v_purchase.id, v_reward.id, v_reward.title, v_voucher.quantity,
      coalesce(v_reward.price_paise, (v_reward.px_price_millipx * v_price) / 1000),
      coalesce(v_credit, 0)
    );
    update public.rewards set stock = stock - v_voucher.quantity, updated_at = now() where id = v_reward.id;

    if v_credit is not null then
      update public.store_credit_wallets
        set balance_paise = balance_paise - v_credit,
            total_spent_paise = total_spent_paise + v_credit,
            updated_at = now()
        where user_id = v_user
        returning balance_paise into v_sc_balance;
      insert into public.store_credit_ledger (user_id, entry_type, amount_paise, balance_after_paise, reference_id, description)
      values (v_user, 'purchase', -v_credit, v_sc_balance, v_purchase.id,
              v_reward.title || ' x' || v_voucher.quantity || ' (in-store)');
    end if;
  end if;

  update public.redemption_vouchers
    set status = 'redeemed', redeemed_by = v_actor, redeemed_at = now()
    where id = v_voucher.id
    returning * into v_voucher;

  insert into public.staff_actions (actor_id, action, target_type, target_id, after_value, note)
  values (v_actor, 'redeem_voucher', 'redemption_vouchers', v_voucher.id, to_jsonb(v_voucher), v_vcode);

  return v_voucher;
end $$;

revoke execute on function public.staff_redeem_voucher(text) from public;
grant execute on function public.staff_redeem_voucher(text) to authenticated, service_role;