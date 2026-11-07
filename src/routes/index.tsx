import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Pickaxe, Wallet, Gift, Gamepad2, ArrowRight, Coins } from "lucide-react";
import { fetchNetworkConfig, fetchCurrentPrice, fmtInr } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/mining" });
  },
  head: () => ({
    meta: [
      { title: "PlayXone Network — Mine PX. Track value. Play more." },
      {
        name: "description",
        content:
          "Join the PlayXone loyalty network: mine PX tokens in the cafe, track their live value, redeem for store credit, gaming minutes and rewards.",
      },
      { property: "og:title", content: "PlayXone Network" },
      {
        property: "og:description",
        content: "Mine PX. Track value. Play more — loyalty mining for gamers and cafe-goers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    icon: Pickaxe,
    title: "Mine PX while you hang out",
    body: "Start a mining session, then claim your earned PX anytime after the first minute — 1 PX/day.",
  },
  {
    icon: Wallet,
    title: "Redeem PX for store credit",
    body: "Convert your PX at the published rupee price. Credit lands in your store wallet with a signed receipt.",
  },
  {
    icon: Gift,
    title: "Spend on rewards",
    body: "Pay with PX or store credit for snacks, drinks, gaming time and combos at the counter.",
  },
  {
    icon: Gamepad2,
    title: "Earn gaming minutes",
    body: "Refer a friend and get bonus gaming minutes after their first verified paid visit.",
  },
];

function Landing() {
  const [tagline, setTagline] = useState("Mine PX. Track value. Play more.");
  const [price, setPrice] = useState<number | null>(null);

  useEffect(() => {
    fetchNetworkConfig().then((c) => setTagline(c.tagline)).catch(() => {});
    fetchCurrentPrice().then(setPrice).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <div className="neon-title flex items-center gap-2 text-xl">
          <Coins className="h-6 w-6 text-primary" /> PlayXone
        </div>
        <Link to="/auth" className="btn-primary text-sm">
          Sign in
        </Link>
      </header>

      <section className="mx-auto max-w-5xl px-4 pt-10 pb-16 text-center">
        <p className="text-sm font-semibold tracking-widest text-accent uppercase">PX Network v1</p>
        <h1 className="neon-title mx-auto mt-3 max-w-2xl text-4xl leading-tight sm:text-5xl">{tagline}</h1>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          The loyalty token of your neighbourhood gaming cafe. Mine it, watch its value, and cash it in — entirely in
          your phone.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/auth" className="btn-primary">
            Start mining <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/auth" className="btn-ghost text-sm">
            Create an account
          </Link>
        </div>
        <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm">
          <span className="h-2 w-2 rounded-full bg-accent" />
          Current PX price:{" "}
          <span className="font-semibold text-foreground">{price === null ? "…" : fmtInr(price)}</span>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-24">
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card-surface">
              <Icon className="h-6 w-6 text-primary" />
              <h2 className="mt-3 font-display text-lg font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-center gap-4">
          <Link to="/terms" className="hover:text-foreground">
            Terms
          </Link>
          <Link to="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <span>© 2026 PlayXone Network</span>
        </div>
      </footer>
    </div>
  );
}
