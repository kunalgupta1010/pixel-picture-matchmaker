import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { BadgeIndianRupee, Coins, QrCode, Receipt } from "lucide-react";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchPxWallet,
  fetchRewards,
  fetchAdminSettings,
  fetchCurrentPrice,
  fetchPriceHistory,
  fetchMyRedemptions,
  fetchPxLedger,
  fmtPx,
  fmtInr,
  idemKey,
  rpc,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({
    meta: [
      { title: "PX Wallet — PlayXone Network" },
      { name: "description", content: "Your PX balance, redemption receipts and the published price history." },
      { property: "og:title", content: "PX Wallet — PlayXone Network" },
      { property: "og:description", content: "Your PX balance, redemption receipts and the published price history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WalletPage,
});

type VoucherRow = {
  id: string;
  code: string;
  kind: string;
  px_amount_millipx: number | null;
  reward_id: string | null;
  quantity: number;
  status: string;
  expires_at: string;
};

function WalletPage() {
  const [wallet, setWallet] = useState<Awaited<ReturnType<typeof fetchPxWallet>> | null>(null);
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof fetchAdminSettings>> | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [priceRows, setPriceRows] = useState<Awaited<ReturnType<typeof fetchPriceHistory>>>([]);
  const [redemptions, setRedemptions] = useState<Awaited<ReturnType<typeof fetchMyRedemptions>>>([]);
  const [ledger, setLedger] = useState<Awaited<ReturnType<typeof fetchPxLedger>>>([]);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [rewards, setRewards] = useState<Awaited<ReturnType<typeof fetchRewards>>>([]);
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [vMode, setVMode] = useState<"px" | "reward">("px");
  const [vPx, setVPx] = useState("");
  const [vReward, setVReward] = useState("");
  const [vBusy, setVBusy] = useState(false);
  const [vMsg, setVMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  function loadVouchers() {
    supabase
      .from("redemption_vouchers")
      .select("id, code, kind, px_amount_millipx, reward_id, quantity, status, expires_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(5)
      .then(({ data }) => setVouchers((data ?? []) as VoucherRow[]), () => {});
  }

  const reload = useCallback(() => {
    fetchPxWallet().then(setWallet).catch(() => {});
    fetchAdminSettings().then(setSettings).catch(() => {});
    fetchCurrentPrice().then(setPrice).catch(() => {});
    fetchPriceHistory().then(setPriceRows).catch(() => {});
    fetchMyRedemptions().then(setRedemptions).catch(() => {});
    fetchPxLedger().then(setLedger).catch(() => {});
    fetchRewards().then(setRewards).catch(() => {});
    loadVouchers();
  }, []);

  useEffect(reload, [reload]);

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    const pxNum = parseFloat(amount);
    if (!(pxNum > 0)) {
      setMessage({ kind: "err", text: "Enter a PX amount." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const r = (await rpc("redeem_px", {
        p_px_millipx: Math.round(pxNum * 1000),
        p_idempotency_key: idemKey("redeem"),
      })) as { receipt_no: string; credit_issued_paise: number; price_paise_per_px: number };
      setMessage({
        kind: "ok",
        text: `Receipt ${r.receipt_no}: ${fmtInr(r.credit_issued_paise)} store credit added at ${fmtInr(r.price_paise_per_px)}/PX.`,
      });
      setAmount("");
      reload();
    } catch (e) {
      setMessage({ kind: "err", text: e instanceof Error ? e.message : "Redemption failed" });
    } finally {
      setBusy(false);
    }
  }

  const minPx = settings ? settings.min_redemption_px_millipx / 1000 : null;
  const maxPx = settings ? settings.max_px_per_redemption_millipx / 1000 : null;
  const estimate = price !== null && parseFloat(amount) > 0 ? fmtInr((parseFloat(amount) * price) / 1) : null;

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">PX Wallet</h1>

      <div className="card-surface bg-gradient-to-br from-primary/20 to-accent/10">
        <p className="text-sm text-muted-foreground">Balance</p>
        <p className="neon-title mt-1 text-3xl text-primary">{wallet ? fmtPx(wallet.balance_millipx) : "…"}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {price !== null && `Price today: ${fmtInr(price)} / PX`}
          {wallet && ` · lifetime earned ${fmtPx(wallet.total_earned_millipx)} · redeemed ${fmtPx(wallet.total_redeemed_millipx)}`}
        </p>
      </div>

      <div className="card-surface">
        <h2 className="flex items-center gap-2 font-display font-semibold">
          <BadgeIndianRupee className="h-5 w-5 text-accent" /> Redeem PX → store credit
        </h2>
        <form onSubmit={redeem} className="mt-3 space-y-3">
          <div className="flex gap-2">
            <input
              className="input-dark"
              type="number"
              step="0.001"
              min="0"
              placeholder={minPx ? `Min ${minPx} PX` : "PX amount"}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <button type="submit" disabled={busy} className="btn-primary whitespace-nowrap disabled:opacity-60">
              {busy ? "…" : "Redeem"}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            {estimate && `You'd get about ${estimate} in store credit. `}
            {minPx && maxPx && `Limits: ${minPx}–${maxPx} PX per redemption.`} The effective price is applied when the
            redemption completes.
          </p>
        </form>
        {message && (
          <p className={`mt-2 text-sm ${message.kind === "ok" ? "text-accent" : "text-destructive"}`}>{message.text}</p>
        )}
      </div>

      <div className="card-surface">
        <h2 className="flex items-center gap-2 font-display font-semibold">
          <Coins className="h-5 w-5 text-primary" /> Price history
        </h2>
        <div className="mt-3 space-y-1.5">
          {priceRows.length === 0 && <p className="text-sm text-muted-foreground">No published prices yet.</p>}
          {priceRows.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm">
              <span className="font-medium text-accent">{fmtInr(r.new_price_paise)} / PX</span>
              <span className="text-xs text-muted-foreground">effective {new Date(r.effective_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card-surface">
        <h2 className="flex items-center gap-2 font-display font-semibold">
          <Receipt className="h-5 w-5 text-primary" /> Redemption receipts
        </h2>
        <div className="mt-3 space-y-2">
          {redemptions.length === 0 && <p className="text-sm text-muted-foreground">No redemptions yet.</p>}
          {redemptions.map((r) => (
            <div key={r.id} className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{r.receipt_no}</span>
                <span className="text-accent">{fmtInr(r.credit_issued_paise)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {fmtPx(r.px_amount_millipx)} at {fmtInr(r.price_paise_per_px)}/PX ·{" "}
                {new Date(r.created_at).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="card-surface">
        <h2 className="font-display font-semibold">PX activity</h2>
        <div className="mt-3 space-y-1.5">
          {ledger.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
          {ledger.map((l) => (
            <div key={l.id} className="flex items-center justify-between text-sm">
              <span className="capitalize text-muted-foreground">{l.entry_type.replace("_", " ")}</span>
              <span className={l.amount_millipx > 0 ? "text-accent" : "text-destructive"}>
                {l.amount_millipx > 0 ? "+" : ""}
                {fmtPx(l.amount_millipx)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
