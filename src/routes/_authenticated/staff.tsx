import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, Users, Gamepad2, IndianRupee, Undo2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fmtInr, fmtMinutes, rpc } from "@/lib/api";

export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({
    meta: [
      { title: "Staff — PlayXone Network" },
      { name: "description", content: "PlayXone staff console." },
      { property: "og:title", content: "Staff — PlayXone Network" },
      { property: "og:description", content: "PlayXone staff console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StaffPage,
});

type Tab = "referrals" | "gaming" | "credit" | "refunds";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "referrals", label: "Referrals", icon: Users },
  { id: "gaming", label: "Gaming time", icon: Gamepad2 },
  { id: "credit", label: "Store credit", icon: IndianRupee },
  { id: "refunds", label: "Refunds", icon: Undo2 },
];

type ReferralRow = {
  id: string;
  code_used: string;
  status: string;
  created_at: string;
  referee?: { display_name: string | null; email: string | null } | null;
};

function StaffPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("referrals");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    // Staff-only probe: reading pending referrals requires the staff role (RLS).
    supabase
      .from("referrals")
      .select("id")
      .limit(1)
      .then(
        ({ error }) => setAllowed(!error),
      );
  }, []);

  if (allowed === null) return <p className="text-sm text-muted-foreground">Checking access…</p>;
  if (!allowed)
    return (
      <div className="card-surface text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
        <p className="mt-2 font-display font-semibold">Staff access required</p>
        <p className="mt-1 text-sm text-muted-foreground">Your account doesn't have the staff role.</p>
      </div>
    );

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">Staff console</h1>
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
      {tab === "referrals" && <ReferralsTab setMsg={setMsg} />}
      {tab === "gaming" && <GamingTab setMsg={setMsg} />}
      {tab === "credit" && <CreditTab setMsg={setMsg} />}
      {tab === "refunds" && <RefundsTab setMsg={setMsg} />}
    </div>
  );
}

type Msg = (m: { kind: "ok" | "err"; text: string } | null) => void;

async function userIdByEmail(email: string): Promise<string> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", email.trim().toLowerCase())
    .maybeSingle();
  if (error || !data) throw new Error("No profile found for that email");
  return (data as { id: string }).id;
}

function ReferralsTab({ setMsg }: { setMsg: Msg }) {
  const [rows, setRows] = useState<ReferralRow[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    supabase
      .from("referrals")
      .select("id, code_used, status, created_at, referee:profiles!referrals_referee_id_fkey(display_name, email)")
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }) => setRows((data ?? []) as ReferralRow[]))
      .catch(() => {});
  }, []);
  useEffect(reload, [reload]);

  async function verify(id: string) {
    setBusy(true);
    setMsg(null);
    try {
      await rpc("verify_referral", { p_referral_id: id });
      setMsg({ kind: "ok", text: "Referral verified — reward queued for the referrer." });
      reload();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Verify failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface">
      <h2 className="font-display font-semibold">Referrals to verify</h2>
      <p className="mt-1 text-xs text-muted-foreground">Verify only after the referred member's first paid visit at the counter.</p>
      <div className="mt-3 space-y-2">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No referrals yet.</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            <div>
              <p className="font-medium">{r.referee?.display_name ?? r.referee?.email ?? "Member"}</p>
              <p className="text-xs text-muted-foreground">
                code {r.code_used} · {new Date(r.created_at).toLocaleDateString()} · {r.status}
              </p>
            </div>
            {r.status === "pending" && (
              <button onClick={() => verify(r.id)} disabled={busy} className="btn-primary text-xs disabled:opacity-60">
                Verify
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function GamingTab({ setMsg }: { setMsg: Msg }) {
  const [email, setEmail] = useState("");
  const [minutes, setMinutes] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const userId = await userIdByEmail(email);
      await rpc("staff_redeem_gaming_minutes", { p_user_id: userId, p_minutes: parseInt(minutes) });
      setMsg({ kind: "ok", text: `Used ${fmtMinutes(parseInt(minutes))} from that member's gaming balance.` });
      setMinutes("");
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface">
      <h2 className="font-display font-semibold">Counter: use gaming minutes</h2>
      <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
        <input className="input-dark flex-1" type="email" placeholder="member@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input-dark w-28" type="number" min="1" placeholder="Minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
        <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60">Use</button>
      </form>
    </div>
  );
}

function CreditTab({ setMsg }: { setMsg: Msg }) {
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const userId = await userIdByEmail(email);
      await rpc("staff_spend_store_credit", {
        p_user_id: userId,
        p_amount_paise: Math.round(parseFloat(amount) * 100),
        p_description: description || "Counter purchase",
      });
      setMsg({ kind: "ok", text: `Charged ${fmtInr(Math.round(parseFloat(amount) * 100))} from store credit.` });
      setAmount("");
      setDescription("");
    } catch (e2) {
      setMsg({ kind: "err", text: e2 instanceof Error ? e2.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface">
      <h2 className="font-display font-semibold">Counter: charge store credit</h2>
      <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
        <input className="input-dark flex-1" type="email" placeholder="member@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input-dark w-28" type="number" step="0.01" placeholder="₹ amount" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <input className="input-dark w-40" placeholder="What for?" value={description} onChange={(e) => setDescription(e.target.value)} />
        <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60">Charge</button>
      </form>
    </div>
  );
}

function RefundsTab({ setMsg }: { setMsg: Msg }) {
  const [rows, setRows] = useState<{ id: string; receipt_no: string; total_paise: number; status: string; created_at: string }[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    supabase
      .from("purchases")
      .select("id, receipt_no, total_paise, status, created_at")
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setRows(data ?? []))
      .catch(() => {});
  }, []);
  useEffect(reload, [reload]);

  async function refund(id: string) {
    setBusy(true);
    setMsg(null);
    try {
      await rpc("refund_purchase", { p_purchase_id: id });
      setMsg({ kind: "ok", text: "Purchase refunded to store credit." });
      reload();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Refund failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface">
      <h2 className="font-display font-semibold">Recent purchases</h2>
      <div className="mt-3 space-y-2">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No purchases yet.</p>}
        {rows.map((p) => (
          <div key={p.id} className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            <div>
              <span className="font-medium">{p.receipt_no}</span>
              <p className="text-xs text-muted-foreground">
                {new Date(p.created_at).toLocaleString()} · {p.status}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-accent">{fmtInr(p.total_paise)}</span>
              {p.status === "completed" && (
                <button onClick={() => refund(p.id)} disabled={busy} className="btn-ghost text-xs">
                  Refund
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
