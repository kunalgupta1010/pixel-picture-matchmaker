import { createFileRoute, Link, useRouter, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Trash2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProfile,
  fetchGamingWallet,
  fmtMinutes,
  rpc,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Profile — PlayXone Network" },
      { name: "description", content: "Manage your PlayXone account, name and data." },
      { property: "og:title", content: "Profile — PlayXone Network" },
      { property: "og:description", content: "Manage your PlayXone account, name and data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const router = useRouter();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof fetchProfile>> | null>(null);
  const [gaming, setGaming] = useState<Awaited<ReturnType<typeof fetchGamingWallet>> | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [roles, setRoles] = useState<string[]>([]);

  useEffect(() => {
    fetchProfile().then((p) => {
      setProfile(p);
      setName(p.display_name ?? "");
    }).catch(() => {});
    fetchGamingWallet().then(setGaming).catch(() => {});
    supabase.from("user_roles").select("role")
      .then(({ data }) => setRoles(((data ?? []) as { role: string }[]).map((r) => r.role)))
      .catch(() => {});
  }, []);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await supabase.from("profiles").update({ display_name: name }).eq("id", profile!.id);
      setMessage({ kind: "ok", text: "Name saved." });
    } catch (err) {
      setMessage({ kind: "err", text: err instanceof Error ? err.message : "Could not save" });
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await router.invalidate();
    navigate({ to: "/auth", replace: true });
  }

  async function requestDeletion() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc("request_account_deletion");
      setMessage({ kind: "ok", text: "Deletion scheduled. You can cancel it below until it's processed." });
      fetchProfile().then(setProfile).catch(() => {});
    } catch (err) {
      setMessage({ kind: "err", text: err instanceof Error ? err.message : "Could not schedule deletion" });
    } finally {
      setBusy(false);
    }
  }

  async function cancelDeletion() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc("cancel_account_deletion");
      setMessage({ kind: "ok", text: "Deletion cancelled." });
      fetchProfile().then(setProfile).catch(() => {});
    } catch (err) {
      setMessage({ kind: "err", text: err instanceof Error ? err.message : "Could not cancel" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="neon-title text-2xl">Profile</h1>

      <div className="card-surface">
        <p className="text-sm text-muted-foreground">{profile?.email}</p>
        {profile?.referral_code && (
          <p className="mt-1 text-sm text-muted-foreground">
            Referral code <span className="font-semibold tracking-widest text-accent">{profile.referral_code}</span>
          </p>
        )}
        {gaming && (
          <p className="mt-1 text-sm text-muted-foreground">Gaming minutes: {fmtMinutes(gaming.balance_minutes)}</p>
        )}
        <form onSubmit={saveName} className="mt-3 flex gap-2">
          <input className="input-dark" placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" disabled={busy} className="btn-primary whitespace-nowrap text-sm disabled:opacity-60">
            Save
          </button>
        </form>
        {message && (
          <p className={`mt-2 text-sm ${message.kind === "ok" ? "text-accent" : "text-destructive"}`}>{message.text}</p>
        )}
      </div>

      <div className="card-surface">
        <h2 className="flex items-center gap-2 font-display font-semibold">
          <ShieldCheck className="h-5 w-5 text-accent" /> Account
        </h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <button onClick={signOut} className="btn-ghost text-sm">
            Sign out
          </button>
          <Link to="/terms" className="btn-ghost text-sm">
            Terms
          </Link>
          <Link to="/privacy" className="btn-ghost text-sm">
            Privacy
          </Link>
          {roles.includes("admin") && (
            <Link to="/admin" className="btn-primary text-sm">
              Admin console
            </Link>
          )}
          {(roles.includes("staff") || roles.includes("admin")) && (
            <Link to="/staff" className="btn-primary text-sm">
              Staff console
            </Link>
          )}
        </div>
      </div>

      <div className="card-surface border-destructive/40">
        <h2 className="flex items-center gap-2 font-display font-semibold text-destructive">
          <Trash2 className="h-5 w-5" /> Delete account
        </h2>
        {profile?.deletion_requested_at ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Deletion scheduled on {new Date(profile.deletion_requested_at).toLocaleString()}.
            </p>
            <button onClick={cancelDeletion} disabled={busy} className="btn-ghost mt-3 text-sm">
              Cancel deletion
            </button>
          </>
        ) : confirmDelete ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              This permanently removes your profile, wallets and history. This cannot be undone.
            </p>
            <div className="mt-3 flex gap-3">
              <button onClick={requestDeletion} disabled={busy} className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white">
                Yes, delete my account
              </button>
              <button onClick={() => setConfirmDelete(false)} className="btn-ghost text-sm">
                Keep my account
              </button>
            </div>
          </>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="mt-2 text-sm text-destructive underline">
            Request account deletion
          </button>
        )}
      </div>
    </div>
  );
}
