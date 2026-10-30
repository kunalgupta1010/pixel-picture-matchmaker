import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Pickaxe, Coins, Timer } from "lucide-react";
import {
  fetchCurrentSession,
  fetchMiningHistory,
  fetchNetworkConfig,
  fmtPx,
  fmtMinutes,
  rpc,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/mining")({
  head: () => ({
    meta: [
      { title: "Mining — PlayXone Network" },
      { name: "description", content: "Start a PX mining session and claim your earnings." },
      { property: "og:title", content: "Mining — PlayXone Network" },
      { property: "og:description", content: "Start a PX mining session and claim your earnings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MiningPage,
});

type Session = Awaited<ReturnType<typeof fetchCurrentSession>>;

function useTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
}

function MiningPage() {
  useTick();
  const [session, setSession] = useState<Session | null>(null);
  const [config, setConfig] = useState<Awaited<ReturnType<typeof fetchNetworkConfig>> | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof fetchMiningHistory>>>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const reload = useCallback(async () => {
    fetchCurrentSession().then(setSession).catch(() => {});
    fetchMiningHistory().then(setHistory).catch(() => {});
  }, []);

  useEffect(() => {
    fetchNetworkConfig().then(setConfig).catch(() => {});
    reload();
  }, [reload]);

  async function start() {
    setBusy(true);
    setMessage(null);
    try {
      const s = await rpc("start_mining_session");
      setSession(s as Session);
      setMessage({ kind: "ok", text: "Session started — your rate is locked in." });
    } catch (e) {
      setMessage({ kind: "err", text: e instanceof Error ? e.message : "Could not start session" });
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    setBusy(true);
    setMessage(null);
    try {
      const s = await rpc("claim_mining_session");
      setSession(null);
      const earned = s && typeof s === "object" && "earned_millipx" in s ? (s as { earned_millipx: number }).earned_millipx : 0;
      setMessage({ kind: "ok", text: `Claimed ${fmtPx(earned)}! They're in your wallet.` });
      reload();
    } catch (e) {
      setMessage({ kind: "err", text: e instanceof Error ? e.message : "Could not claim" });
    } finally {
      setBusy(false);
    }
  }

  const now = Date.now();
  const deadlineMs = session ? new Date(session.deadline_at).getTime() - now : 0;
  const canClaim = !!session && deadlineMs <= 0;
  const elapsedMin = session ? Math.min(((now - new Date(session.started_at).getTime()) / 60000) | 0, session.max_session_minutes) : 0;
  const liveMx = session ? (elapsedMin * session.rate_millipx_per_hour) / 60 : 0;
  const remaining = session
    ? Math.max(0, Math.min(session.max_session_minutes, (new Date(session.deadline_at).getTime() - now) / 60000))
    : 0;
  const countdown =
    session === null
      ? null
      : deadlineMs > 0
        ? `${Math.floor(remaining / 60)}h ${Math.floor(remaining % 60)}m`
        : "Ready";

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">Mining</h1>

      <div className="card-surface bg-gradient-to-br from-primary/15 to-transparent">
        {session ? (
          <>
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-accent">
                <Timer className="h-4 w-4" /> Session active
              </span>
              <span className="text-muted-foreground">
                Rate {(session.rate_millipx_per_hour / 1000).toFixed(0)} PX/hr
              </span>
            </div>
            <p className="neon-title mt-3 text-3xl text-primary">{fmtPx(liveMx)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {fmtMinutes(elapsedMin)} elapsed · {countdown === "Ready" ? "claim available now" : `claim in ${countdown}`}
            </p>
            <button
              onClick={claim}
              disabled={busy || !canClaim}
              className="btn-primary mt-4 w-full disabled:opacity-50"
            >
              <Coins className="h-4 w-4" />
              {canClaim ? (busy ? "Claiming…" : "Claim now") : `Claim unlocks at deadline (${countdown})`}
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Pickaxe className="h-4 w-4 text-primary" /> No active session
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {config
                ? `Earn ${(config.mining_rate_millipx_per_hour / 1000).toFixed(0)} PX per hour, in sessions of up to ${fmtMinutes(config.max_session_minutes)}. The rate is frozen when you start.`
                : "Start a session to begin earning PX."}
            </p>
            <button onClick={start} disabled={busy} className="btn-primary mt-4 w-full disabled:opacity-60">
              {busy ? "Starting…" : "Start mining session"}
            </button>
          </>
        )}
        {message && (
          <p className={`mt-3 text-sm ${message.kind === "ok" ? "text-accent" : "text-destructive"}`}>{message.text}</p>
        )}
      </div>

      {config && (
        <p className="text-xs text-muted-foreground">
          Daily cap {fmtMinutes(config.daily_cap_minutes)} · cooldown {config.cooldown_minutes} min between sessions ·
          server clock decides all times.
        </p>
      )}

      <div>
        <h2 className="mb-3 font-display text-lg font-semibold">Recent claims</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing claimed yet.</p>
        ) : (
          <div className="space-y-2">
            {history.map((s) => (
              <div key={s.id} className="card-surface flex items-center justify-between !py-3">
                <div>
                  <p className="text-sm font-medium text-primary">{fmtPx(s.earned_millipx)}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtMinutes(s.earned_minutes)} · {new Date(s.started_at).toLocaleDateString()}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">claimed</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
