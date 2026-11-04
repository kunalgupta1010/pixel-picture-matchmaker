import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Pickaxe, Coins, Timer, Flame } from "lucide-react";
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

function friendly(e: unknown, fallback: string) {
  const m = e instanceof Error ? e.message : "";
  if (m.includes("SESSION_ALREADY_ACTIVE")) return "You already have an active session.";
  if (m.includes("COOLDOWN_ACTIVE")) return "Cooldown active — a short wait is required between sessions.";
  if (m.includes("TOO_EARLY")) return "The session just started — mine at least one minute before claiming.";
  if (m.includes("NO_ACTIVE_SESSION")) return "There is no active session to claim.";
  if (m.includes("DAILY_CAP_REACHED")) return "You've already claimed today's PX — come back tomorrow.";
  if (m.includes("NETWORK_NOT_CONFIGURED")) return "The network isn't configured yet — please try again soon.";
  return m || fallback;
}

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
  const [streak, setStreak] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const reload = useCallback(async () => {
    fetchCurrentSession().then(setSession).catch(() => {});
    fetchMiningHistory().then(setHistory).catch(() => {});
    rpc("get_mining_streak").then((v) => setStreak(Number(v) || 0)).catch(() => {});
  }, []);

  useEffect(() => {
    fetchNetworkConfig().then(setConfig).catch(() => {});
    reload();
  }, [reload]);

  async function start() {
    setBusy(true);
    setMessage(null);
    try {
      const s = (await rpc("start_mining_session")) as Session | null;
      setSession(s);
      setMessage({ kind: "ok", text: "Session started — claim anytime after the first minute." });
    } catch (e) {
      setMessage({ kind: "err", text: friendly(e, "Could not start session") });
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    setBusy(true);
    setMessage(null);
    try {
      const s = (await rpc("claim_mining_session")) as { earned_millipx: number } | null;
      setSession(null);
      const earned = s?.earned_millipx ?? 0;
      let text = `Claimed ${fmtPx(earned)}! They're in your wallet.`;
      const streakNow = Number(await rpc("get_mining_streak")) || 0;
      if (streakNow > 0 && streakNow % 7 === 0) {
        text += ` ${streakNow}-day streak! ${streakNow % 14 === 0 ? "1 hour" : "30 minutes"} of free gaming added.`;
      }
      setMessage({ kind: "ok", text });
      reload();
    } catch (e) {
      setMessage({ kind: "err", text: friendly(e, "Could not claim") });
    } finally {
      setBusy(false);
    }
  }

  const now = Date.now();
  const elapsedRaw = session ? (now - new Date(session.started_at).getTime()) / 60000 : 0;
  const elapsedMin = session ? Math.max(0, Math.floor(elapsedRaw)) : 0;
  const canClaim = !!session && elapsedMin >= 1;
  const liveMx = session
    ? (Math.min(elapsedMin, session.max_session_minutes) * session.rate_millipx_per_hour) / 60
    : 0;
  const progressPct = session ? Math.min(100, (elapsedRaw / session.max_session_minutes) * 100) : 0;
  const remainingToFull = session
    ? Math.max(0, session.max_session_minutes - Math.min(elapsedMin, session.max_session_minutes))
    : 0;
  const dailyPx = config
    ? ((config.daily_cap_minutes * config.mining_rate_millipx_per_hour) / 60 / 1000).toLocaleString(
        "en-IN",
        { maximumFractionDigits: 2 },
      )
    : null;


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
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {fmtMinutes(elapsedMin)} elapsed · full session in {fmtMinutes(remainingToFull)} — claim earlier anytime
            </p>
            <button
              onClick={claim}
              disabled={busy || !canClaim}
              className="btn-primary mt-4 w-full disabled:opacity-50"
            >
              <Coins className="h-4 w-4" />
              {!canClaim
                ? "Mining warms up in under a minute…"
                : busy
                  ? "Claiming…"
                  : `Claim ${fmtPx(liveMx)} now`}
            </button>

          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Pickaxe className="h-4 w-4 text-primary" /> No active session
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {config
                ? `Mine up to ${dailyPx} PX per day — sessions run up to ${fmtMinutes(config.max_session_minutes)}, and you can claim anytime after the first minute.`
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

      <div className="card-surface">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Flame className="h-4 w-4 text-accent" /> {streak}-day mining streak
          </p>
          <span className="text-xs text-muted-foreground">
            {streak < 7 ? `${7 - streak} more day${7 - streak === 1 ? "" : "s"} to a reward` : "keep it going"}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Mine every day: day 7 earns 30 min free gaming · day 14 earns 1 hr · and every 7 days after that. Miss a day
          and the streak restarts.
        </p>
      </div>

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
