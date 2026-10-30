import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — PlayXone Network" },
      { name: "description", content: "How PlayXone handles your data." },
      { property: "og:title", content: "Privacy — PlayXone Network" },
      { property: "og:description", content: "How PlayXone handles your data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="neon-title text-3xl">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: October 2026</p>
      {(
        [
          [
            "What we store",
            "Your email, display name, optional avatar, wallet balances (PX, store credit, gaming minutes), mining and redemption history, and referral links.",
          ],
          [
            "Why",
            "To run the loyalty program: mining sessions, redemptions, reward fulfilment, referrals and support.",
          ],
          [
            "Who sees it",
            "Only you can see your wallets and history. Counter staff can see what they need to verify referrals and serve purchases. Admins can manage prices and rewards.",
          ],
          [
            "Your controls",
            "You can update your display name, or request full account deletion from your profile page. Deletion removes your profile, wallets and history.",
          ],
          [
            "No selling",
            "We never sell your data. We share nothing with advertisers.",
          ],
        ] as [string, string][]
      ).map(([title, body]) => (
        <section key={title} className="mt-6">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{body}</p>
        </section>
      ))}
    </div>
  );
}
