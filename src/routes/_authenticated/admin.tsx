import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, TrendingUp, Settings, Gift, Users, BarChart3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAdminSettings, fetchCurrentPrice, fetchPriceHistory, fmtInr, fmtMinutes, fmtPx, rpc } from "@/lib/api";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — PlayXone Network" },
      { name: "description", content: "PlayXone admin console." },
      { property: "og:title", content: "Admin — PlayXone Network" },
      { property: "og:description", content: "PlayXone admin console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Tab = "price" | "settings" | "rewards" | "roles" | "stats";

const TABS: { id: Tab; label: string; icon: typeof TrendingUp }[] = [
  { id: "price", label: "Price", icon: TrendingUp },
  { id: "settings", label: "Limits", icon: Settings },
  { id: "rewards", label: "Rewards", icon: Gift },
  { id: "roles", label: "Roles", icon: Users },
  { id: "stats", label: "Stats", icon: BarChart3 },
];

function AdminPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("price");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    // Backend-enforced: get_admin_stats is admin-only; a permission error means not admin.
    rpc("get_admin_stats")
      .then(() => setAllowed(true))
      .catch(() => setAllowed(false));
  }, []);

  if (allowed === null) return <p className="text-sm text-muted-foreground">Checking access…</p>;
  if (!allowed)
    return (
      <div className="card-surface text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
        <p className="mt-2 font-display font-semibold">Admin access required</p>
        <p className="mt-1 text-sm text-muted-foreground">Your account doesn't have the admin role.</p>
      </div>
    );

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">Admin console</h1>
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${tab === id ? "bg-primary text-white" : "border border-border text-muted-foreground"}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      {msg && <p className={`text-sm ${msg.kind === "ok" ? "text-accent" : "text-destructive"}`}>{msg.text}</p>}
      {tab === "price" && <PriceTab setMsg={setMsg} />}
      {tab === "settings" && <SettingsTab setMsg={setMsg} />}
      {tab === "rewards" && <RewardsTab setMsg={setMsg} />}
      {tab === "roles" && <RolesTab setMsg={setMsg} />}
      {tab === "stats" && <StatsTab />}
    </div>
  );
}

type Msg = (m: { kind: "ok" | "err"; text: string } | null) => void;

