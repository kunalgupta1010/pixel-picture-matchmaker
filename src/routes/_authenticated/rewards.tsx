import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Gift, ShoppingBag } from "lucide-react";
import {
  fetchRewards,
  fetchStoreWallet,
  fetchStoreLedger,
  fetchMyPurchases,
  fmtPx,
  fmtInr,
  idemKey,
  rpc,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/rewards")({
  head: () => ({
    meta: [
      { title: "Rewards — PlayXone Network" },
      { name: "description", content: "Redeem your PX or store credit for snacks, drinks and gaming time." },
      { property: "og:title", content: "Rewards — PlayXone Network" },
      { property: "og:description", content: "Redeem your PX or store credit for snacks, drinks and gaming time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RewardsPage,
});

type Reward = Awaited<ReturnType<typeof fetchRewards>>[number];

function RewardsPage() {
  const [rewards, setRewards] = useState<Awaited<ReturnType<typeof fetchRewards>>>([]);
  const [storeWallet, setStoreWallet] = useState<Awaited<ReturnType<typeof fetchStoreWallet>> | null>(null);
  const [ledger, setLedger] = useState<Awaited<ReturnType<typeof fetchStoreLedger>>>([]);
  const [purchases, setPurchases] = useState<Awaited<ReturnType<typeof fetchMyPurchases>>>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const reload = useCallback(() => {
    fetchRewards().then(setRewards).catch(() => {});
    fetchStoreWallet().then(setStoreWallet).catch(() => {});
    fetchStoreLedger().then(setLedger).catch(() => {});
    fetchMyPurchases().then(setPurchases).catch(() => {});
  }, []);

  useEffect(reload, [reload]);

  async function buy(r: Reward) {
    setBusyId(r.id);
    setMessage(null);
    try {
      const p = await rpc("purchase_reward", {
        p_reward_id: r.id,
        p_quantity: 1,
        p_idempotency_key: idemKey("reward"),
      });
      const row = p as { receipt_no: string; total_paise: number };
      setMessage({
        kind: "ok",
        text: `Purchased! Receipt ${row.receipt_no}${r.payment_type === "px" ? " (paid in PX)" : ` for ${fmtInr(row.total_paise)}`}. Show it at the counter.`,
      });
      reload();
    } catch (e) {
      setMessage({ kind: "err", text: e instanceof Error ? e.message : "Purchase failed" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">Rewards</h1>
      {storeWallet && (
        <p className="text-sm text-muted-foreground">
          Store credit: <span className="font-semibold text-accent">{fmtInr(storeWallet.balance_paise)}</span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {rewards.length === 0 && <p className="text-sm text-muted-foreground">No rewards published yet.</p>}
        {rewards.map((r) => {
          const affordable = r.payment_type === "px";
          return (
            <div key={r.id} className="card-surface flex flex-col">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{r.category.replace("_", " ")}</span>
              <h2 className="mt-1 font-display font-semibold">{r.title}</h2>
              {r.description && <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>}
              <p className="mt-2 font-semibold text-primary">
                {r.payment_type === "px" ? fmtPx(r.px_price_millipx!) : fmtInr(r.price_paise!)}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {r.payment_type === "px" ? "per item" : "store credit per item"}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">{r.stock > 0 ? `${r.stock} in stock` : "Out of stock"}</p>
              <button
                onClick={() => buy(r)}
                disabled={busyId === r.id || r.stock <= 0}
                className="btn-primary mt-3 w-full text-sm disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                {busyId === r.id ? "Buying…" : r.payment_type === "px" ? "Buy with PX" : "Buy with credit"}
              </button>
            </div>
          );
        })}
      </div>

      {message && (
        <p className={`text-sm ${message.kind === "ok" ? "text-accent" : "text-destructive"}`}>{message.text}</p>
      )}

      <div className="card-surface">
        <h2 className="flex items-center gap-2 font-display font-semibold">
          <Gift className="h-5 w-5 text-primary" /> My purchases
        </h2>
        <div className="mt-3 space-y-2">
          {purchases.length === 0 && <p className="text-sm text-muted-foreground">No purchases yet.</p>}
          {purchases.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
              <div>
                <span className="font-medium">{p.receipt_no}</span>
                <p className="text-xs text-muted-foreground">
                  {new Date(p.created_at).toLocaleString()} · {p.status}
                </p>
              </div>
              <span className="text-accent">{fmtInr(p.total_paise)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card-surface">
        <h2 className="font-display font-semibold">Credit activity</h2>
        <div className="mt-3 space-y-1.5">
          {ledger.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
          {ledger.map((l) => (
            <div key={l.id} className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {l.description || l.entry_type.replace("_", " ")}
                <span className="ml-2 text-xs">{new Date(l.created_at).toLocaleDateString()}</span>
              </span>
              <span className={l.amount_paise > 0 ? "text-accent" : "text-destructive"}>
                {l.amount_paise > 0 ? "+" : ""}
                {fmtInr(l.amount_paise)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
