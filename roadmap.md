# PlayXone Network — Build Roadmap

Source spec: user upload "Build_a_complete_production-oriented_pasted.md" (2026-10-29).

## Decisions
- Stack: TanStack Start + Lovable Cloud (Postgres/Auth). Server logic = SQL SECURITY DEFINER functions called via createServerFn (requireSupabaseAuth). No Edge Functions.
- Money: integer paise only. PX: integer milliPX (1000 milliPX = 1 PX). No floats in authoritative math.
- Mining: one active session/user, rate frozen at session start, claim only after session deadline, rolling daily cap + cooldown, server clock only.
- Price: append-only price_history in paise/PX with scheduled effective_at; server picks latest effective.
- Referral reward: gaming minutes wallet; staff verifies first paid visit.
- Roles: user_roles table + has_role() SECURITY DEFINER check. First admin provisioned via one-time SQL run by the owner (me) in chat — customers can never self-grant.
- PWA: manifest + vite-plugin-pwa generateSW (offline shell), registration wrapper guards per PWA skill.

## Phase 1 — Database & security (in progress)
- [x] Enable Lovable Cloud
- [ ] Migration 0001: schema (profiles, user_roles, network_config, admin_settings, mining_sessions, px_wallets/ledger, price_history, redemption_receipts, store_credit_wallets/ledger, rewards, purchases + items, referrals, gaming wallets/ledger, staff_actions, audit_logs), GRANTs, RLS, indexes
- [ ] Migration 0002: triggers + SECURITY DEFINER functions (provisioning, mining, price, redeem, purchase/refund, referrals, gaming, roles, stats, deletion)
- [ ] Migration 0003: launch config + labelled test rewards + test-data cleanup function
- [ ] Run SQL behavior tests (mining deadline, duplicate claims, daily caps, redeem math, liability cap, concurrency, role escalation, cross-user access)
- [ ] Enable email auth tool; document admin bootstrap

## Phase 2 — Customer PWA frontend
- [ ] Design system (dark neon purple/blue, Space Grotesk + DM Sans, coin animation)
- [ ] Public: / landing, /auth (login/signup/reset), /terms, /privacy
- [ ] _authenticated: dashboard, mining, PX wallet, price history, redeem, store-credit wallet, rewards, referral, profile
- [ ] Server functions layer (createServerFn + middleware)

## Phase 3 — Admin & staff
- [ ] /admin (backend-enforced): price publishing + preview warnings, limits, rewards/stock, roles, analytics/liability, audit logs
- [ ] /staff: verify referrals, fulfill gaming credits, counter store-credit usage, record purchases

## Phase 4 — PWA + shipping
- [ ] manifest + icons + theme color + vite-plugin-pwa offline shell
- [ ] .env.example, README setup/deploy/install instructions
- [ ] End-to-end verification in preview; report remaining issues