function PriceTab({ setMsg }: { setMsg: Msg }) {
  const [price, setPrice] = useState<number | null>(null);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof fetchPriceHistory>>>([]);
  const [rupees, setRupees] = useState("");
  const [effectiveAt, setEffectiveAt] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    fetchCurrentPrice().then(setPrice).catch(() => {});
    fetchPriceHistory().then(setRows).catch(() => {});
  }, []);
  useEffect(reload, [reload]);

  async function doPreview() {
    setBusy(true);
    setMsg(null);
    try {
      const p = await rpc("price_change_preview", { p_new_price_paise: Math.round(parseFloat(rupees) * 100) });
      setPreview(JSON.stringify(p, null, 2));
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Preview failed" });
    } finally {
      setBusy(false);
    }
  }

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await rpc("publish_price", {
        p_new_price_paise: Math.round(parseFloat(rupees) * 100),
        p_effective_at: new Date(effectiveAt).toISOString(),
        p_note: note || null,
      });
      setMsg({ kind: "ok", text: "Price published." });
      setPreview(null);
      setRupees("");
      reload();
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Publish failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card-surface">
        <p className="text-sm text-muted-foreground">Currently effective price</p>
        <p className="neon-title text-2xl text-accent">{price !== null ? fmtInr(price) : "…"}</p>
      </div>
      <div className="card-surface">
        <h2 className="font-display font-semibold">Publish new price</h2>
        <form onSubmit={publish} className="mt-3 space-y-3">
          <input
            className="input-dark"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Price in ₹ per PX (e.g. 1.50)"
            value={rupees}
            onChange={(e) => setRupees(e.target.value)}
            required
          />
          <input
            className="input-dark"
            type="datetime-local"
            value={effectiveAt}
            onChange={(e) => setEffectiveAt(e.target.value)}
            required
          />
          <input className="input-dark" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" onClick={doPreview} disabled={busy || !rupees} className="btn-ghost text-sm disabled:opacity-50">
              Preview impact
            </button>
            <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60">
              {busy ? "…" : "Publish"}
            </button>
          </div>
        </form>
        {preview && (
          <pre className="mt-3 max-h-56 overflow-auto rounded-lg bg-muted p-3 text-xs">{preview}</pre>
        )}
      </div>
      <div className="card-surface">
        <h2 className="font-display font-semibold">Price history</h2>
        <div className="mt-3 space-y-1.5">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm">
              <span className="text-accent">
                {fmtInr(r.new_price_paise)} / PX {r.previous_price_paise != null && <span className="text-xs text-muted-foreground">(was {fmtInr(r.previous_price_paise)})</span>}
              </span>
              <span className="text-xs text-muted-foreground">effective {new Date(r.effective_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingsTab({ setMsg }: { setMsg: Msg }) {
  const [s, setS] = useState<Awaited<ReturnType<typeof fetchAdminSettings>> | null>(null);
  const [minPx, setMinPx] = useState("");
  const [maxPx, setMaxPx] = useState("");
  const [liability, setLiability] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchAdminSettings().then((v) => {
      setS(v);
      setMinPx(String(v.min_redemption_px_millipx / 1000));
      setMaxPx(String(v.max_px_per_redemption_millipx / 1000));
      setLiability(String(v.store_credit_liability_limit_paise / 100));
    }).catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await rpc("admin_update_settings", {
        p_min_redemption_px_millipx: Math.round(parseFloat(minPx) * 1000),
        p_max_px_per_redemption_millipx: Math.round(parseFloat(maxPx) * 1000),
        p_store_credit_liability_limit_paise: Math.round(parseFloat(liability) * 100),
      });
      setMsg({ kind: "ok", text: "Limits saved." });
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Save failed" });
    } finally {
      setBusy(false);
    }
  }

  if (!s) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <div className="card-surface">
      <h2 className="font-display font-semibold">Network limits</h2>
      <form onSubmit={save} className="mt-3 space-y-3">
        <label className="block text-sm text-muted-foreground">
          Min redemption (PX)
          <input className="input-dark mt-1" type="number" step="0.001" value={minPx} onChange={(e) => setMinPx(e.target.value)} required />
        </label>
        <label className="block text-sm text-muted-foreground">
          Max PX per redemption
          <input className="input-dark mt-1" type="number" step="0.001" value={maxPx} onChange={(e) => setMaxPx(e.target.value)} required />
        </label>
        <label className="block text-sm text-muted-foreground">
          Store-credit liability limit (₹)
          <input className="input-dark mt-1" type="number" step="0.01" value={liability} onChange={(e) => setLiability(e.target.value)} required />
        </label>
        <p className="text-xs text-muted-foreground">Current referral reward: {s.referral_reward_minutes} min · welcome bonus: {s.welcome_bonus_minutes} min · claim window: {s.referral_claim_window_days} days (edit via backend settings).</p>
        <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60">
          {busy ? "Saving…" : "Save limits"}
        </button>
      </form>
    </div>
  );
}

type RewardRow = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  payment_type: string;
  px_price_millipx: number | null;
  price_paise: number | null;
  stock: number;
};

