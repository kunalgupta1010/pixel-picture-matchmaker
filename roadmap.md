# PlayXone Network — Build Roadmap

Source spec: user upload "Build_a_complete_production-oriented_pasted.md" (2026-10-29).

## Decisions
- Stack: TanStack Start + Lovable Cloud (Postgres/Auth). Business logic = SQL SECURITY DEFINER functions called directly from the browser Supabase client. No Edge Functions.
- Money: integer paise only. PX: integer milliPX (1000 milliPX = 1 PX). No floats in authoritative math.
- Mining: one active session/user, rate frozen at session start, claim only after session deadline, rolling daily cap + cooldown, server clock only.
- Price: append-only price_history in paise/PX with scheduled effective_at; server picks latest effective.
- Referral reward: gaming minutes wallet; staff verifies first paid visit.
- Roles: user_roles table + has_role() SECURITY DEFINER check. First admin provisioned via one-time SQL run by the owner in chat — customers can never self-grant.
- PWA: manifest + icons only (home-screen install); no service worker / offline shell.

## Phase 1 — Database & security (done)
- [x] Migration 0000: schema (profiles, user_roles, network_config, admin_settings, mining_sessions, px wallets/ledger, price_history, redemption_receipts, store_credit wallets/ledger, rewards, purchases + items, referrals, gaming wallets/ledger, staff_actions, audit_logs), GRANTs, RLS, indexes
- [x] Migration 0001: triggers + SECURITY DEFINER functions (provisioning, mining, price, redeem, purchase/refund, referrals, gaming, roles, stats, deletion)
- [x] Email auth enabled (2026-10-31)
- [x] Launch settings: network_config/admin_settings exist; initial PX price ₹1.00 is effective
- [ ] Add starter rewards using editable assumptions: 30-minute play 30 PX, soft drink 30 PX, snack pack 40 PX; ten each

## Phase 2 — Customer PWA frontend (done, unverified in preview)
- [x] Design system (dark neon purple/blue, Space Grotesk + DM Sans)
- [x] Public: / landing, /auth, /reset-password, /terms, /privacy
- [x] _authenticated: dashboard, mining, wallet (PX + redeem + price history), rewards + store-credit activity, referral, profile (deletion request/cancel)
- [x] Reset-password route; auth state flows via supabase client calls

## Phase 3 — Admin & staff (done, unverified)
- [x] /admin (backend-enforced via get_admin_stats probe): price publish + preview, limits, rewards upsert, roles grant/revoke, stats
- [x] /staff: verify referrals, use gaming minutes, charge store credit, refund purchases
- [x] Profile page shows Admin/Staff console links by role

## Phase 4 — PWA + shipping (done)
- [x] manifest.webmanifest + 192/512 icons + theme-color + apple-touch-icon
- [x] README/AGENTS notes on architecture and money handling
- [x] Public website published and responding

## Remaining / verification backlog
- [ ] End-to-end verification (partial): admin price publishing verified; signup, mining claim, redemption/QR, rewards, referral and staff flows remain unverified
- [ ] Implement real account deletion and a public Google Play Console request page; blocked until project credits are available because the user's last credit is reserved for conversation
- [x] First admin bootstrap: owner admin access confirmed in the admin console
- [ ] Optional: behaviour tests for mining deadline, caps, redeem math (SQL-level)

- [x] Nov 4: mining pays 1 PX/day (60-min session cap); 7/14-day streak bonus gaming minutes; streak card on Mining page
