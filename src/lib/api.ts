import { supabase } from "@/integrations/supabase/client";

export const MILLIPX = 1000;
export const PAISE = 100;

export const fmtPx = (millipx: number) =>
  `${(millipx / MILLIPX).toLocaleString("en-IN", { maximumFractionDigits: 3 })} PX`;
export const fmtInr = (paise: number) =>
  `₹${(paise / PAISE).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtMinutes = (m: number) => {
  const h = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  return h > 0 ? `${h}h ${rest}m` : `${rest}m`;
};

export async function fetchProfile() {
  const { data, error } = await supabase.from("profiles").select("*").single();
  if (error) throw error;
  return data;
}

export async function fetchPxWallet() {
  const { data, error } = await supabase.from("px_wallets").select("*").single();
  if (error) throw error;
  return data;
}

export async function fetchStoreWallet() {
  const { data, error } = await supabase.from("store_credit_wallets").select("*").single();
  if (error) throw error;
  return data;
}

export async function fetchGamingWallet() {
  const { data, error } = await supabase.from("gaming_credit_wallets").select("*").single();
  if (error) throw error;
  return data;
}

export async function fetchCurrentSession() {
  const { data, error } = await supabase
    .from("mining_sessions")
    .select("*")
    .eq("status", "active")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchMiningHistory() {
  const { data, error } = await supabase
    .from("mining_sessions")
    .select("*")
    .eq("status", "claimed")
    .order("started_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return data ?? [];
}

export async function fetchNetworkConfig() {
  const { data, error } = await supabase.from("network_config").select("*").eq("id", 1).single();
  if (error) throw error;
  return data;
}

export async function fetchAdminSettings() {
  const { data, error } = await supabase.from("admin_settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return data;
}

export async function fetchCurrentPrice() {
  const { data, error } = await supabase.rpc("current_price_paise");
  if (error) throw error;
  return (data as number) ?? 0;
}

export async function fetchPriceHistory() {
  const { data, error } = await supabase
    .from("price_history")
    .select("*")
    .order("effective_at", { ascending: false })
    .limit(25);
  if (error) throw error;
  return data ?? [];
}

export async function fetchRewards() {
  const { data, error } = await supabase
    .from("rewards")
    .select("*")
    .eq("is_active", true)
    .order("category");
  if (error) throw error;
  return data ?? [];
}

export async function fetchMyRedemptions() {
  const { data, error } = await supabase
    .from("redemption_receipts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(15);
  if (error) throw error;
  return data ?? [];
}

export async function fetchMyPurchases() {
  const { data, error } = await supabase
    .from("purchases")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(15);
  if (error) throw error;
  return data ?? [];
}

export async function fetchStoreLedger() {
  const { data, error } = await supabase
    .from("store_credit_ledger")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data ?? [];
}

export async function fetchPxLedger() {
  const { data, error } = await supabase
    .from("px_ledger")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data ?? [];
}

export async function fetchMyReferral() {
  const { data, error } = await supabase.from("referrals").select("*").maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchReferrerProfile(referredBy: string | null) {
  if (!referredBy) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("display_name, referral_code")
    .eq("id", referredBy)
    .maybeSingle();
  if (error) return null;
  return data;
}

// Dynamic RPC name — generated types restrict supabase.rpc() to a literal union,
// so widen through unknown. SECURITY DEFINER functions enforce auth server-side.
export async function rpc(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const { data, error } = await supabase.rpc(name as Parameters<typeof supabase.rpc>[0], args as never);
  if (error) throw error;
  return data;
}

export function idemKey(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
