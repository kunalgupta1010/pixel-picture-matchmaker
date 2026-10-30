import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms — PlayXone Network" },
      { name: "description", content: "Terms of use for the PlayXone loyalty network." },
      { property: "og:title", content: "Terms — PlayXone Network" },
      { property: "og:description", content: "Terms of use for the PlayXone loyalty network." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Terms,
});

const SECTIONS: [string, string[]][] = [
  [
    "1. The PX token",
    [
      "PX is a loyalty point issued by PlayXone, not a cryptocurrency, investment or financial product.",
      "PX has no cash value outside the network. Its rupee value is set solely by PlayXone's published price.",
      "Balances cannot be transferred between members or exchanged for cash.",
    ],
  ],
  [
    "2. Mining",
    [
      "One active mining session per member at a time. The earn rate is frozen when the session starts.",
      "PX is credited only after you claim, and only after the session's deadline has passed. The server clock decides all times.",
      "Daily mining caps and cooldowns apply and may change with notice.",
    ],
  ],
  [
    "3. Redemption & store credit",
    [
      "Redeeming PX converts it to store credit at the effective price at the moment of redemption. Redemption is irreversible.",
      "Store credit is valid for purchases at PlayXone counters only and may carry liability limits.",
    ],
  ],
  [
    "4. Referrals",
    [
      "Referral gaming minutes are granted only after staff verifies the referred member's first paid visit.",
      "Self-referrals and fake accounts are rejected and may lead to account suspension.",
    ],
  ],
  [
    "5. Accounts",
    [
      "You are responsible for your account. One account per person.",
      "You may request account deletion from your profile page. Deletion removes your profiles and wallets after processing.",
      "We may suspend accounts for abuse, fraud or attempts to manipulate mining or prices.",
    ],
  ],
  [
    "6. Changes",
    [
      "We may change rates, caps, prices, rewards and these terms. Material changes are announced in the app.",
    ],
  ],
];

function Terms() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="neon-title text-3xl">Terms of Use</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: October 2026</p>
      {SECTIONS.map(([title, paras]) => (
        <section key={title} className="mt-6">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          {paras.map((p) => (
            <p key={p} className="mt-2 text-sm text-muted-foreground">
              {p}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
