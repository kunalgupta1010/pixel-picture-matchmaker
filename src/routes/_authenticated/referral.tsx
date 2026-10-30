import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Copy, Check, Users } from "lucide-react";
import {
  fetchProfile,
  fetchMyReferral,
  fetchReferrerProfile,
  fetchAdminSettings,
  fetchGamingWallet,
  fmtMinutes,
  rpc,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/referral")({
  head: () => ({
    meta: [
      { title: "Referrals — PlayXone Network" },
      { name: "description", content: "Share your code and earn gaming minutes on your friend's first visit." },
      { property: "og:title", content: "Referrals — PlayXone Network" },
      { property: "og:description", content: "Share your code and earn gaming minutes on your friend's first visit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReferralPage,
});

const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting for their first paid visit — staff will verify it",
  verified: "Verified! Minutes arrive once the reward is granted",
  rewarded: "Reward granted — check your gaming minutes",
  rejected: "Rejected",
};

function ReferralPage() {
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof fetchProfile>> | null>(null);
  const [referral, setReferral] = useState<Awaited<ReturnType<typeof fetchMyReferral>> | null>(null);
  const [referrer, setReferrer] = useState<Awaited<ReturnType<typeof fetchReferrerProfile>>>(null);
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof fetchAdminSettings>> | null>(null);
  const [gaming, setGaming] = useState<Awaited<ReturnType<typeof fetchGamingWallet>> | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetchProfile().then((p) => {
      setProfile(p);
      if (p.referred_by) fetchReferrerProfile(p.referred_by).then(setReferrer);
    }).catch(() => {});
    fetchMyReferral().then(setReferral).catch(() => {});
    fetchAdminSettings().then(setSettings).catch(() => {});
    fetchGamingWallet().then(setGaming).catch(() => {});
  }, []);

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await rpc("claim_referral", { p_code: code.trim().toUpperCase() });
      setMessage({ kind: "ok", text: "Referral claimed! Welcome bonus applied." });
      fetchProfile().then(setProfile).catch(() => {});
    } catch (err) {
      setMessage({ kind: "err", text: err instanceof Error ? err.message : "Could not claim code" });
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!profile) return;
    await navigator.clipboard.writeText(profile.referral_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">Referrals</h1>

      <div className="card-surface bg-gradient-to-br from-accent/15 to-transparent">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-semibold">Your code</h2>
          <button onClick={copyCode} className="btn-ghost text-xs">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="neon-title mt-2 text-3xl tracking-widest text-accent">{profile?.referral_code ?? "…"}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Share it with a friend. When they sign up with it and make their first paid visit, you earn{" "}
          <span className="font-semibold text-foreground">{settings ? fmtMinutes(settings.referral_reward_minutes) : "…"}</span>{" "}
          of gaming time, and they get{" "}
          <span className="font-semibold text-foreground">{settings ? fmtMinutes(settings.welcome_bonus_minutes) : "…"}</span>{" "}
          to start.
        </p>
      </div>

      {gaming && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="h-4 w-4 text-primary" />
          Gaming minutes balance: <span className="font-semibold text-foreground">{fmtMinutes(gaming.balance_minutes)}</span>
        </p>
      )}

      {referral ? (
        <div className="card-surface">
          <h2 className="font-display font-semibold">Your referral</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Status: <span className="font-medium capitalize text-foreground">{referral.status}</span>
          </p>
          <p className="mt-1 text-sm">{STATUS_LABEL[referral.status] ?? referral.status}</p>
        </div>
      ) : profile && !profile.referred_by ? (
        <div className="card-surface">
          <h2 className="font-display font-semibold">Have a friend's code?</h2>
          <form onSubmit={claim} className="mt-3 flex gap-2">
            <input
              className="input-dark uppercase"
              placeholder="Enter code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <button type="submit" disabled={busy} className="btn-primary whitespace-nowrap disabled:opacity-60">
              {busy ? "…" : "Claim"}
            </button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            One code per account, claimable within {settings?.referral_claim_window_days ?? 14} days of joining.
          </p>
          {message && (
            <p className={`mt-2 text-sm ${message.kind === "ok" ? "text-accent" : "text-destructive"}`}>{message.text}</p>
          )}
        </div>
      ) : referrer ? (
        <div className="card-surface">
          <h2 className="font-display font-semibold">Referred by</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {referrer.display_name ?? "A member"} ({referrer.referral_code})
          </p>
        </div>
      ) : null}
    </div>
  );
}
