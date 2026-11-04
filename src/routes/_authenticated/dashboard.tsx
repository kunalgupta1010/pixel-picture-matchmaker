import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pickaxe, Wallet, Gift, Gamepad2, ArrowRight, Timer, TrendingUp } from "lucide-react";
import {
  fetchPxWallet,
  fetchStoreWallet,
  fetchGamingWallet,
  fetchCurrentSession,
  fetchCurrentPrice,
  fetchNetworkConfig,
  fmtPx,
  fmtInr,
  fmtMinutes,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — PlayXone Network" },
      { name: "description", content: "Your PX balance, mining status and store credit at a glance." },
      { property: "og:title", content: "Dashboard — PlayXone Network" },
      { property: "og:description", content: "Your PX balance, mining status and store credit at a glance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function useCountdown(deadline: string | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const ms = new Date(deadline).getTime() - now;
  if (ms <= 0) return "ready";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

function Dashboard() {
  const [pxWallet, setPxWallet] = useState<Awaited<ReturnType<typeof fetchPxWallet>> | null>(null);
  const [storeWallet, setStoreWallet] = useState<Awaited<ReturnType<typeof fetchStoreWallet>> | null>(null);
  const [gaming, setGaming] = useState<Awaited<ReturnType<typeof fetchGamingWallet>> | null>(null);
  const [session, setSession] = useState<Awaited<ReturnType<typeof fetchCurrentSession>> | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [config, setConfig] = useState<Awaited<ReturnType<typeof fetchNetworkConfig>> | null>(null);

  useEffect(() => {
    fetchPxWallet().then(setPxWallet).catch(() => {});
    fetchStoreWallet().then(setStoreWallet).catch(() => {});
    fetchGamingWallet().then(setGaming).catch(() => {});
    fetchCurrentSession().then(setSession).catch(() => {});
    fetchCurrentPrice().then(setPrice).catch(() => {});
    fetchNetworkConfig().then(setConfig).catch(() => {});
  }, []);

  const countdown = useCountdown(session?.deadline_at ?? null);
  const liveMinutes =
    session
      ? Math.min(
          ((Date.now() - new Date(session.started_at).getTime()) / 60000) | 0,
          session.max_session_minutes,
        )
      : 0;
  const liveMx = session ? (liveMinutes * session.rate_millipx_per_hour) / 60 : 0;
  const dailyPx = config
    ? ((config.daily_cap_minutes * config.mining_rate_millipx_per_hour) / 60 / 1000).toLocaleString(
        "en-IN",
        { maximumFractionDigits: 2 },
      )
    : null;

  return (
    <div className="space-y-5">
      <div className="card-surface bg-gradient-to-br from-primary/20 to-accent/10">
        <p className="text-sm text-muted-foreground">PX balance</p>
        <p className="neon-title mt-1 text-4xl text-primary">{pxWallet ? fmtPx(pxWallet.balance_millipx) : "…"}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          ≈ {price !== null && pxWallet ? fmtInr((pxWallet.balance_millipx * price) / 1000) : "…"} at current price{" "}
          {price !== null && `(${fmtInr(price)}/PX)`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="card-surface">
          <p className="text-xs text-muted-foreground">Store credit</p>
          <p className="mt-1 font-display text-xl font-semibold text-accent">
            {storeWallet ? fmtInr(storeWallet.balance_paise) : "…"}
          </p>
        </div>
        <div className="card-surface">
          <p className="text-xs text-muted-foreground">Gaming minutes</p>
          <p className="mt-1 font-display text-xl font-semibold">
            {gaming ? fmtMinutes(gaming.balance_minutes) : "…"}
          </p>
        </div>
      </div>

      {session && countdown !== "ready" ? (
        <div className="card-surface border-accent/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-accent">
              <Timer className="h-4 w-4" /> Mining in progress
            </div>
            <span className="text-xs text-muted-foreground">Earn up to {dailyPx ?? "1"} PX today</span>
          </div>
          <p className="neon-title mt-2 text-2xl">{countdown === "ready" ? "Ready to claim" : `Claim in ${countdown}`}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Accruing so far: {fmtPx(liveMx)} · {fmtMinutes(liveMinutes)}
          </p>
          <Link to="/mining" className="btn-primary mt-3 w-full">
            Open mining <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="card-surface">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Pickaxe className="h-4 w-4 text-primary" /> No active session
          </div>
          <Link to="/mining" className="btn-primary mt-3 w-full">
            Start mining <Pickaxe className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Link to="/wallet" className="card-surface transition hover:border-primary/60">
          <Wallet className="h-5 w-5 text-primary" />
          <p className="mt-2 font-medium">Redeem PX</p>
          <p className="text-xs text-muted-foreground">Convert to store credit</p>
        </Link>
        <Link to="/rewards" className="card-surface transition hover:border-primary/60">
          <Gift className="h-5 w-5 text-primary" />
          <p className="mt-2 font-medium">Rewards</p>
          <p className="text-xs text-muted-foreground">Spend PX or credit</p>
        </Link>
        <Link to="/referral" className="card-surface transition hover:border-primary/60">
          <Gamepad2 className="h-5 w-5 text-primary" />
          <p className="mt-2 font-medium">Referrals</p>
          <p className="text-xs text-muted-foreground">Earn gaming minutes</p>
        </Link>
      </div>

      {config && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <TrendingUp className="h-3.5 w-3.5 text-accent" />
          {config.network_version} · up to {dailyPx} PX per day · sessions up to
          {fmtMinutes(config.max_session_minutes)} · {config.tagline}
        </p>
      )}
    </div>
  );
}
