import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — PlayXone Network" },
      { name: "description", content: "Set a new password for your PlayXone account." },
      { property: "og:title", content: "Reset password — PlayXone Network" },
      { property: "og:description", content: "Set a new password for your PlayXone account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setDone(true);
      setTimeout(() => navigate({ to: "/auth", replace: true }), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="card-surface w-full max-w-md">
        <h1 className="neon-title text-xl">Set a new password</h1>
        {done ? (
          <p className="mt-3 text-sm text-accent">Password updated. Redirecting to sign in…</p>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <input
              className="input-dark"
              type="password"
              required
              minLength={6}
              placeholder="New password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
              {busy ? "Saving…" : "Update password"}
            </button>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </form>
        )}
        <Link to="/auth" className="mt-4 block text-center text-xs text-muted-foreground hover:text-foreground">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
