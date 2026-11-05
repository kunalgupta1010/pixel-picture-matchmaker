import { createFileRoute, redirect, Outlet, Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pickaxe, Wallet, Gift, User, LayoutDashboard, LogOut, Coins } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { queryClient } from "@/lib/query-client";
import { fetchProfile, fetchPxWallet, fetchStoreWallet, fmtInr, fmtPx } from "@/lib/api";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AuthLayout,
});

const NAV = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/mining", label: "Mine", icon: Pickaxe },
  { to: "/wallet", label: "Wallet", icon: Wallet },
  { to: "/rewards", label: "Rewards", icon: Gift },
  { to: "/profile", label: "Me", icon: User },
];

function AuthLayout() {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [px, setPx] = useState<number | null>(null);
  const [credit, setCredit] = useState<number | null>(null);
  const [me, setMe] = useState<{ display_name: string | null; email: string | null } | null>(null);

  useEffect(() => {
    fetchPxWallet().then((w) => setPx(w.balance_millipx)).catch(() => {});
    fetchStoreWallet().then((w) => setCredit(w.balance_paise)).catch(() => {});
    fetchProfile().then((p) => setMe(p)).catch(() => {});
  }, [pathname]);

  const name = me?.display_name || me?.email?.split("@")[0] || "My account";
  const initial = name.charAt(0).toUpperCase();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    router.invalidate();
    router.navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link to="/dashboard" className="neon-title flex items-center gap-2 text-lg text-foreground">
              <Coins className="h-5 w-5 text-primary" /> PlayXone
            </Link>
            <div className="flex items-center gap-2">
              <Link
                to="/profile"
                className="flex max-w-[11rem] items-center gap-2 rounded-full border border-border bg-muted px-2.5 py-1 transition-colors hover:border-primary/60"
              >
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-[10px] font-bold text-white">
                  {initial}
                </span>
                <span className="truncate text-xs">{name}</span>
              </Link>
              <button onClick={signOut} aria-label="Sign out" className="text-muted-foreground hover:text-foreground">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2 text-xs">
            <span className="rounded-full border border-border bg-muted px-2.5 py-1 text-primary">
              {px === null ? "…" : fmtPx(px)}
            </span>
            <span className="rounded-full border border-border bg-muted px-2.5 py-1 text-accent">
              {credit === null ? "…" : fmtInr(credit)}
            </span>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Outlet />
      </main>
      <nav className="fixed bottom-0 left-0 right-0 z-20 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] ${active ? "text-primary" : "text-muted-foreground"}`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