function RewardsTab({ setMsg }: { setMsg: Msg }) {
  const [rows, setRows] = useState<RewardRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", category: "snack", payment_type: "px", px: "", inr: "", stock: "10" });

  const reload = useCallback(() => {
    supabase.from("rewards").select("*").order("created_at", { ascending: false }).limit(30)
      .then(({ data }) => setRows((data ?? []) as RewardRow[]), () => {});
  }, []);
  useEffect(reload, [reload]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await rpc("admin_upsert_reward", {
        p_title: form.title,
        p_description: form.description || null,
        p_category: form.category,
        p_payment_type: form.payment_type,
        p_px_price_millipx: form.payment_type === "px" ? Math.round(parseFloat(form.px) * 1000) : null,
        p_price_paise: form.payment_type === "store_credit" ? Math.round(parseFloat(form.inr) * 100) : null,
        p_stock: parseInt(form.stock) || 0,
        p_is_active: true,
      });
      setMsg({ kind: "ok", text: "Reward saved." });
      setForm({ ...form, title: "", description: "", px: "", inr: "" });
      reload();
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Save failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card-surface">
        <h2 className="font-display font-semibold">Add reward</h2>
        <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
          <input className="input-dark" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <input className="input-dark" placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <select className="input-dark" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {["snack", "drink", "gaming_time", "billiards", "cafe", "combo"].map((c) => (
              <option key={c} value={c}>{c.replace("_", " ")}</option>
            ))}
          </select>
          <select className="input-dark" value={form.payment_type} onChange={(e) => setForm({ ...form, payment_type: e.target.value })}>
            <option value="px">Paid in PX</option>
            <option value="store_credit">Paid in store credit</option>
          </select>
          {form.payment_type === "px" ? (
            <input className="input-dark" type="number" step="0.001" placeholder="Price in PX" value={form.px} onChange={(e) => setForm({ ...form, px: e.target.value })} required />
          ) : (
            <input className="input-dark" type="number" step="0.01" placeholder="Price in ₹" value={form.inr} onChange={(e) => setForm({ ...form, inr: e.target.value })} required />
          )}
          <input className="input-dark" type="number" placeholder="Stock" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} required />
          <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60 sm:col-span-2">
            {busy ? "Saving…" : "Save reward"}
          </button>
        </form>
      </div>
      <div className="card-surface">
        <h2 className="font-display font-semibold">Rewards</h2>
        <div className="mt-3 space-y-1.5">
          {rows.map((r) => (
            <div key={String(r.id)} className="flex items-center justify-between text-sm">
              <span>
                {String(r.title)} <span className="text-xs text-muted-foreground">{String(r.category).replace("_", " ")}</span>
              </span>
              <span className="text-primary">
                {r.payment_type === "px" ? fmtPx(Number(r.px_price_millipx)) : fmtInr(Number(r.price_paise))}
                <span className="ml-2 text-xs text-muted-foreground">stock {String(r.stock)}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RolesTab({ setMsg }: { setMsg: Msg }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("staff");
  const [busy, setBusy] = useState(false);

  async function findUser() {
    const { data, error } = await supabase.from("profiles").select("id").eq("email", email.trim().toLowerCase()).maybeSingle();
    if (error || !data) throw new Error("No profile found for that email");
    return (data as { id: string }).id;
  }

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const userId = await findUser();
      await rpc(role === "staff" ? "grant_role" : "grant_role", { p_user_id: userId, p_role: role });
      setMsg({ kind: "ok", text: `Granted ${role} to ${email}.` });
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const userId = await findUser();
      await rpc("revoke_role", { p_user_id: userId, p_role: role });
      setMsg({ kind: "ok", text: `Revoked ${role} from ${email}.` });
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface">
      <h2 className="font-display font-semibold">Grant or revoke a role</h2>
      <p className="mt-1 text-xs text-muted-foreground">Look the member up by their account email. Roles: staff, admin.</p>
      <form onSubmit={apply} className="mt-3 flex flex-wrap gap-2">
        <input className="input-dark flex-1" type="email" placeholder="member@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <select className="input-dark w-28" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="staff">staff</option>
          <option value="admin">admin</option>
        </select>
        <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60">Grant</button>
        <button type="button" onClick={revoke} disabled={busy} className="btn-ghost text-sm">Revoke</button>
      </form>
    </div>
  );
}

function StatsTab() {
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    rpc("get_admin_stats")
      .then((v) => setStats(v as Record<string, unknown>))
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load stats"));
  }, []);

  if (err) return <p className="text-sm text-destructive">{err}</p>;
  if (!stats) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const n = (k: string) => Number(stats[k] ?? 0);
  const cards: { label: string; value: string }[] = [
    { label: "Members signed up", value: String(n("total_users")) },
    { label: "Mining today", value: String(n("daily_active_miners")) },
    { label: "PX price", value: `${fmtInr(n("current_price_paise"))} / PX` },
    { label: "PX mined (all time)", value: fmtPx(n("px_earned_millipx_total")) },
    { label: "PX redeemed", value: fmtPx(n("px_redeemed_millipx_total")) },
    { label: "Outstanding PX held", value: fmtPx(n("outstanding_px_millipx")) },
    { label: "Exposure at current price", value: fmtInr(n("theoretical_exposure_at_current_paise")) },
    { label: "Store-credit liability", value: fmtInr(n("issued_store_credit_liability_paise")) },
    { label: "Store credit spent", value: fmtInr(n("store_credit_spent_paise")) },
    { label: "PX redemptions", value: String(n("redemptions_count")) },
    { label: "Referrals rewarded / pending", value: `${n("successful_referrals")} / ${n("pending_referrals")}` },
    { label: "Gaming minutes outstanding", value: fmtMinutes(n("outstanding_gaming_minutes")) },
  ];
  const lowStock = (stats["low_stock_rewards"] ?? []) as { id: string; title: string; stock: number }[];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="card-surface p-3">
            <p className="text-xs text-muted-foreground">{c.label}</p>
            <p className="neon-title mt-1 text-lg">{c.value}</p>
          </div>
        ))}
      </div>
      {lowStock.length > 0 && (
        <div className="card-surface">
          <h2 className="font-display font-semibold">Low stock rewards</h2>
          <div className="mt-2 space-y-1 text-sm">
            {lowStock.map((r) => (
              <div key={r.id} className="flex justify-between">
                <span>{r.title}</span>
                <span className="text-destructive">{r.stock} left</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
