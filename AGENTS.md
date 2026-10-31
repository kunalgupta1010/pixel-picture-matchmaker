<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# PlayXone architecture decisions
- Customer/staff screens call SECURITY DEFINER Postgres functions directly via the browser Supabase client (`supabase.rpc`) instead of a createServerFn layer; every business rule and permission check lives in SQL, and RLS + the SECURITY DEFINER functions enforce authorization server-side. Keep new money/mining logic in SQL functions, never in components.
- Money: integer paise for INR, integer milliPX for PX (1000 milliPX = 1 PX). No floats in authoritative math; UI divides for display only.
- Admin gating: pages probe an admin/staff-only RPC (get_admin_stats / referrals select) and render "access required" on permission error — the backend function is the real gate, the UI check is cosmetic.
