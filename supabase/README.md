# Nivedge Supabase Change Control

The assigned Nivedge Supabase project is currently healthy and intentionally contains no product tables/migrations.

## Directory policy
- `supabase/drafts/` — reviewed-in-source SQL that is **not executable migration state** and must not be applied automatically.
- `supabase/migrations/` — only Gate-approved migrations that are intended to be applied in order.

A draft may move to `migrations/` only after:
1. architecture/requirement trace is current;
2. schema, grants and RLS are reviewed together;
3. unauthorized/authorized access cases are specified;
4. data-classification and retention impact is reviewed;
5. forward-fix/rollback strategy is documented;
6. production impact is understood;
7. secrets/privileged data are kept outside exposed schemas;
8. post-apply Supabase security + performance advisors are scheduled.

## Current status
`001_core_identity_compliance.sql` is a source-only draft. It has **not** been applied to project `cnpsvfpcxbrygynihlxs`.
