import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldAlert, Users, Gamepad2, IndianRupee, Undo2, ScanLine } from "lucide-react";
import jsQR from "jsqr";
import { supabase } from "@/integrations/supabase/client";
import { fmtInr, fmtMinutes, fmtPx, rpc } from "@/lib/api";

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

type Tab = "scan" | "referrals" | "gaming" | "credit" | "refunds";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "scan", label: "Scan & redeem", icon: ScanLine },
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
      {tab === "scan" && <ScanTab setMsg={setMsg} />}
      {tab === "referrals" && <ReferralsTab setMsg={setMsg} />}
      {tab === "gaming" && <GamingTab setMsg={setMsg} />}
      {tab === "credit" && <CreditTab setMsg={setMsg} />}
      {tab === "refunds" && <RefundsTab setMsg={setMsg} />}
    </div>
  );
}

type Msg = (m: { kind: "ok" | "err"; text: string } | null) => void;

const VOUCHER_ERRORS: Record<string, string> = {
  VOUCHER_NOT_FOUND: "Code not found — ask the member to open the QR again.",
  VOUCHER_ALREADY_REDEEMED: "This code was already redeemed.",
  VOUCHER_EXPIRED: "This code expired — the member must generate a new one.",
  INSUFFICIENT_PX: "Member doesn't have enough PX for this voucher.",
  INSUFFICIENT_STORE_CREDIT: "Member doesn't have enough store credit.",
  OUT_OF_STOCK: "That reward is out of stock.",
  FORBIDDEN_STAFF_ONLY: "Staff access required.",
};

function ScanTab({ setMsg }: { setMsg: Msg }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  function stopScan() {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  useEffect(() => {
    if (scanning && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play();
    }
  }, [scanning]);

  // Stop the camera when the tab unmounts.
  useEffect(() => () => stopScan(), []);

  async function redeem(raw: string) {
    const c = raw.trim().toUpperCase();
    if (!c || busy) return;
    setBusy(true);
    setMsg(null);
    setResult(null);
    try {
      const v = (await rpc("staff_redeem_voucher", { p_code: c })) as {
        code: string;
        kind: string;
        px_amount_millipx: number | null;
        user_id: string;
      };
      let who = "member";
      const { data: p } = await supabase.from("profiles").select("display_name, email").eq("id", v.user_id).maybeSingle();
      if (p) {
        const row = p as { display_name: string | null; email: string | null };
        who = row.display_name || row.email || who;
      }
      setResult(`✓ Redeemed ${v.kind === "px" ? fmtPx(Number(v.px_amount_millipx)) : "reward"} for ${who}.`);
      setCode("");
    } catch (e) {
      const m = e instanceof Error ? e.message : "Redeem failed";
      setMsg({ kind: "err", text: VOUCHER_ERRORS[m] ?? m });
    } finally {
      setBusy(false);
    }
  }

  async function startScan() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const found = jsQR(img.data, img.width, img.height);
            if (found?.data) {
              stopScan();
              void redeem(found.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      stopScan();
      setMsg({ kind: "err", text: "Camera unavailable — type the code below instead." });
    }
  }

  return (
    <div className="space-y-4">
      <div className="card-surface">
        <h2 className="font-display font-semibold">Scan a member's QR</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Point the camera at the member's voucher code — it redeems automatically.
        </p>
        {!scanning ? (
          <button onClick={startScan} disabled={busy} className="btn-primary mt-3 w-full text-sm disabled:opacity-60">
            Open camera
          </button>
        ) : (
          <div className="mt-3 space-y-2">
            <video ref={videoRef} className="w-full rounded-lg" playsInline muted />
            <button onClick={stopScan} className="btn-ghost w-full text-sm">
              Stop camera
            </button>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
        {busy && <p className="mt-2 text-sm text-muted-foreground">Settling…</p>}
        {result && <p className="mt-2 text-sm text-accent">{result}</p>}
      </div>
      <div className="card-surface">
        <h2 className="font-display font-semibold">Type the code instead</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void redeem(code);
          }}
          className="mt-3 flex gap-2"
        >
          <input
            className="input-dark flex-1 font-mono uppercase"
            placeholder="PXN-XXXXXX"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button type="submit" disabled={busy} className="btn-primary text-sm disabled:opacity-60">
            Redeem
          </button>
        </form>
      </div>
    </div>
  );
}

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
      .then(({ data }) => setRows((data ?? []) as ReferralRow[]), () => {});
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
      .then(({ data }) => setRows((data ?? []) as typeof rows), () => {});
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
