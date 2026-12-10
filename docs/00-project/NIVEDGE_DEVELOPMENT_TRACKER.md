# NIVEDGE Development Tracker

Last reviewed: 2026-12-11 IST
Source of truth: repository state, `docs/04-architecture/24_NIVEDGE_PRODUCT_REBUILD_ROADMAP_V1.md`, `docs/00-project/CURRENT_WORKING_CHECKPOINT.md`, GitHub pull requests/actions, and the dedicated NIVEDGE Development environment.
Current checkpoint main: `6c436887055faafdc6f121465635ba318ddec99d` (merged PR #471), while Vercel production remains the verified PR #469 code `a43c85d82a0c05722fa8d1ca9e9b1e96f5b951f1` as deployment `dpl_9rW5G15ZYHhwEz2BRSpLXDDkPZXh` mapped to `nivedge.net`. The protected production route crawl is green across the homepage, all primary workflow routes and homepage-linked product/support routes. `/dashboard` now fails closed to the existing sign-in availability screen instead of 404 when customer Auth is disabled. Vercel SSO protection remains enabled for all deployments; `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`; Production Supabase URL/publishable key and privileged keys remain unbound; public registration and protected acceptance remain off; Production Auth users remain 0; the 17-migration Production persistence baseline is unchanged; trading remains paper/simulated only.

## 1. Executive development count

The master product rebuild roadmap has **15 stages**.

- **4 stages complete at the internal-development level**: Stages 1-4.
- **10 stages partially complete / actively being hardened**: Stages 5-14.
- **1 stage release-blocked**: Stage 15.
- **4 explicit production-blocking GitHub issues remain open**: #6, #7, #8, #16.
- **All implementation/hardening/release-safety PRs through #459 are merged, and reconciliation PR #460 is merged**; draft PR #444 remains intentionally unmerged and smoke-only. Stage 14 now includes measured lazy loading of the global Find payload, a zero-request Auth-disabled header boundary and conditional Trader paper-planner code splitting. Cold `/trader` same-origin JavaScript is **172,449 bytes** under the tightened **185,000-byte** ceiling, with local LCP about **140 ms**, Find open-to-ready about **839 ms** and **0** disabled-Auth session probes. Production customer Auth remains fail-closed; `nivedge.net` remains protected/noindex; the active external work is provider/broker qualification and the remaining #6/#7/#8/#16 acceptance evidence.

This count is deliberately conservative. A stage is not called complete merely because a route or component exists; its backend, safety boundaries, persistence, tests and required acceptance must also be present.

### Market-integration closure view

The Indian public-market path must be measured in two separate layers:

- **Internal integration foundation: advanced and source-verified.** Provider-neutral Option Chain contracts, freshness/completeness/instrument validation, bounded large-chain handling, explicit provider registration, public-vs-account-private market-data entitlement, the fail-closed public `/options` runtime and the production launch-readiness gate are implemented.
- **Real Indian public feed: not production-activated.** NIVEDGE still has no approved platform-wide Indian data vendor, no reviewed vendor transport adapter/credential set, and no production public-feed activation.
- **Production market gate closure: 0 of 6 gates fully closed.** M1 data rights, M2 real provider transport/acceptance, M3 broker approval, M4 hosted persistence, M5 production operational acceptance and M6 legal/execution approval all retain external or hosted evidence requirements. M2 is internally hardened but remains open until a real approved provider is selected and accepted.

This distinction prevents internal architecture progress from being mistaken for market-data licensing or production readiness.


### PR #446 — protected production Auth acceptance lane

Status: **MERGED AND POST-MERGE VERIFIED; HOSTED PROVIDER ACCEPTANCE STILL BLOCKED** on 2026-12-09 IST.

Purpose:
- removes the circular dependency where final production Auth approval was required before the app could collect the real OTP/session/browser evidence needed for that approval;
- does this without enabling public customer Auth or registration.

Exact implementation evidence:
- PR #446 code head: `08f605b3666f3338e4ffecb01719cbcf22ad2d9c`;
- PR CI #1415 / run `48353935764`: **PASS**, including `customer-auth-rehearsal / email-code-lifecycle`;
- PR Isolated Product Browser Rehearsal #616 / run `48353935946`: **PASS**;
- PR Cloudflare Preview #1284 / run `48353935620`: **PASS**;
- merged main: `cfe0359eeb08a0ee095e24720233d2479b01a7c5`;
- post-merge CI #1416 / run `48355048090`: **PASS**, including customer-auth rehearsal;
- post-merge Cloudflare Development #341 / run `48355047705`: **PASS**;
- post-merge Isolated Product Browser Rehearsal #617 / run `48355047609`: **PASS**.

Fail-closed acceptance boundary:
- `NIVEDGE_CUSTOMER_AUTH_ENABLED` must remain false;
- separate server-side `NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED=true` is required;
- exact designated NIVEDGE Production Supabase project only;
- exact canonical host `nivedge.net`;
- nonempty server-side `NIVEDGE_AUTH_ACCEPTANCE_EMAILS` allowlist;
- existing app Turnstile Siteverify secret + distinct native-provider Turnstile site key requirements remain mandatory;
- protected acceptance is sign-in only;
- registration UI/form is closed in acceptance mode;
- OTP send and verify reject emails outside the acceptance allowlist;
- provider rejection is surfaced to the controlled acceptance tester instead of incorrectly claiming that a code was sent;
- owner/admin authorization is unchanged: verified Supabase user plus the existing server-side NIVEDGE admin allowlist;
- the acceptance lane never changes `production_auth_approved`, provider CAPTCHA evidence, email-delivery evidence or any readiness field automatically.

Explicit non-actions:
- no Supabase Auth/CAPTCHA/SMTP setting changed;
- no Production Auth user created;
- no Production Supabase URL/publishable key bound to Vercel;
- no public registration;
- no protected production Vercel deployment/promotion; the repository's automatic Cloudflare Development workflow ran after merge and passed, without reactivating the Supabase Development project;
- no NIVEDGE Development reactivation;
- no AdSense or billing action;
- the previously tested private/local staged-session code was not assumed to exist on GitHub and was not manually replayed.

Remaining real hosted acceptance blocker:
- configure two real distinct Turnstile widgets;
- configure the provider widget secret in native Supabase Auth CAPTCHA for `ankuegrccqbzylznemes`;
- confirm production OTP email template/delivery path;
- create controlled existing ordinary + owner test identities through an approved provider-side administrative path while signup remains closed;
- configure the protected acceptance server variables/secrets on the protected host without enabling public Auth;
- perform real protected OTP sign-in for both identities and record provider/Auth evidence;
- prove ordinary user: account succeeds, `/admin` fails closed;
- prove owner: account succeeds, `/admin` succeeds only for the verified server-allowlisted owner email;
- only then consider changing readiness evidence fields or final public Auth state.

Current tool/access limitation remains unchanged: the connected Supabase tool can inspect the project/database but cannot configure hosted Auth CAPTCHA/SMTP/signup settings; Cloudflare Turnstile management is not available through the connected toolset in this chat.

### PR #449 — protected Auth active-session authorization hardening

Status: **MERGED AND POST-MERGE VERIFIED / REAL PROVIDER CONTROL-PLANE ACCESS STILL BLOCKS HOSTED ACCEPTANCE** on 2026-12-09 IST.

Conflict reconciliation:
- original PR #448 passed CI #1418, Cloudflare Preview #1287 and Isolated Product Browser Rehearsal #618 on exact head `36e0bc03b8451051a53b5caa9d26eec7473c9068`;
- its merge was correctly rejected because docs-only PR #447 advanced `main` and created a tracker conflict;
- no force merge or history overwrite was used;
- PR #449 was rebuilt from exact current main `0079160de525c6d22d1f2963f0d688e49a646319`, preserving #447 and carrying only the intended authorization/security files.
- conflict-free code baseline head `b86311121082263e01a4354545ba7f3a32a62caf` passed CI #1420 / run `48358375926`, including the customer-auth rehearsal; final exact-head checks are required again after this tracker evidence commit before merge.

PR #449 security scope:
- acceptance-cohort authorization applies to existing sessions, not only OTP issuance;
- Account, Admin, Security, Preferences, session-status and account-backed Watchlist server paths share the runtime identity boundary;
- Admin requires acceptance-cohort authorization first and the independent NIVEDGE admin allowlist second;
- protected acceptance is identity-only: registration, Preferences, MFA-management and account-backed Watchlist writes remain closed;
- private/no-store `/api/account/acceptance-state` exposes only acceptance/authenticated/admin/registration/public-Auth booleans and no email, user ID, OTP, access/refresh token, session cookie or CAPTCHA token;
- `test:protected-auth-session-boundary` is part of CI and normal `verify`;
- customer-auth rehearsal scope includes account API changes;
- `docs/09-testing/29_PROTECTED_AUTH_ACCEPTANCE_2026-12-09.md` defines the exact real ordinary-vs-owner acceptance procedure.

Explicit non-actions:
- no Supabase Auth/CAPTCHA/SMTP configuration change;
- no Auth user creation;
- no NIVEDGE Development reactivation;
- no Production Supabase runtime binding;
- no public signup;
- no AdSense or billing;
- no production deployment;
- no readiness field promotion;
- no replay/assumption of the user's private local staged-session test code.

Real hosted acceptance remains blocked until authenticated Supabase Auth + Cloudflare Turnstile control-plane access is available. Production currently has zero Auth users, so ordinary-vs-owner hosted authorization must not be marked complete yet.

## 2. Current continuation point

### December 10 — TOTP-enabled customer sign-in session gate

Status: **IMPLEMENTED / LOCALLY VERIFIED / NOT PRODUCTION-ACTIVATED** on 2026-12-10 IST.

Competitor/security benchmark:
- reviewed official Zerodha Kite, Groww, Upstox and INDmoney account-security/login material;
- retained the useful common pattern: primary identity verification, stronger session verification when
  configured, explicit recovery/session revocation and first-party broker credential handling;
- did not copy competitor branding, introduce an unreviewed password/PIN store or weaken NIVEDGE's
  paper/simulated-only boundary.

Implementation code commit `2579f594bfba2fab88d4ec8f74ecf2a594e49c27`:
- after email OTP verification, NIVEDGE now reads signed Supabase assurance and owned verified TOTP factors;
- an account with an enrolled factor cannot continue from AAL1 directly to Dashboard/Admin;
- new `/sign-in/verify` performs an owned-factor provider challenge and confirms signed AAL2 before redirect;
- Dashboard and Admin independently enforce the same step-up gate against direct navigation;
- accounts without a verified factor preserve the existing passwordless email-code flow;
- provider security-state failure closes access, and post-OTP inspection failure revokes the local session;
- a dedicated session-reset recovery action prevents an unavailable provider state from trapping the user;
- safe same-site return routing, protected-acceptance allowlisting and server-only session handling remain intact;
- no TOTP value/setup secret is persisted in browser storage, product tables, analytics or logs.

Verification:
- TypeScript: PASS;
- production Next.js build: PASS, including dynamic `/sign-in/verify` route;
- new `test:customer-mfa-sign-in`: PASS;
- existing customer Auth entry, account readiness and customer account-security focused regressions: PASS;
- complete `npm run verify`: PASS, including secrets and NIVEDGE/PlaceAI isolation controls.

Production boundary unchanged:
- public customer Auth and registration remain off;
- designated Production Supabase runtime remains unbound;
- Production Auth users remain 0;
- no CAPTCHA/OTP shortcut, broker credential handling, live execution, billing, AdSense or PlaceAI work;
- real hosted ordinary/owner/MFA browser evidence remains blocked on provider control-plane access.

Architecture record: `docs/04-architecture/70_CUSTOMER_MFA_SIGN_IN_GATE_V0_1.md`.

### December 11 — PR #471 MFA browser-rehearsal reconciliation

Status: **MERGED / EXACT HEAD VERIFIED / NOT PRODUCTION AUTH ACCEPTANCE** on 2026-12-11 IST.

Exact functional evidence:
- PR #471 functional head: `1755656be1080c861b0fe61579a3b60bb9af9ef1`;
- CI run `48671319710`: **PASS**, including `customer-auth-rehearsal / email-code-lifecycle`;
- Isolated Product Browser Rehearsal run `48671319892`: **PASS**;
- Cloudflare Preview run `48671319722`: **PASS**;
- the workflow timeout remains 12 minutes; no timeout, retry or enforcement bypass was added.

Final exact-head and merge evidence:
- final PR #471 head: `9ff41554bf9e030ae9f161125c6ad419722e1a4f`;
- final-head CI run `48672239228`: **PASS**, including `customer-auth-rehearsal / email-code-lifecycle`;
- final-head Isolated Product Browser Rehearsal run `48672239076`: **PASS**;
- final-head Cloudflare Preview run `48672239081`: **PASS**;
- merged main: `6c436887055faafdc6f121465635ba318ddec99d`.

Reconciled browser coverage:
- the separate no-enrolled-factor email-OTP path reaches Dashboard and reports email-only assurance;
- after the same ordinary account enrolls authenticators and signs out, a fresh email OTP lands on `/sign-in/verify` rather than Dashboard;
- direct Dashboard navigation at AAL1 returns to the MFA gate;
- AAL1 blocks additional enrollment, factor removal and remote/global session revocation while preserving local sign-out;
- a rejected authenticator code stays outside the workspace and a current owned-factor code raises the session to AAL2;
- AAL2 restores the reviewed security controls, while the ordinary identity receives 404 from `/admin` at both AAL1 and AAL2;
- a distinct deterministic owner identity is server-allowlisted only inside the disposable loopback rehearsal; after owner-factor enrollment, `/admin` is denied at AAL1 and succeeds only after AAL2 verification;
- email-code recovery, authenticator-code recovery, factor switching, last-factor protection and sign-out cookie clearance remain covered.

Evidence boundary:
- this is a disposable loopback Supabase/Auth + Mailpit + Chromium rehearsal and source/preview verification;
- it is not evidence that hosted Production Turnstile, SMTP, OTP delivery, recovery, ordinary-user or owner-admin sessions have passed on `nivedge.net`;
- public signup and protected acceptance remain off, Production Supabase remains runtime-unbound, Vercel protection remains intact, Production Auth users remain 0 and trading remains simulated;
- real launch readiness still requires #6 legal/compliance approval, #7 licensed market-data/broker/provider approval and acceptance, #8 enforced GitHub main protection, and #16 hosted Production Auth/persistence/recovery/backup/operational acceptance.

### December 10 — protected production Dashboard and public-route acceptance

Status: **LIVE / VERIFIED / AUTH STILL FAIL-CLOSED** on 2026-12-10 IST.

Problem found from direct protected-production smoke:
- the product consistently described Dashboard as the post-auth workspace;
- source contained `src/app/dashboard/page.tsx`, but with production Auth disabled the delegated account page returned `notFound()`;
- therefore protected production `/dashboard` returned HTTP 404 even though homepage, sign-in copy, site header and auth-return contracts all treated Dashboard as canonical.

PR #469:
- exact reviewed head: `5a50bad5841f6f7ded877ebd549884c74e4ea5f3`;
- changes only the Dashboard fail-closed wrapper, its source regression test and CI inclusion;
- when Auth runtime config is absent, `/dashboard` redirects to the existing `/sign-in` availability screen;
- when Auth is configured, the route still delegates to the existing protected account/dashboard page, preserving identity/session/allowlist authorization;
- `test:account-readiness-workspace` is now part of mandatory `npm run verify`.

PR evidence:
- CI `48550512981`: PASS;
- customer-auth rehearsal in the CI run: PASS;
- Cloudflare Preview `48550512986`: PASS;
- Isolated Product Browser Rehearsal `48550513044`: PASS;
- merged main: `a43c85d82a0c05722fa8d1ca9e9b1e96f5b951f1`;
- post-merge CI `48551247155`: PASS;
- post-merge Cloudflare Development `48551247118`: PASS;
- post-merge Isolated Product Browser Rehearsal `48551247276`: PASS.

Production:
- Vercel deployment `dpl_9rW5G15ZYHhwEz2BRSpLXDDkPZXh`: READY on exact merged SHA `a43c85d82a0c05722fa8d1ca9e9b1e96f5b951f1`;
- `nivedge.net` moved from `dpl_7V64yJ5PCp7DXJVzfyYo6NFFEkXC` to this deployment;
- recent runtime-error scan: clean;
- Vercel SSO protection remains enabled for all deployments.

Direct protected-production behavior:
- `/dashboard` on both the exact deployment URL and `nivedge.net` now resolves to HTTP 200 `Sign in · Nivedge`, matched path `/sign-in`, with the existing “Secure activation in progress” and “Account access is not enabled on this environment yet” boundary;
- rendered state confirms `customerAuthEnabled=false` and `customerRegistrationEnabled=false`;
- `/sign-in` and `/register` remain HTTP 200 fail-closed availability screens;
- `noindex` remains present.

Protected production homepage-link crawl:
- HTTP 200: `/`, `/markets`, `/options`, `/research`, `/trader`, `/paper-trades`, `/sign-in`, `/markets/overview`, `/strategies`, `/watchlist`, `/brokers`, `/learn`, `/verification`, `/methodology`, `/security`, `/learn/privacy`;
- brand assets `/nivedge-logo.jpg` and `/nivedge-mark.jpg`: HTTP 200.

Protected production instrument-context continuity:
- `/markets?symbol=BANKNIFTY`: HTTP 200 with named BANKNIFTY workflow, current-step semantics, Research handoff and Trader paper-plan handoff;
- `/research?symbol=BANKNIFTY&expiry=2026-12-31&strike=60000&option=call`: HTTP 200 with exact Options and Trader links preserving symbol, expiry, strike and call-side context;
- matching Trader route: HTTP 200 with exact Paper Trades handoff, current-step semantics and PAPER labeling;
- matching Paper Trades route: HTTP 200 with BANKNIFTY workflow, current-step semantics and `PAPER / SIMULATED` boundary.

Preserved production boundaries:
- public registration remains off;
- protected Auth acceptance remains off;
- no Production Supabase URL/publishable-key/privileged-key binding;
- Production Auth users remain 0;
- Production migration receipts remain 17;
- no CAPTCHA/OTP bypass;
- no live broker execution, billing, AdSense, PlaceAI or Development-project activation;
- paper/simulated trading only.

This is protected production-domain application acceptance evidence. It does not close legal/compliance #6, provider/data/broker #7, GitHub protection #8 or final hosted Auth/recovery #16.


### December 10 — PR #463 continuous page-flow release

Status: **MERGED / LIVE / POST-MERGE VERIFIED** on 2026-12-10 IST.

Scope:
- standardizes the primary user workflow as `Markets -> Options -> Research -> Trader -> Paper Trades`;
- keeps the same ordered workflow on instrument-aware pages and adds a shared direct-entry navigator for Research, Trader and Paper Trades;
- preserves symbol/expiry/strike/call-put context across supported handoffs;
- marks the active navigation item with `aria-current="step"`;
- keeps Trader anchored to the paper-plan workflow;
- adds mobile horizontal navigation, keyboard-visible focus and reduced-motion handling;
- remains navigation-only: no broker order execution, market-provider activation, database mutation, Auth activation, billing or advertising.

Stale-base reconciliation:
- PR #463 reviewed head: `2fa80f487dedc58384b1b4272cfc135e884b6188`;
- old PR base: `374271f2e99c8686f6913cd55e65fd73b5400fda`;
- current main before merge: `98952f65a698c057567ab13613c3733871f7bcf9`;
- all seven pre-existing files changed by #463 had identical Git blob SHAs on the old base and current main;
- the two new workflow navigator files were absent from both old base and current main;
- GitHub reported the PR mergeable with no conflicts;
- therefore no rebase/refresh was performed, avoiding needless invalidation of already-reviewed evidence.

Exact pre-merge evidence on unchanged head `2fa80f487dedc58384b1b4272cfc135e884b6188`:
- CI run `48398049649`: PASS;
- Isolated Product Browser Rehearsal `48398049966`: PASS;
- Cloudflare Preview `48398049575`: PASS;
- Vercel preview `dpl_29kVA6KEef7Djf7pPKtsLmGTn9tG`: READY on the exact head.

Merge and post-merge evidence:
- squash-merged main: `93e421feadfe99b3ab2de816040fbf7706715311`;
- post-merge CI `48547847827`: PASS, including the customer-auth regression lane;
- post-merge Cloudflare Development `48547847564`: PASS;
- post-merge Isolated Product Browser Rehearsal `48547847588`: PASS;
- build, typecheck, runtime smoke, performance/mobile Trader smoke, project isolation, execution-reality and simulated-paper-trading safety checks passed.

Production release:
- Vercel production deployment `dpl_7V64yJ5PCp7DXJVzfyYo6NFFEkXC`: READY on exact Git SHA `93e421feadfe99b3ab2de816040fbf7706715311`;
- `nivedge.net` moved from `dpl_BpZBmNbrwicvqPEtJkJXtqjVAt7y` to this deployment;
- `www.nivedge.net` remains a redirect to the apex;
- recent Vercel runtime-error scan: no errors;
- Vercel SSO protection remains enabled for all deployments.

Preserved release boundaries:
- production customer Auth remains false;
- Production Supabase public URL/publishable key remain unbound;
- no privileged Production Supabase key;
- protected Auth acceptance remains off;
- public registration remains closed;
- no CAPTCHA/OTP shortcut or hosted Auth evidence promotion;
- no real broker execution; paper/simulated trading only;
- no billing, AdSense, PlaceAI or NIVEDGE Development activation.


### December 10 — exact main synchronized to live nivedge.net

Status: **LIVE / VERIFIED / AUTH STILL FAIL-CLOSED** on 2026-12-10 IST.

After merged PR #466:
- merged main: `a0cf1cf490d9fcc3208bc4a6aa8659252b02521f`;
- merged-main CI `48539559146`: PASS;
- merged-main Cloudflare Development `48539559201`: PASS;
- merged-main Isolated Product Browser Rehearsal `48539559191`: PASS;
- Vercel production deployment: `dpl_BpZBmNbrwicvqPEtJkJXtqjVAt7y`, READY, exact Git SHA `a0cf1cf490d9fcc3208bc4a6aa8659252b02521f`;
- canonical alias `nivedge.net` moved from `dpl_CuyFe3LwaNxshnAYjSBe5ZBFaEAb` to `dpl_BpZBmNbrwicvqPEtJkJXtqjVAt7y`;
- `www.nivedge.net` remains a 308 redirect to the apex;
- recent Vercel runtime-error scan: no errors.

Fail-closed production state after cutover:
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- no Production `NEXT_PUBLIC_SUPABASE_URL`;
- no Production `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
- no Production privileged Supabase key;
- no protected-acceptance production flag;
- Production `auth.users`: 0;
- Production migration receipts: 17;
- public signup remains closed.

Therefore the live application, repository readiness record and hosted Production database are now aligned without claiming provider/Auth acceptance.


### December 10 — Production persistence schema accepted without Auth activation

Status: **HOSTED SCHEMA APPLIED AND REVIEWED / RUNTIME AUTH STILL UNBOUND** on 2026-12-10 IST.

Source and change-control:
- PR #464 merged as `66ac08ed5aaef68227ec46149aa381c0418e775b`, adding a schema-only Production promotion contract pinned to NIVEDGE Production `ankuegrccqbzylznemes`;
- PR #464 CI `48535709628`, Cloudflare Preview `48535709645` and Isolated Product Browser Rehearsal `48535709661`: PASS;
- the exact 16 reviewed application migrations were then applied to the previously empty Production project; the six development rehearsal history markers were not executed;
- hosted Performance Advisor identified one composite foreign key without a covering index;
- PR #465 repaired that finding with one non-destructive index migration, merged as `086fea96825832e7a3c240a24b621c82c61a38ca`;
- corrected PR #465 CI `48537462904`, Cloudflare Preview `48537462841` and Isolated Product Browser Rehearsal `48537462920`: PASS;
- the index migration was applied as the 17th Production migration.

Hosted Production evidence after migration 17:
- migration receipts: 17;
- managed `public` + `private` NIVEDGE tables: 27;
- managed tables without RLS: 0;
- RLS policies: 29;
- Auth users: 0;
- direct `anon`/`authenticated` grants on private tables: 0;
- security-definer browser exposure remains fail-closed under the reviewed function/grant tests;
- Security Advisor has only five INFO `rls_enabled_no_policy` findings on private broker tables. These are intentional deny-by-default tables with RLS enabled and no direct browser-role grants;
- Performance Advisor no longer reports an unindexed foreign key. Its remaining INFO findings are unused indexes on an empty, zero-workload schema and are accepted until representative production plans exist;
- Health Advisor: no findings.

Readiness consequence:
- `schema_migrations_verified`, `rls_and_grants_verified`, `security_advisors_verified`, `performance_advisors_verified` and `health_checks_verified` now have real hosted evidence and may advance;
- `backup_restore_verified` remains false because only disposable/local recovery has been rehearsed, not a hosted Production restore;
- Turnstile, native provider CAPTCHA, real OTP/email delivery, protected ordinary/owner sessions, sign-out invalidation, secret custody and incident rollback evidence remain independently false;
- Production remains `designated_unbound`; no Production Supabase browser binding, public customer Auth or public registration was enabled.

Machine-readable evidence is stored in `config/production-persistence-acceptance-evidence.json` and is now required by the Production Auth readiness checker before any database-readiness boolean may remain true.


### December 10 — current main aligned to live nivedge.net

Status: **DEPLOYED / LIVE DOMAIN ALIGNED / PUBLIC REGISTRATION STILL FAIL-CLOSED** on 2026-12-10 IST.

Release evidence:
- exact source main: `13c725c52b13cef98a80d375e58d72b365d8a566` (merged PR #460);
- merged-main GitHub CI run `48369645081`: PASS;
- merged-main Cloudflare Development run `48369644653`: PASS;
- Vercel production deployment: `dpl_AqfHenJGHQBuVx2aYUBnY76dnRmk`;
- Vercel deployment state: READY;
- exact Vercel Git SHA: `13c725c52b13cef98a80d375e58d72b365d8a566`;
- canonical alias `nivedge.net` moved from prior deployment `dpl_CCFKo4LCaLSWzpHTHnfAWXQZYAbv` to `dpl_AqfHenJGHQBuVx2aYUBnY76dnRmk`;
- `www.nivedge.net` remains a verified 308 redirect to `nivedge.net`;
- project-wide Vercel SSO protection remains enabled;
- post-release Vercel runtime-error scan reported no errors in the selected recent window.

Auth state deliberately unchanged:
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- no production `NEXT_PUBLIC_SUPABASE_URL` binding;
- no production `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` binding;
- no `NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED` production flag;
- Production `auth.users`: 0 total / 0 confirmed;
- no public signup, no protected OTP acceptance claim, no provider CAPTCHA claim, no readiness evidence promotion;
- NIVEDGE Development remains INACTIVE;
- no AdSense or billing action.

PR hygiene:
- stale PR #454 was closed unmerged as superseded by merged PR #458;
- draft PR #444 remains intentionally open and smoke-only.

The next release-blocking work is external control-plane acceptance: configure distinct app/provider Turnstile widgets, configure native Supabase Auth CAPTCHA and production email delivery, create controlled ordinary/owner identities through an approved provider-side path while signup remains closed, then run and review the real protected ordinary-vs-owner acceptance evidence before enabling public registration.


### acceptance_bound protected Auth evidence provenance

Status: **MERGED AND POST-MERGE VERIFIED / REAL HOSTED EVIDENCE REMAINS `not_collected`** on 2026-12-09 IST.

Merged PR #459:
- final PR head: `660730fb7a9b4fc9655e35e7545970e086c9bea2`;
- PR CI #1437 / run `48366722025`: **PASS**, including customer-auth rehearsal and protected Auth provenance tests;
- PR Cloudflare Preview #1306 / run `48366721920`: **PASS**;
- PR Isolated Product Browser Rehearsal #633 / run `48366721864`: **PASS**;
- merged main: `6d1da4972d3de7dc6c413731ce9bb49b636cc1fe`;
- post-merge CI #1438 / run `48367769380`: **PASS**, including customer-auth rehearsal;
- post-merge Cloudflare Development #347 / run `48367769262`: **PASS**;
- post-merge Isolated Product Browser Rehearsal #634 / run `48367769188`: **PASS**.

PR #458 lifecycle retained by #459:
- `designated_unbound`: no Production Supabase runtime binding; both Auth modes off;
- `acceptance_bound`: normal customer Auth remains off, protected acceptance is on, browser-safe Production Supabase URL/publishable key are bound, privileged key remains forbidden;
- `accepted_bound`: final approved state only after all hosted/provider/recovery evidence, with protected acceptance disabled before public customer Auth is enabled.

Machine-readable provenance:
- `config/protected-auth-acceptance-evidence.json` starts and currently remains `not_collected`;
- canonical host is pinned to `nivedge.net`;
- Production project ref is pinned to `ankuegrccqbzylznemes`;
- collected runs require exact Git SHA, protected Vercel deployment ID and canonical UTC start/end timestamps;
- `readiness_state_during_run` must equal `acceptance_bound`;
- public customer Auth and public registration must both be false;
- protected acceptance must be true;
- browser-safe Production Supabase URL/publishable key must be bound;
- privileged Supabase key must remain absent;
- passing checks require sanitized evidence references; account emails and common token/credential material are rejected;
- readiness-v3 role-separation booleans can move true only when matching evidence is passing and status is `reviewed`.

Fresh hosted baseline after merge:
- NIVEDGE Production `ankuegrccqbzylznemes`: `ACTIVE_HEALTHY`;
- `auth.users`: 0 total / 0 confirmed / 0 owner;
- security/performance/health checks complete with no current issues;
- Vercel production `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- protected-acceptance env flag is absent;
- Production Supabase URL/publishable key are not bound to Vercel production;
- server-only admin allowlist remains configured.

Therefore no real protected-host check has been collected or promoted. No Supabase Auth/CAPTCHA/SMTP setting, Auth user, Vercel production binding, public signup, AdSense/billing or readiness evidence was changed by PR #459.


### Production Auth readiness v3 — explicit hosted role-separation evidence

Status: **MERGED AND POST-MERGE VERIFIED / REAL HOSTED EVIDENCE STILL FALSE** on 2026-12-09 IST.

Merged PR #450:
- final PR head: `ae985597bbbbd740db451f2ebc0ad26d0719e6e4`;
- PR CI #1425 / run `48361381150`: PASS, including customer-auth rehearsal and readiness-v3 lifecycle tests;
- PR Cloudflare Preview #1294 / run `48361381276`: PASS;
- PR Isolated Product Browser Rehearsal #624 / run `48361381549`: PASS;
- merged main: `926e5c5621bbdb090654f69f85a2dbd314d7a582`;
- post-merge CI #1428 / run `48362341430`: PASS, including customer-auth email-code lifecycle;
- post-merge Cloudflare Development #344 / run `48362341221`: PASS;
- post-merge Isolated Product Browser Rehearsal #626 / run `48362341183`: PASS.

Hosted baseline rechecked after merge:
- designated NIVEDGE Production `ankuegrccqbzylznemes` is `ACTIVE_HEALTHY`;
- `auth.users`: 0 total, 0 confirmed, 0 owner users;
- Supabase security/performance/health checks are complete with no current issues;
- Vercel production still has `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- server-only `NIVEDGE_ADMIN_EMAILS` remains configured;
- Production has no Vercel `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
- no public signup or production Auth runtime binding has been activated.

Readiness v3 adds six explicit acceptance booleans, all initially false:
- `protected_registration_closed_verified`;
- `ordinary_session_verified`;
- `ordinary_admin_denial_verified`;
- `owner_session_verified`;
- `owner_admin_allowlist_verified`;
- `signout_invalidation_verified`.

Policy behavior:
- final `production_auth_approved=true` requires every v3 field true in addition to existing infrastructure, CAPTCHA, email, browser, secret-custody and rollback evidence;
- ordinary-admin denial cannot be recorded without an authenticated ordinary session;
- owner-admin allowlist success cannot be recorded without an authenticated owner session;
- protected session/authorization evidence cannot advance before registration-closed acceptance;
- the runtime accepts only readiness schema v3 once this slice is merged.

No hosted Auth state was changed by this slice. The repository's normal Cloudflare Development workflow ran and passed after merge, but no Vercel production Auth deployment/promotion, Supabase Auth/CAPTCHA/SMTP change, user creation, production binding, signup enablement or readiness-evidence promotion occurred.


### Login / registration / authorization continuation — PR #443 + draft #444 reconciliation

Status: **REAL HOSTED ACCEPTANCE BLOCKED ONLY AT AUTH-SERVICE/DASHBOARD ACCESS; PUBLIC SIGNUP REMAINS OFF** on 2026-12-09 IST.

Authoritative repository/runtime state:
- current `main`: `0079160de525c6d22d1f2963f0d688e49a646319` (docs-only PR #447 on top of merged PR #446);
- designated NIVEDGE Production: `ankuegrccqbzylznemes`, `ap-south-1`, `ACTIVE_HEALTHY`, state `designated_unbound`;
- NIVEDGE Development `pnnnujpxugsuiqmcatcz`: `INACTIVE`; do not reactivate it for this continuation;
- production Vercel customer Auth flag: `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- production Vercel admin allowlist exists server-side; production Supabase URL/publishable key remain unbound;
- public signup therefore remains off.

PR #443 — **MERGED**:
- merged commit `5fb3d9b60da2b4692b15466dbad3243dba8e3286`;
- requires two distinct production Turnstile proofs;
- app proof is verified by NIVEDGE with exact hostname + `customer_auth` action;
- a separate provider proof is forwarded only to native Supabase Auth CAPTCHA;
- duplicate, missing, oversized or identical proofs fail closed;
- production runtime still requires `provider_otp_captcha_verified=true` and `accepted_bound` before customer Auth can activate;
- the disposable loopback path remains separate;
- PR #443 did **not** configure a real provider widget, Supabase CAPTCHA secret, SMTP, real OTP delivery, Vercel production binding, or public signup.

Draft PR #444 — **OPEN DRAFT / SMOKE ONLY**:
- head `66fdd62f45ee99e75580656ffbb19852a522a37e`;
- CI #1411 passed;
- Cloudflare Preview #1280 passed;
- retitled to **“Smoke-check protected Nivedge account entry without sending OTPs”** so it cannot be confused with signup acceptance;
- it only classifies anonymous account-entry responses and Vercel SSO protection;
- it never sends OTPs, credentials, or account mutations and is not evidence for email delivery, native CAPTCHA, sessions, ordinary-user authorization, owner-admin authorization, or launch readiness;
- keep it draft/unmerged unless a later review explicitly decides the read-only smoke belongs in main.

Fresh hosted NIVEDGE Production evidence collected 2026-12-09:
- Supabase project status: `ACTIVE_HEALTHY`;
- migrations: **0**;
- public tables: **0**;
- `auth.users`: **0 total users**, therefore 0 owner account and 0 ordinary account;
- Supabase checks: security/performance/health all reported `complete` with no current issues;
- unified logs currently expose Postgres/PgBouncer activity only; no Auth log source/activity was observed;
- project URL and a valid publishable key exist at the provider, but neither is bound to Vercel production;
- because no Auth users exist, no real ordinary-vs-owner route authorization claim is possible yet.

Scope decision:
- do **not** apply development-era M001 just to manufacture Auth progress. M001 also creates organizations, expert/compliance and regulatory structures outside this login/registration/authorization continuation.
- do **not** treat the user's previously tested local/private staged-session code as committed or hosted evidence. It is intentionally not assumed to exist on GitHub and its simulations are not repeated here.

Next real protected acceptance sequence:
1. configure two real, distinct Turnstile widgets for the canonical protected host;
2. configure the provider widget secret in **NIVEDGE Production native Supabase Auth CAPTCHA** and keep the app widget secret server-only;
3. confirm Supabase Auth service settings: signup remains controlled, email confirmation/OTP settings are reviewed, and a production-capable email path exists;
4. create exactly two controlled real accounts through an approved protected path: one ordinary account and the owner account expected by the NIVEDGE server-side admin allowlist;
5. prove a real provider-protected email code request/verification for each controlled account;
6. verify ordinary account: authenticated account access succeeds but `/admin` fails closed;
7. verify owner account: authenticated account access succeeds and `/admin` succeeds only when the verified email matches the server-side admin allowlist;
8. record Auth/provider logs and exact protected-host evidence before changing `provider_otp_captcha_verified`, `email_otp_delivery_verified`, `domain_browser_acceptance_verified` or `production_auth_approved`.

Current access blocker:
- the connected Supabase tools can inspect database/project state but expose **no Auth service config read/write action** for native CAPTCHA/SMTP/signup settings;
- this chat's container cannot reach the public Supabase host for a direct provider POST probe;
- browser dashboard access is unavailable in this chat context;
- no Cloudflare Turnstile management plugin/tool is available here;
- therefore native CAPTCHA configuration and the first real protected OTP must be performed through authenticated Supabase + Cloudflare dashboard/Management API access before hosted account-role acceptance can continue. This is an access/tooling blocker, not a code-design blocker.


### Production Auth continuation — designation-before-acceptance hardening

Status: **MERGED, POST-MERGE VERIFIED AND LIVE PROTECTED DEPLOYMENT PROMOTED** on 2026-12-07 IST.

The current production Auth gate had one sequencing defect: while Auth was unapproved it rejected any production Supabase designation, even though issue #16 requires a new isolated production environment to be created/designated first and then verified before approval.

This slice corrects the rollout model without enabling production Auth:
- readiness schema moves to `nivedge-production-auth-readiness/v2`;
- adds explicit states `not_designated`, `designated_unbound`, and `accepted_bound`;
- a distinct production project may be recorded in `designated_unbound` while live Vercel customer Auth, Supabase URL and publishable key remain absent;
- NIVEDGE Development and every externally forbidden project remain invalid production refs;
- final `accepted_bound` still requires migrations, RLS/grants, security/performance/health checks, backup/restore, Turnstile, OTP delivery, domain-browser acceptance, secret custody and rollback evidence;
- a new deterministic lifecycle test is added to CI before the production readiness checker.

No Supabase project has been created by this slice, no cost has been accepted, no production secret has been added and production customer Auth remains disabled.

Merged main: `4e0c89ec3b28939cea7cf6868acc6e36fb33993f`.

Green on final PR head `8c1b92e90d43466b0d2f5a11b56c144f7ad70932`:
- CI/customer Auth `47769380780`;
- Cloudflare Preview `47769380797`;
- Isolated Product Browser Rehearsal `47769380823`.

Green again on merged `main`:
- CI/customer Auth `47770008540`;
- Cloudflare Development `47770008511`;
- Isolated Product Browser Rehearsal `47770008471`.

Protected Vercel deployment:
- deployment `dpl_CCFKo4LCaLSWzpHTHnfAWXQZYAbv`;
- exact Git SHA `4e0c89ec3b28939cea7cf6868acc6e36fb33993f`;
- candidate health/home/sign-in/register passed and `/admin` remained 404/fail-closed;
- `nivedge.net` and `www` now point/redirect to this exact deployment;
- SSO remains enabled for all targets and automatic custom-domain assignment remains disabled;
- no recent Vercel runtime errors were observed;
- production environment key audit found no `NEXT_PUBLIC_SUPABASE_URL`, no Supabase publishable key, no privileged Supabase key and no production Turnstile keys.

Next production-persistence action is intentionally account-gated: select the Supabase organization, quote the project cost, explicitly accept any non-zero cost, then create a new `ap-south-1` NIVEDGE Production project and record it as `designated_unbound` before applying/validating migrations.


### PR #436 — NIVEDGE-only project isolation contract

Status: **MERGED, POST-MERGE VERIFIED AND LIVE PROTECTED DEPLOYMENT PROMOTED** on 2026-12-07 IST.

Merged main: `ce5c2f2215daaa8333b33ddb1790c4eaa1dfe735`.

Delivered:
- added `config/project-isolation.json` as the machine-readable NIVEDGE project identity and isolation contract;
- binds the NIVEDGE repository, `nivedge.net`, Vercel project `prj_x0QScw5btvZenZn0Nd5iCFpUM16s` and dedicated NIVEDGE Development Supabase ref `pnnnujpxugsuiqmcatcz`;
- explicitly forbids cross-project database, secret, domain and deployment reuse;
- production Supabase, when designated, must be distinct from NIVEDGE Development and every forbidden external project;
- CI now runs `check:project-isolation-boundary` on every PR/push and the normal `verify` chain;
- runtime isolation tests derive forbidden external Supabase projects from the contract instead of a one-off hard-coded test;
- project-specific prose was removed from runtime modules so cross-product identities are not coupled into implementation comments;
- the checker blocks foreign **technical identifiers/configuration**, while allowing harmless explanatory documentation.

QA findings corrected before merge:
- the first guard correctly caught two existing runtime comments containing another product's name; wording was made product-neutral;
- the first technical-marker refinement contained an invalid regular-expression escape; CI rejected it and the regex was corrected rather than weakening the guard;
- final live route audit on `/`, `/markets`, `/options`, `/research`, `/trader`, `/paper-trades`, `/sign-in` and `/register` found NIVEDGE branding and no foreign-product marker.

Green on final PR head `befa3b1fc6a09fa7b55232d6cb3b6d808913f014`:
- CI/customer Auth `47695614248`;
- Cloudflare Preview `47695614176`;
- Isolated Product Browser Rehearsal `47695614101`.

Green again on merged `main`:
- CI/customer Auth `47696154366`;
- Cloudflare Development `47696154318`;
- Isolated Product Browser Rehearsal `47696154352`.

Protected Vercel deployment:
- deployment `dpl_C1vJ7aSdKxqFSsVsz2hPArR3dhmA`;
- exact Git SHA `ce5c2f2215daaa8333b33ddb1790c4eaa1dfe735`;
- `nivedge.net` points to this exact deployment;
- `www.nivedge.net` redirects to the apex;
- SSO remains enabled for all targets;
- automatic custom-domain assignment was reasserted disabled before promotion;
- candidate and final apex checks returned 200 for health/home/core public/Auth-entry routes;
- `/admin` remains 404 while production customer Auth is disabled;
- post-candidate runtime error scan found no recent errors.

This is now an executable release rule: NIVEDGE work must remain NIVEDGE-only. It does not authorize touching another project's repository, database, secrets, domain or deployment.

### PR #435 — NIVEDGE violet brand system and fail-closed admin console

Status: **MERGED, POST-MERGE VERIFIED AND LIVE PROTECTED DEPLOYMENT PROMOTED** on 2026-12-07 IST.

Merged main: `d07870d73954c90152e9ea60476ed81ca31323ec`.

Delivered:
- migrated the global shell, homepage, Markets, Options, Research, Trader, Paper Trades, Watchlist, Brokers, Experts, Opportunities, chart/context and protected account surfaces from the retired maroon/cream brand treatment to the current NIVEDGE violet/lavender system;
- retained green/red/amber only for market/status semantics instead of decorative branding;
- browser theme color now uses NIVEDGE purple `#5e0195`;
- added a server-only normalized administrator email allowlist and configured production `NIVEDGE_ADMIN_EMAILS` for `sumit@nivedge.net`;
- added a fail-closed `/admin` console requiring production customer Auth, a verified Supabase user and the server allowlist;
- administrator status does not grant broker, execution, compliance or publication capability;
- account navigation exposes the admin console only after verified server-side authorization.

Green on final PR head `b41b8cf147c2f1a2b92c9b0d383f90d87a98751b`:
- CI/customer Auth `47693535980`;
- Cloudflare Preview `47693535989`;
- Isolated Product Browser Rehearsal `47693536000`.

Green again on merged `main`:
- CI/customer Auth `47694199968`;
- Cloudflare Development `47694200005`;
- Isolated Product Browser Rehearsal `47694199980`.

Initial protected deployment after #435:
- Vercel deployment `dpl_4H8zxfex42hRh6rtPYiPoYRP1r9Z`;
- exact Git SHA `d07870d73954c90152e9ea60476ed81ca31323ec`;
- homepage/sign-in/register returned 200 with the new logo/theme;
- `/admin` remained fail-closed because production customer Auth is still unapproved.

Production Auth remains blocked under issue #16 until one distinct NIVEDGE Production Supabase/Auth project and all required RLS, backup/restore, Turnstile, email, secret-custody, protected-domain browser and rollback evidence are accepted.

### PR #433 — conditional Trader planner lazy loading

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-07 IST.

Merged main: `b6acb7e1bda71002205c606fa0abf8d76c4474ee`.

Delivered:
- moved the option manual paper planner and broker-linked manual cash planner behind separate Next.js dynamic imports;
- default `/trader` no longer cold-loads those conditional planner implementations when neither reviewed context is present;
- preserved the same paper-only, session-only, no-order/no-fill/no-position boundaries when a planner is actually rendered;
- tightened the global cold same-origin JavaScript ceiling from 190,000 to **185,000 bytes** after measured improvement;
- added source guards preventing eager planner imports and a real `NSE:INFY` browser journey proving the broker-linked lazy chunk calculates, saves and restores its session-only draft;
- QA corrected an ambiguous `₹55.00` browser assertion by binding it to the semantic Target row inside the broker-linked hypothetical-outcomes region rather than weakening coverage.

Measured final-head and merged-main performance:
- cold `/trader` script transfer: **172,449 bytes**;
- merged-main local LCP: about **140 ms**;
- Find open-to-ready: about **839 ms**;
- disabled-Auth `/api/account/session` probes: **0**.

Green on final PR head `770b7385d41b7de6604308be7a72a505d93e7450`:
- CI/customer Auth `47689126597`;
- Cloudflare Preview `47689126574`;
- Isolated Product Browser Rehearsal `47689126576`.

Green again on merged `main`:
- CI/customer Auth `47689653765`;
- Cloudflare Development `47689654169`;
- Isolated Product Browser Rehearsal `47689653830`.

Protected Vercel candidate:
- exact reviewed deployment: `dpl_GkLcWZZBkAT3Ljz8ht8zxvZypCii`;
- exact Git SHA: `b6acb7e1bda71002205c606fa0abf8d76c4474ee`;
- `nivedge.net` and the `www` 308 redirect point to this deployment;
- Vercel SSO protection remains enabled for all targets;
- automatic custom-domain assignment remains disabled;
- production customer Auth remains disabled and publication/indexing remains fail-closed.

Operational release evidence:
- a previously requested asynchronous promotion later moved the protected apex backward to older #422 deployment `dpl_BeHC85LtfR1YhZ12HxUdYhyMfg7F`;
- the apex was immediately restored to verified #431 deployment `dpl_F3gvWA3GSwWBw9Zpk3mTYgZto6MR`;
- #433 was promoted only after re-reading current `main`, confirming exact SHA/READY state, green merged-main gates, SSO scope `all`, and reasserting automatic custom-domain assignment disabled; the alias itself was then polled until it confirmed `dpl_GkLcWZZBkAT3Ljz8ht8zxvZypCii`.

External/hosted gate recheck after #433:
- latest connected-mailbox search found no newer substantive TrueData/Dhan/Zerodha/NSE Data/Global Datafeeds production approval;
- NIVEDGE Development still reports `ACTIVE_HEALTHY` while advisor checks report hibernation and migration listing fails PostgreSQL `28P01`; hosted DB/Edge promotion remains blocked;
- GitHub repository rulesets remain empty; issue #8 still requires repository-administration access.

This PR changes measured client loading only. It does not enable anonymous publication, production Auth, a licensed Indian public feed, production broker execution or hosted Supabase changes.

### PR #431 — stale Vercel promotion guard

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-06 IST.

Merged main: `9bd228a662e9c3b46c8033a481e59303f0e71f82`.

Delivered:
- executable pre-promotion validation for a reviewed Vercel deployment Git SHA;
- candidate must be `READY`, Vercel SSO/deployment protection must cover `all` targets and automatic custom-domain assignment must remain disabled;
- exact-current-main deployment SHAs pass;
- an older candidate may pass only when it is an ancestor of current `main` and **every** intervening path is limited to `docs/**` or `PROJECT_STATUS.md`;
- any application, configuration, workflow, package or other runtime-affecting drift blocks promotion;
- unrelated/rewritten candidates fail closed;
- publication-readiness, CI, ADR-008 and the release checklist now carry the same policy.

Why this was added:
- a real asynchronous Vercel promotion demonstrated that a stale reviewed deployment can move the protected custom domain backward after GitHub `main` has advanced;
- the domain was restored to the newer reviewed candidate before the new guard was implemented;
- PR #431 now converts that operational lesson into an executable source policy.

Green on final PR head `f2609a184e61d15677681c7e9b0185f9bc3b79f9`:
- CI/customer Auth `47680626271`;
- Cloudflare Preview `47680626210`;
- Isolated Product Browser Rehearsal `47680626262`.

Green again on merged `main`:
- CI/customer Auth `47681110439`;
- Cloudflare Development `47681110533`;
- Isolated Product Browser Rehearsal `47681110746`.

Protected Vercel candidate:
- exact reviewed deployment: `dpl_F3gvWA3GSwWBw9Zpk3mTYgZto6MR`;
- exact Git SHA: `9bd228a662e9c3b46c8033a481e59303f0e71f82`;
- `nivedge.net` and the `www` 308 redirect point to this deployment;
- Vercel SSO protection remains enabled for all targets;
- automatic custom-domain assignment remains disabled;
- production customer Auth remains disabled and publication/indexing remains fail-closed.

External/hosted gate recheck after #431:
- issue #7 was refreshed to the current Vercel/Cloudflare/provider topology without closing the gate;
- no new substantive TrueData/Dhan/Zerodha/NSE Data/Global Datafeeds approval was found in the connected mailbox;
- NIVEDGE Development still reports `ACTIVE_HEALTHY` while security/performance/health checks say hibernated and migrations, table inspection and read-only SQL fail PostgreSQL `28P01`; hosted DB/Edge promotion remains blocked.

This PR changes release safety only. It does not enable anonymous publication, production Auth, a licensed Indian public feed, production broker execution or hosted Supabase changes.

### PR #429 — skip disabled customer-Auth session probes

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-06 IST.

Merged main: `d89b053d6c3161f531bda064ffad1124f3b7902e`.

Delivered:
- root layout passes the explicit non-secret server-side `NIVEDGE_CUSTOMER_AUTH_ENABLED === "true"` boundary to the global header;
- when customer Auth is disabled, the header preserves **Sign in** / **Create account** navigation but performs **no** `/api/account/session` request;
- when customer Auth is enabled, the existing private session-status endpoint and session-aware Account navigation remain unchanged;
- isolated product rehearsal remains session-probe-free;
- no new `NEXT_PUBLIC_*` Auth-enable variable was introduced;
- production browser acceptance now tracks `sessionProbeRequests` as a hard budget of **0** on every measured public route.

QA:
- the new `test:public-header-auth-network` source contract passed;
- CI exposed one stale `test:customer-auth-entry` assertion that only recognized the older rehearsal-only guard. It was reconciled to require the stronger `!customerAuthEnabled || isolatedProductRehearsal` boundary while retaining the real session fetch for enabled Auth;
- enabled-Auth OTP/session + Chromium registration/sign-in rehearsal stayed green.

Measured exact-head and merged-main browser evidence:
- all 11 measured routes report `sessionProbeRequests: 0`;
- existing 190 KB cold same-origin JavaScript ceiling remains green;
- merged-main largest measured script payload remains Trader at about **176.9 KB**;
- merged-main Find open-to-ready remains about **840-861 ms**;
- existing LCP/FCP/CLS budgets remain green.

Green on final PR head `1aa4f5647f3c93f5bce10707410a406146f135dc`:
- CI/customer Auth `47664399661`;
- Cloudflare Preview `47664399665`;
- Isolated Product Browser Rehearsal `47664399613`.

Green again on merged `main`:
- CI/customer Auth `47664870918`;
- Cloudflare Development `47664870987`;
- Isolated Product Browser Rehearsal `47664870916`.

Protected Vercel candidate:
- exact reviewed deployment: `dpl_EWasSB1eXtB4ELfBs51wDNEJ6ijc`;
- exact Git SHA: `d89b053d6c3161f531bda064ffad1124f3b7902e`;
- candidate and apex `/healthz` return 200 with no-store/security headers;
- root remains `noindex, nofollow` and `robots.txt` remains `Disallow: /`;
- sign-in remains fail-closed with production customer Auth disabled;
- `/api/account/session` remains private/no-store and returns `{"available":false,"authenticated":false}` if called directly;
- `nivedge.net` now points to this deployment;
- `www.nivedge.net` remains a permanent 308 redirect to the apex;
- Vercel SSO protection remains enabled for all targets;
- no recent Vercel runtime errors were found after promotion.

This removes unnecessary public-route network/server work without changing authorization or enabling production Auth.

### PR #427 — lazy-loaded global Find payload and measured JS budget

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-06 IST.

Merged main: `3c791ae25bc5dc42bba579a753f1067be14eeb76`.

Delivered:
- kept a small always-loaded global Find launcher with the visible trigger, keyboard `/` shortcut, Escape handling and trigger focus restoration;
- moved the dialog, destination catalog and reviewed index/crypto/FX symbol-search catalog behind React `lazy()` + `Suspense`;
- preserved transport-free reviewed-symbol search, destination routing and dialog accessibility;
- tightened the mobile cold same-origin JavaScript ceiling from 225,000 to **190,000 bytes** based on measured evidence;
- changed Find readiness measurement from navigation-relative time to the actual user **open action -> dialog ready** interval;
- added regression guards preventing the heavy destination/search payload from silently returning to the always-loaded launcher;
- no provider, broker, Auth, database, DNS, publication or execution behavior changed.

QA found and corrected three real/stale regressions before merge:
- the Watchlist regression still looked for its destination in the old launcher after destinations moved into the lazy dialog;
- the Strategy Lab regression had the same stale assumption;
- browser rehearsal exposed that the refactor deferred focus restoration with `requestAnimationFrame`, so Escape could complete before focus returned to the Find trigger. Immediate focus restoration was restored and permanently source-guarded.

Measured final-head performance:
- all 11 measured mobile routes remain below the new 190 KB cold-script ceiling;
- largest route: Trader at **176,912 bytes**;
- Find open-to-ready latency: **868-893 ms** across the measured route set;
- local LCP/FCP remained well inside existing regression budgets and CLS remained 0.

Green on the final PR head `d2c12656c678cf1aac7e96ada065e255835e9aeb`:
- CI/customer Auth `47662375798`;
- Cloudflare Preview `47662375766`;
- Isolated Product Browser Rehearsal `47662375840`.

Green again on merged `main`:
- CI/customer Auth `47662829519`;
- Cloudflare Development `47662829561`;
- Isolated Product Browser Rehearsal `47662829501`.

Protected Vercel candidate:
- exact reviewed deployment: `dpl_DL4bfefLXDpiu6rouDd5dwUborpk`;
- exact Git SHA: `3c791ae25bc5dc42bba579a753f1067be14eeb76`;
- candidate health returned 200 with no-store and security headers;
- root metadata remains `noindex, nofollow`;
- `robots.txt` remains `Disallow: /`;
- sign-in remains fail-closed with production customer Auth disabled;
- `nivedge.net` now points to this deployment;
- `www.nivedge.net` remains a permanent 308 redirect to the apex;
- Vercel SSO protection remains enabled for all targets.

This remains a **protected pre-launch candidate**, not anonymous production acceptance.

### PR #425 — request-cached public marketplace read models

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-06 IST.

Merged main: `9237fdf79748e3eb281acf7ad62737cf8c934071`.

Delivered:
- a `server-only` React request cache for the already-public Experts, Trade Ideas and Research read model;
- exact-key deduplication for repeated expert slug / opportunity version lookups shared by metadata and page rendering;
- no persistent cross-request cache and no `unstable_cache`;
- explicit exclusion of Auth/session, account/broker state and live market prices;
- a dedicated `test:public-read-model-cache` CI gate plus existing Research/design invariants updated to verify the new controlled composition rather than direct factory calls.

QA caught two stale source assertions during review: the Research workspace test and design-component invariant still required direct raw read-model factory usage. Both were updated to verify the request-cached boundary while retaining the same empty-by-default repository/fail-closed guarantees.

Green on the final PR head `0d4bdca98a6e7c02ff780e67a604f1b8f78d3928`:
- CI/customer Auth `47659621034`;
- Cloudflare Preview `47659621030`;
- Isolated Product Browser Rehearsal `47659621076`.

Green again on merged `main`:
- CI/customer Auth `47660089307`;
- Cloudflare Development `47660089272`;
- Isolated Product Browser Rehearsal `47660089373`.

Protected Vercel candidate:
- exact reviewed deployment: `dpl_7PFeac7gn2noq7VQiPRFoA7x52J6`;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` redirects 308 to the apex;
- Vercel SSO protection remains enabled for all targets;
- production `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- no production Supabase URL/publishable key or anonymous publication was activated.

This slice does not activate persistence, providers, brokers, customer Auth, indexing or live execution.


### PR #422 — Data Saver-aware live crypto streaming

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-06 IST.

Merged main: `cbdb9ccc5c55742985447d63ef4e90225154bdb8`.

Delivered:
- shared one strict browser Data Saver reader between TradingView and the public crypto live-stream client;
- no WebSocket opens until browser network preference is known;
- Data Saver pauses automatic continuous crypto streaming while retaining the server-rendered REST snapshot;
- an explicit **Start live stream** action can override Data Saver only for the current symbol/session;
- QA found and fixed a subtle stale-override case: the manual override now resets when symbol/environment context changes, so returning to a previous symbol cannot silently reactivate it;
- browser connection changes cancel/close automatic reconnect when Data Saver becomes active unless the current explicit override applies;
- no local/session storage or cookie persistence is used for the override;
- isolated product rehearsal remains stronger than the override and exposes no live-stream start control;
- existing Kraken shared stream, CRC32 integrity, stale-stream/retry server boundaries and provider-rights boundaries remain unchanged.

Green on the final PR head:
- CI/customer Auth `47657760962`;
- Cloudflare Preview `47657760882`;
- Isolated Product Browser Rehearsal `47657760908`.

Green again on merged `main`:
- CI/customer Auth `47658195001`;
- Cloudflare Development `47658194988`;
- Isolated Product Browser Rehearsal `47658195007`.

Protected Vercel candidate:
- exact reviewed deployment: `dpl_BeHC85LtfR1YhZ12HxUdYhyMfg7F`;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` redirects 308 to the apex;
- Vercel SSO protection remains enabled for all targets;
- production `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- no production Supabase URL/publishable key or anonymous publication was activated.

### PR #423 — approved uploaded NIVEDGE logo

Status: **MERGED, POST-MERGE VERIFIED AND PROTECTED-CANDIDATE PROMOTED** on 2026-12-06 IST.

Merged main: `4dceb47b652e21de29c24c196624df634f72147d`.

Delivered:
- the exact user-supplied NIVEDGE horizontal wordmark is used in the global header/footer;
- a matching compact uploaded symbol is used as the site icon;
- only empty image margin/compression was adjusted for web delivery; the artwork itself was not redesigned;
- responsive sizing was added without changing product navigation;
- product-shell, stable Cloudflare deployment and real browser assertions prevent silent branding reversion.

QA caught one stale browser assertion that still expected the old PNG favicon; it was corrected to verify the new wordmark and JPG symbol explicitly.

Green on the final PR head:
- CI/customer Auth `47656552778`;
- Cloudflare Preview `47656552840`;
- Isolated Product Browser Rehearsal `47656552824`.

Green again on merged `main`:
- CI/customer Auth `47657050482`;
- Cloudflare Development `47657050454`;
- Isolated Product Browser Rehearsal `47657050455`.

The logo was first promoted to protected Vercel deployment `dpl_HfNGMHWievydSfumqGc1P1o38QCZ`; the later #422 candidate superseded it without changing the approved logo.

### PR #419/#420/#421 — measured Stage 14 and CI reliability hardening

Status: **MERGED AND VERIFIED** on 2026-12-06 IST.

- **#419** merged `b233494f84a562b539be8908a644311a5950fb0c`: adds deterministic local mobile LCP <= 2.5s and CLS <= 0.1 regression budgets to the existing production-browser smoke. This is local CI evidence, not production p75 CWV or INP evidence.
- **#420** merged `eb73ebc7e2f6b14c1589fdd4ff85914a63a651ea`: adds bounded reviewed-symbol search to global Find for the approved index/crypto/FX catalogs without provider/database calls or arbitrary cash-equity inference.
- **#421** merged `170bfad578591a9d7da84e15264dddb8e8f4254b`: fixes disposable customer-Auth CI port collisions by allocating unique loopback ports; production Auth/network configuration is unchanged.
- **#418** merged `11e3f7e9210a95add62f91706cc56088f484ba12`: reconciles the provider-qualification and production-Auth checkpoint after #417.

### PR #417 — production customer Auth readiness gate

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `0309bfe770b5a3250bcd50253cab2343d5b764f9`.

Delivered:
- machine-readable production Auth readiness bound to issue #16;
- production Auth remains disabled unless a distinct production Supabase project is designated and migrations, RLS/grants, security/performance/health checks, backup/restore, production Turnstile, OTP/email, secret custody, protected-domain browser acceptance and rollback are all verified;
- NIVEDGE Development and the PlaceAI-associated Supabase project are explicitly forbidden as production Auth projects;
- application source is guarded against concrete privileged Supabase credential identifiers;
- `.env.example` documents the server-only `NIVEDGE_TURNSTILE_SECRET_KEY` boundary and rejects browser-exposed Turnstile secret aliases;
- Vercel production metadata remains fail-closed: customer Auth disabled, no production Supabase URL/publishable key, and the legacy privileged Supabase key removed from the production target.

QA caught one false-positive guard against a security comment containing `service_role`; the check was narrowed to concrete credential identifiers without weakening the existing auth-specific privileged-key controls.

Green before merge on final head `9f87101219334ce1c13c4cef8f0bee7a25a8e080`:
- CI/customer Auth `47647689085`;
- Cloudflare Preview `47647688993`;
- Isolated Product Browser Rehearsal `47647688988`.

Green again on merged `main`:
- CI/customer Auth `47648106820`;
- Cloudflare Development `47648106791`;
- Isolated Product Browser Rehearsal `47648106738`.

No production Supabase project was created and no production customer Auth was enabled.

### PR #411 — upgraded customer registration/sign-in interface

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `b5fc5f361abbb594cbd5081b141f1f1df102ea3e`.

Delivered:
- redesigned passwordless customer Auth entry with explicit Sign in / Create account intent;
- clearer two-step email verification, security-boundary copy, OTP/error states and responsive/accessibility behavior;
- preserved the existing Supabase/Turnstile fail-closed boundaries rather than moving authorization into presentation code.

Green before merge:
- CI `47640685164`;
- Cloudflare Preview `47640972548`.

Green again on merged `main`:
- CI `47640972030`;
- Cloudflare Development `47640972051`.

### PR #413 — production Auth activation hardening

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `612d0c7115b7146787776c70d77f5a7d7b186e51`.

Delivered:
- direct server-side Cloudflare Turnstile Siteverify with timeout plus hostname/action binding;
- production-only Turnstile secret gate before customer Auth can be exposed;
- sign-in remains account-enumeration resistant;
- isolated local captcha rehearsal remains available for CI/browser testing;
- production Auth remains disabled until an isolated production Supabase/Auth environment and real Turnstile credentials are approved.

Green before merge:
- CI `47643114802`;
- Cloudflare Preview `47643550229`;
- Isolated Product Browser Rehearsal `47643114762`.

Green again on merged `main`:
- CI `47643550067`;
- Cloudflare Development `47643550026`;
- Isolated Product Browser Rehearsal `47643550035`.

### PR #414 — customer Auth entry completion, recovery and session navigation

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `c5de3b3c6490d0dd64c08bc1b222c4967bc4ae80`.

Delivered:
- safe same-site post-Auth continuation with internal-only return-path allowlisting;
- return-path normalization rejects raw/encoded control characters, encoded slash/backslash tricks, Auth/API/development recursion and external redirects;
- fresh Turnstile verification for OTP resend/recovery;
- intent-aware registration/sign-in UI;
- private `no-store` session-status endpoint exposing only availability/authenticated booleans;
- session-aware header navigation;
- fail-safe proxy behavior when production Supabase is undesignated;
- removed an unverified production-domain claim from the Auth fallback;
- product rehearsal isolation prevents session probing from manufacturing production Auth dependencies.

QA caught and corrected the encoded-CR/LF redirect case before merge; no redirect test was waived.

Green before merge on final head `ad20aabce6d718552d5903b172a21058b8e2dc7c`:
- CI/customer Auth `47645444933`;
- Cloudflare Preview `47645444944`;
- Isolated Product Browser Rehearsal `47645444950`.

Green again on merged `main`:
- CI `47645901098`;
- Cloudflare Development `47645901089`;
- Isolated Product Browser Rehearsal `47645901006`.

### PR #415 — protected custom-domain / Vercel production-candidate topology

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `078cc1fc01487176bc75a2d4d3623f167ed313f1`.

Infrastructure audit found that Vercel was not merely historical: `nivedge.net` and `www.nivedge.net` had been acquired externally, attached and verified on the Vercel project, and the Git integration had continued creating previews/production deployments despite the existing source `git.deploymentEnabled: false`.

Pre-launch runtime controls applied before merge:
- Vercel deployment protection changed to **all** targets, including custom domains;
- Vercel project preview deployments disabled; Cloudflare remains the reviewed PR-preview path;
- automatic Vercel custom-domain assignment disabled;
- domain attachments retained; no DNS/domain deletion;
- after these controls, #414 merge and #415 PR creation produced no new Vercel Git deployment.

Repository controls delivered:
- source `git.deploymentEnabled: false` retained plus compatibility `github.enabled: false`;
- machine-readable acquired/configured/protected domain state;
- machine-readable expected Vercel pre-launch controls;
- ADR-008: Cloudflare remains development/PR-preview; Vercel is protected pre-launch domain host and current production-hosting candidate, **not production-accepted**;
- charter, architecture, environment, security, rollback, release, DNS, CI/CD, production-acceptance and risk records reconciled;
- publication/current-platform guards enforce the protected pre-launch topology.

Green before merge on final head `396070faa317d6b7ea7c7aeb18b481ff4833c9d1`:
- CI/customer Auth `47646600653`;
- Cloudflare Preview `47646600689`.

Green again on merged `main`:
- CI/customer Auth `47646762829`;
- Cloudflare Development `47646762824`.

Vercel did not create a new deployment for the merge at the first post-merge audit; the custom domain remained attached, verified and protected while pinned to the earlier candidate deployment.

### PR #406 — background-alert invariant deduplication

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `f74a19e1d39a796a41cedec4baafd2b8f384e97b`.

Delivered:
- repository-tree audit found only two exact duplicate blobs, both intentional Supabase migration/review mirrors;
- consolidated repeated SHA-256 hashing, canonical JSON hashing and bounded opaque-reference validation across the background-alert/watchlist subsystem into one shared invariant module;
- added `check:background-alert-invariants` so CI fails if those helpers are copied back into individual alert modules;
- no alert semantics, provider behavior, database schema, scheduler, notification transport or order execution was activated.

Green before merge:
- CI `47562840704`;
- Cloudflare Preview `47562840644`;
- Isolated Product Browser Rehearsal `47562840773`.

Green again on merged `main`:
- CI `47563272995`;
- Cloudflare Development `47563272963`;
- Isolated Product Browser Rehearsal `47563272965`.

### PR #407 — pre-launch hosting/domain governance reconciliation

Status: **MERGED AND VERIFIED** on 2026-12-06 IST.

Merged main: `95dc381af6505c78540406fc7366c8ccf1971bff`.

Delivered:
- superseded the historical Vercel-only ADR and recorded Cloudflare as the canonical development/PR-preview path while production hosting remains undesignated;
- corrected the stale claim that a NIVEDGE custom domain had already been acquired;
- added the 2026-12-06 pre-launch infrastructure audit and reconciled the risk register;
- hardened `check-current-platform-docs` so stale Vercel-only, false domain-acquisition or missing current-risk claims fail CI;
- no DNS, production deployment, Supabase schema, secret or provider/broker configuration changed.

Green before merge:
- CI `47563388504`;
- Cloudflare Preview `47563388642`.

Green on merged `main`:
- CI `47563625259`;
- Cloudflare Development `47563625195`.

### PR #408 — Supabase broker Edge source-parity guard

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `510765104defef1083f6391588666a447717e042`.

Delivered:
- recorded the reviewed `broker-zerodha` source identity and the observed hosted version-6 source drift in an explicit development source-promotion manifest;
- confirmed hosted `index.ts` and `core.ts` differ from repository source while `deno.json` matches;
- added `check:broker-edge-source-manifest`, which fails CI when reviewed broker Edge source changes without manifest reconciliation;
- kept `production_approved: false` and deployment blocked until database inspection/schema/RLS/grant/runtime prerequisites are verifiable;
- no Edge redeployment, database migration, credential change, broker activation or live execution occurred.

Green before merge:
- CI/customer Auth `47563715276`;
- Cloudflare Preview `47563715369`;
- Isolated Product Browser Rehearsal `47563715323`.

Green again on merged `main`:
- CI `47564169601`;
- Cloudflare Development `47564169667`;
- Isolated Product Browser Rehearsal `47564169604`.

### PR #409 — fail-closed public indexing/publication readiness

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `8b25941515755570a45dab648a9ac66e405de272`.

Delivered:
- added machine-readable publication readiness with public indexing, production hosting, legal publication, production Auth/persistence and custom-domain DNS approvals all explicitly false;
- retained critical release gates #6/#7/#8/#16;
- added `check:publication-readiness` so incomplete launch readiness requires root noindex/nofollow, site-wide robots fallback and exact-host publisher gating;
- Cloudflare development/preview configuration is forbidden from activating publisher/AdSense host settings while publication readiness is incomplete;
- public indexing can only be approved when all production/publication approvals are true and the critical open-gate list is empty;
- no DNS, indexing, legal copy, production environment, provider or broker activation occurred.

Green before merge:
- CI/customer Auth `47564239667`;
- Cloudflare Preview `47564239620`;
- Isolated Product Browser Rehearsal `47564239790`.

Green again on merged `main`:
- CI `47564703037`;
- Cloudflare Development `47564702999`;
- Isolated Product Browser Rehearsal `47564703052`.

### PR #361 — foreground browser price-alert notifications

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `1eafc1f344a2b2fa4c22efb492c90a7d094c6061`.

Final verified PR head: `d21b6cefcd48769a465a064d4ad6d8b24feb8a73`.

Green before merge:
- CI;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main` (`1eafc1f344a2b2fa4c22efb492c90a7d094c6061`):
- CI;
- Cloudflare Development;
- Isolated Product Browser Rehearsal.

The browser rehearsal originally exposed two environment-specific cases instead of being waived: an unsupported Notifications API and a runner-level denied permission despite an attempted Playwright grant. The final acceptance verifies the actual permission-aware UI state and retains the granted/default flows where the browser exposes them.

Delivered scope:
- explicit notification permission behavior;
- one notification when a loaded snapshot first satisfies an enabled alert;
- sustained-condition deduplication;
- re-arm after returning to waiting/disabled;
- outage-safe delivery state;
- cleanup when an alert is removed;
- no service worker, timer, server scheduler, provider poller, background-monitoring claim or order execution.

Next Stage 8 work is server/background evaluation architecture, delivery audit/rate limits, notification preferences and the remaining alert families. Do not rebuild foreground delivery.

### PR #363 — preference planning defaults reconciliation

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `d68099fbf76f191da525254ba96028fafc93b995`.

The stale intent from PR #354 was reconciled onto current Trader/Watchlist behavior without replacing the newer watchlist, account-sync, notification or performance work. PR #354 was then closed as superseded.

Delivered:
- protected Account Preferences exposes explicit planning launch links;
- bounded quantity hints can prefill paper planning;
- bounded above/below hints can preselect the Watchlist condition;
- public routes revalidate query hints;
- precedence remains saved draft -> verified option lot size -> explicit quantity hint;
- risk-per-trade is not silently auto-applied;
- no alert, paper draft, position, broker authorization or order is auto-created.

Green before merge:
- CI;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main`:
- CI;
- Cloudflare Development;
- Isolated Product Browser Rehearsal.

### PR #367 — account notification intent gates foreground alerts

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `f8c79e4181019a1d6a2278b10d31660feb00ab82`.

Delivered:
- the existing account `priceAlertNotificationIntent` now gates signed-in foreground price-alert notification delivery;
- intent off suppresses notification emission even when browser permission is granted and points the user back to Account Preferences;
- intent off hides the per-device opt-in control;
- intent on still requires explicit browser/device permission and does not grant permission automatically;
- signed-out/browser-only monitoring retains the existing explicit device-only opt-in;
- alert trigger deduplication/re-arm behavior is unchanged;
- the preference remains user-editable metadata and is never used as authorization.

Green before merge on the rebased current-main head:
- CI verify/build/performance;
- customer Auth / OTP / Chromium lifecycle;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main`:
- CI push run `47436246160`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47436246214`;
- Isolated Product Browser Rehearsal push run `47436246091`.

This closes the current foreground notification-preference consumption gap. It does **not** add service workers, server scheduling, provider polling, notification vendors, background monitoring, market-data rights or execution authority.

### PR #371 — bounded background alert evaluation contract

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `c391b18bfd91d7e4f9a89bc8b6b983c59286e452`.

Delivered:
- deterministic account-scoped background-ready price-alert evaluation;
- bounded alert/observation/delivery-intent cycle capacity;
- freshness/future-skew rejection;
- first-trigger episode creation and sustained-trigger deduplication;
- re-arm on waiting, disabled and removed alerts;
- notification-intent and per-cycle rate deferral without manufacturing new episodes;
- metadata-only audit envelopes with transport/order-execution flags permanently false;
- no scheduler, provider poller, queue, database write or notification transport.

Additional QA in the final verified head explicitly covers all three re-arm paths: waiting price, disabled alert and removed alert.

Green before merge:
- CI;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main`:
- CI push run `47439061835`;
- Cloudflare Development push run `47439061898`;
- Isolated Product Browser Rehearsal push run `47439061879`.

### PR #372 — background alert persistence command contract

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `dcb0a15c0f48d7c21bd8bdb5b0481a160ce7c297`.

Delivered:
- deterministic all-or-nothing persistence command for one completed evaluation cycle;
- exact previous-state snapshot compare-and-set precondition;
- deterministic command receipts and receipt-idempotent retry semantics;
- unique delivery-intent and audit-reference preconditions;
- reload-and-recompute conflict semantics;
- delivery intents must bind a planned episode in the replacement state;
- account/cycle, audit event/instrument and chronology validation;
- bounded opaque source/reference fields;
- no Supabase client, SQL execution, migration, scheduler, queue or notification transport.

This defines the persistence contract only. Hosted database execution remains blocked until NIVEDGE Development database access is restored and inspected.

Green before merge:
- CI;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main`:
- CI push run `47440127018`;
- Cloudflare Development push run `47440127127`;
- Isolated Product Browser Rehearsal push run `47440127071`.

### PR #374 — background alert transport lifecycle contract

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `7b3f4b9f3213e5e2be84cc29bc6cf57a8a54cd22`.

Delivered:
- account/delivery-intent-bound channel permits with explicit validity windows;
- deterministic transport-attempt identity planned before any future external send;
- retry state bound to the exact retry-policy snapshot, including attempt limits and backoff values;
- retries remain on the original channel and require a fresh valid permit;
- provider acknowledgement is recorded without claiming end-user receipt;
- explicit retryable failures use deterministic capped exponential backoff;
- early retry, channel switching and retry-policy drift fail closed;
- retry exhaustion and authoritative terminal failure close the lifecycle;
- transport-unknown outcomes enter manual-review state with **no automatic retry**, preventing duplicate notification delivery after ambiguous sends;
- metadata-only deterministic transport audits retain `userDeliveryConfirmed: false` and `orderExecutionAllowed: false`;
- no HTTP request, provider send, email/SMS/web-push activation, queue, scheduler, database write, broker call or order execution.

Additional QA on the final verified head hardened:
- delivery-intent observation/evaluation chronology;
- attempt planning cannot predate delivery-intent evaluation;
- ready/attempt states reject stale outcome evidence;
- the exact retry-policy snapshot is part of attempt identity;
- lifecycle-state validation is exported for the next persistence boundary.

Green before merge:
- CI pull-request run `47442018406`;
- Cloudflare Preview run `47442018304`;
- Isolated Product Browser Rehearsal run `47442018151`.

Green again on merged `main`:
- CI push run `47442676086`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47442676397`;
- Isolated Product Browser Rehearsal push run `47442676079`.

The hosted NIVEDGE Development database connector remains independently blocked by PostgreSQL `28P01`. This source contract is therefore not hosted-persistence or live-notification evidence.

### PR #376 — background alert transport persistence command

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `7eb8089db91b664e2bdae3bbb23bd9d6b17b26a1`.

Delivered:
- deterministic, receipt-idempotent atomic persistence commands for transport lifecycle transitions;
- first transport attempt requires account/delivery-intent transport state to be absent, making concurrent first-attempt planning single-winner without a separate initialization write;
- every retry and observation transition requires an exact previous-state compare-and-set snapshot;
- referenced delivery intent must already exist;
- attempt-existence/absence preconditions are scoped to the same account and delivery intent;
- unique command, attempt, outcome and audit-reference preconditions;
- attempt planning persists replacement state, immutable attempt evidence, transport audit and command receipt as one all-or-nothing unit;
- observation application persists replacement state, immutable outcome receipt, transport audit and command receipt as one all-or-nothing unit;
- retry transitions preserve channel and exact retry-policy snapshot;
- provider acknowledgement, retryable failure, retry exhaustion, terminal failure and transport ambiguity must retain exact normalized state/audit semantics;
- next state binds the exact outcome reference; terminal/ambiguous timestamps bind the exact observation timestamp; retry scheduling must move into the future;
- runtime allowlists reject unsupported transport channels and audit event types;
- commands retain `databaseExecutedByContract: false`, `transportExecutedByContract: false`, `userDeliveryConfirmed: false`, and `orderExecutionAllowed: false`.

QA found and corrected two chronology-regression expectations before merge; no contract gate was bypassed. The final hardened head `6d3afc01b7032740f64c08a4af286a3475097d50` passed:
- CI pull-request run `47444935700`, including dedicated transport-persistence regression and customer Auth/Chromium;
- Cloudflare Preview run `47444935687`;
- Isolated Product Browser Rehearsal run `47444935697`.

Green again on merged `main`:
- CI push run `47445608727`;
- Cloudflare Development push run `47445608732`;
- Isolated Product Browser Rehearsal push run `47445608778`.

The hosted NIVEDGE Development database connector still returns PostgreSQL `28P01`; this contract therefore does not claim hosted persistence or live notification delivery.


### PR #378 — generic background-alert transport intent envelope

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `d72638067fc8a00b94b298312417fb7767b4b9e3`.

Delivered:
- the transport lifecycle no longer depends on price-alert-only target/current-price fields;
- a bounded common transport intent now carries only account scope, delivery-intent reference, trigger episode, alert identifier, observation/evaluation timestamps and opaque source provenance;
- price-specific semantics remain owned by the price evaluator/persistence boundary rather than being weakened or duplicated;
- setup/expiry, paper and broker-attention families can reuse the same permit/retry/acknowledgement/transport-persistence stack;
- chronology and bounded provenance remain fail closed;
- a valid non-price/domain alert envelope is proven to enter the existing transport lifecycle;
- no provider, scheduler, queue, database write, notification send, broker call or execution path was activated.

Green before merge on final PR head:
- CI pull-request run `47447025151`;
- Cloudflare Preview run `47447025134`;
- Isolated Product Browser Rehearsal run `47447025172`.

Green again on merged `main`:
- CI push run `47531046703`;
- Cloudflare Development push run `47531046697`;
- Isolated Product Browser Rehearsal push run `47531046742`.

### PR #379 — paper position stop/target alert contract

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `c878037b4f3788d559bb20bdfab784db8a1576fb`.

Final verified PR head: `c53b1bce2446b92b6ca9031f5e957c88929dd4e5`.

Delivered:
- the first authoritative non-price Stage 8 alert family derives stop-loss and target state only through the existing paper-trading domain (`validatePaperPositionSnapshot` + `markPaperPosition`);
- the shared account-scoped background-alert episode state can retain deterministic trigger-evidence references without replacing unrelated price-alert episodes;
- the existing evaluation audit-envelope builder is reused rather than duplicated;
- notification-intent off retains the original episode, first trigger timestamp and first trigger evidence; enabling intent while the same boundary remains met reuses that episode and emits one generic transport intent;
- sustained boundaries deduplicate after delivery is planned;
- returning inside the paper plan re-arms the alert; a genuine later re-crossing creates a new episode/delivery intent;
- stale and future marks are unavailable and cannot trigger delivery;
- active episode evaluation chronology must remain monotonic;
- generic transport lifecycle reuse is regression-tested;
- closed paper positions are rejected;
- no automatic paper close, simulated exit, provider poll, scheduler, notification transport, broker call or order execution is introduced.

Green before merge:
- CI pull-request run `47531482654`;
- Cloudflare Preview run `47531482735`;
- Isolated Product Browser Rehearsal run `47531482725`.

Green again on merged `main`:
- CI push run `47531905960`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47531905803`;
- Isolated Product Browser Rehearsal push run `47531905835`.

The current evaluation persistence command from PR #372 still validates the price-specific delivery-intent shape. PR #379 therefore proves source-level episode/audit/transport composition for paper-boundary alerts but does **not** claim generic-family hosted persistence. That persistence boundary must be generalized separately before any hosted adapter activation.


### PR #383 — non-price alert evaluation persistence contract

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `4af3c518cf690c7832ed222645374b5d7e376377`.

Final verified PR head: `f96c8476485c5af65eea9909b1a12bd0fa2ed682`.

Delivered:
- a separate non-price evaluation persistence contract keeps PR #372 strict for price-specific fields rather than weakening that validator;
- the first reviewed family, `paper_position_boundary`, reuses the exact shared evaluation-state snapshot/CAS fingerprint;
- family namespace, retained trigger evidence, generic transport-intent binding and paper audit event/reason semantics are revalidated;
- unrelated price/other-family episodes must remain unchanged across the full-state transition;
- every new delivery intent must bind exactly one planned-delivery audit and vice versa;
- deterministic all-or-nothing, receipt-idempotent, reload-and-recompute semantics are preserved;
- no database connection, SQL, scheduler, provider poll, queue, notification send, paper close, broker call or execution is activated.

Green before merge:
- CI pull-request run `47533235177`;
- final Cloudflare Preview run `47533618265`;
- Isolated Product Browser Rehearsal run `47533235193`.

Green again on merged `main`:
- CI push run `47533618196`;
- Cloudflare Development push run `47533618197`;
- Isolated Product Browser Rehearsal push run `47533618186`.

### PR #384 — setup expiry reminder/expired alert family

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `28c54c902d35d67bc2b032c39d965bee974897c3`.

Final verified PR head: `4fab72d501623a4548b322cf63398b1b91cb2b5b`.

The original #382 implementation passed its gates but became non-mergeable after #383 advanced `main`; #382 was closed as superseded and #384 reconciled the slice onto current main without discarding #383.

Delivered:
- a shared `background-domain-alert-condition` primitive centralizes account binding, immutable-definition checks, episode chronology, unavailable/waiting/re-arm behavior, first-trigger evidence, notification-intent deferral/resume, sustained deduplication, audit generation and generic transport intents;
- existing paper stop/target alerts reuse that primitive while retaining their family-specific fail-closed error contract;
- validated `PaperSetupSnapshot` data now drives bounded pre-expiry reminder and separate expired-state alert episodes;
- missing `validUntil` remains inactive rather than fabricated;
- reminder intent-off state retains the original episode/evidence and later intent-on resumes that same episode;
- reminder→expired transition re-arms the reminder and starts a separate expired episode;
- harmless recapture of the same setup version does not manufacture definition drift, while reminder-policy identity/value drift fails closed;
- setup alert identity fields are independently bounded;
- current withdrawn/suspended/compliance-review status is **not** inferred from historical setup snapshots;
- no timer/scheduler, queue, provider fetch, database write, notification send, paper mutation, broker call or order execution is activated.

Green before merge on the reconciled final head:
- CI pull-request run `47534230027`;
- Cloudflare Preview run `47534230268`;
- Isolated Product Browser Rehearsal run `47534229969`.

Green again on merged `main`:
- CI push run `47534688543`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47534688524`;
- Isolated Product Browser Rehearsal push run `47534688502`.

### PR #385 — setup expiry non-price persistence family

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `a72dfc4ce70da120db141e0f7a9d3445573b5125`.

Final verified PR head: `ca2e3aac7d68a643d4d245662366d1cf925ba478`.

Delivered:
- `paper_setup_expiry` is now an explicit reviewed family in the non-price evaluation persistence contract;
- only reviewed setup reminder/expired alert, definition, episode, evidence and delivery-intent namespaces are accepted;
- setup-specific audit event/reason combinations are allowlisted and audit references are revalidated;
- reminder insertion and reminder→expired transitions use the exact shared full-state CAS and receipt-idempotent command semantics;
- price-alert and paper-position episodes remain cross-family-protected unrelated state;
- each new setup delivery intent must bind its exact planned episode/evidence and one matching planned-delivery audit;
- no generic accept-anything persistence path is introduced;
- no hosted database adapter, scheduler or notification provider is activated.

Green before merge:
- CI pull-request run `47534966017`;
- Cloudflare Preview run `47534965982`;
- Isolated Product Browser Rehearsal run `47534966060`.

Green again on merged `main`:
- CI push run `47535436432`;
- Cloudflare Development push run `47535436437`;
- Isolated Product Browser Rehearsal push run `47535436435`.

The hosted NIVEDGE Development database connector remains independently blocked by PostgreSQL `28P01`; #383/#385 are source-level persistence semantics, not hosted persistence evidence.

### PR #388 — broker connection attention alert contract

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `3874997cf2e138f688906cc773e8ac48a71d9485`.

Final verified PR head: `cf9e1a245f0c0ed8ab0745dbeab169c49756f044`.

Delivered:
- the remaining broker-connection attention evaluator consumes only a timestamped, source-referenced current `BrokerConnectionSummary` snapshot; public provider-readiness configuration is explicitly not accepted as customer connection evidence;
- connection status, capabilities, reauthorization flag, successful-sync chronology and bounded source provenance are revalidated;
- one prioritized attention condition is selected from fresh evidence: reauthorization, degraded, missing/stale sync, or unexpected disconnected/revoked state;
- intentional/user-driven disconnected or revoked state remains non-alerting unless separate bounded unexpected-disruption evidence matches the status and chronology;
- stale/future connection snapshots cannot trigger delivery and preserve active episodes through temporary monitoring gaps;
- the evaluator reuses the shared domain-alert episode/evidence/audit/notification-intent/transport model and preserves unrelated price/paper/setup episodes;
- sustained issues deduplicate; recovery or issue changes re-arm the prior episode;
- no database read/write, provider poll, broker mutation, scheduler, queue, notification send or order execution is activated.

QA found two issues before merge and did not waive either:
- the first CI failure was a missing-sync test-fixture bug where JavaScript default-parameter behavior accidentally restored a successful-sync timestamp; the fixture was corrected and the evaluator remained unchanged;
- architecture audit then caught that raw `disconnected`/`revoked` status alone could represent intentional user action, so explicit matching unexpected-disruption evidence became mandatory for those alerts.

Green before merge on the final hardened head:
- CI pull-request run `47541774792`;
- Cloudflare Preview run `47541774874`;
- Isolated Product Browser Rehearsal run `47541774759`.

Green again on merged `main`:
- CI push run `47542233880`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47542233850`;
- Isolated Product Browser Rehearsal push run `47542233868`.

### PR #389 — broker attention non-price persistence validator

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `9f85be64c2a38c33a4e1d8c32aa11f8362900e8c`.

Final verified PR head: `dcfe849bb43d0df2c484e91e2e3acde9f9f79b1b`.

Delivered:
- adds only the explicit `broker_connection_attention` family to the reviewed non-price persistence contract;
- reuses the exact shared full-state CAS and receipt-idempotent command semantics;
- validates broker-specific alert/definition/episode/evidence/delivery namespaces and audit-reason allowlists;
- protects price, paper-position and setup-expiry episodes as unrelated state;
- proves intentional disconnect produces no persisted delivery intent while unexpected-disruption evidence can produce one;
- proves matching unexpected-disruption evidence can produce one reviewed broker-attention delivery intent;
- preserves one-to-one planned-delivery audit/intent binding and rejects cross-family audit reasons;
- remains source-only with no database adapter, provider poll, notification transport, broker mutation or execution activation.

Green before merge:
- CI pull-request run `47542605316`;
- Cloudflare Preview run `47542605317`;
- Isolated Product Browser Rehearsal run `47542605523`.

Green again on merged `main`:
- CI push run `47543055498`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47543055433`;
- Isolated Product Browser Rehearsal push run `47543055417`.

This completes the currently source-verifiable broker-connection attention evaluator + persistence family. Current opportunity-state alerts remain blocked until a trustworthy current-state source exists.

### PR #391 — protected Account timezone preference consumption

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `2566dc5bbeb677df1abdac92b05996b70a28c759`.

Final verified PR head: `48da052d9b92cf69b104b37ff3544b5a09a83d12`.

Delivered:
- activates the first bounded downstream use of the saved customer timezone preference;
- formats the real Supabase account-creation timestamp on the already-authenticated Account page using a deterministic presentation helper;
- preserves the original ISO timestamp in semantic `<time dateTime>` evidence;
- saved `UTC` is exercised in the real signed-in browser lifecycle and reset restores `Asia/Kolkata`;
- market/source timestamps, freshness calculations, trading-session policy, persistence and authorization remain unchanged;
- public Markets/Trader/Options routes and the root layout remain independent of customer Auth merely to display this preference.

QA caught one test-harness wiring error before merge: the regression required the new presentation module but its temporary TypeScript compile list had not emitted that file. The compile list was corrected; no production behavior was weakened.

Green before merge on the corrected head:
- CI pull-request run `47543782033`;
- Cloudflare Preview run `47543782044`;
- Isolated Product Browser Rehearsal run `47543782035`.

Green again on merged `main`:
- CI push run `47544217459`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47544217435`;
- Isolated Product Browser Rehearsal push run `47544217403`.

### PR #393 — protected saved-theme consumption

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `cd8ceb840ecefa0895962708d74474f029526e0a`.

Final verified PR head: `944f7c3f2c8bbbfbef18b6ceee3a06703fd7ffea`.

Delivered:
- consumes the saved `system | light | dark` preference on already-authenticated Account, Preferences and Security surfaces;
- explicit dark uses the reviewed protected-account dark palette;
- explicit light remains light on the protected surfaces rather than being silently replaced by OS dark preference;
- `system` follows the OS color-scheme preference for those protected surfaces;
- passes the same saved theme into the client Security manager;
- keeps the public root layout, header/footer and public trading routes independent of Auth/user-metadata reads;
- remains presentation-only and cannot affect authorization, broker capability, market freshness, paper planning or execution.

Manual QA after the first green source pass found real nested dark-theme leaks rather than accepting a top-level `data-theme` attribute as sufficient evidence:
- the mobile Account status-grid divider still used the light-only `#e3d5d8` border;
- nested Security controls still carried light-only danger/warning/error/notice surfaces and mobile dividers.

The final head replaced those leaks with scoped theme variables and added source regression plus a real customer-auth Chromium assertion that the nested Security summary renders the reviewed dark surface. No public root/Auth dependency was introduced.

Green before merge on the final head:
- CI pull-request run `47546782759`, including full verify/build and the customer Auth / OTP / Chromium lifecycle;
- Cloudflare Preview run `47546782748`.

The standalone Isolated Product Browser Rehearsal is intentionally path-scoped away from `/account/**`; for this slice the reusable customer-auth Chromium lifecycle inside CI is the authoritative browser acceptance gate.

Green again on merged `main`:
- CI push run `47547146401`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47547146339`.

### PR #396 — navigation-only Trader desktop shortcuts

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `a76bdc570d8e8844fe19fce58ad53aa3852b41f8`.

Final verified PR head: `0d136624bb48218b63024665e448a0aaacfab45c`.

Delivered:
- one runtime-frozen, navigation-only Trader shortcut allowlist;
- `Alt+Shift+F` focuses Trader search;
- `Alt+Shift+I`, `D`, `P`, `O` and `J` reuse the existing Trade Ideas, Setup details, Paper Trade, Paper positions and Journal section refs;
- the existing global `/` command-palette shortcut remains unchanged and unshadowed;
- editable inputs/textareas/selects/contenteditable controls, repeated keys, IME composition, Ctrl/Meta chords and already-prevented events suppress Trader shortcut handling;
- reviewed controls expose `aria-keyshortcuts`;
- a compact shortcut guide is desktop-only and hidden below the existing 860px mobile breakpoint;
- reduced-motion-aware focus/scroll behavior is reused rather than duplicated;
- there is no shortcut action for saving paper drafts, creating/closing positions, broker authorization or any order/provider operation.

QA caught and corrected one regression-test harness assumption before merge. The first head's CI run `47548539312` failed because the source regression searched for literal `keyboard.press("Alt+Shift+I")` calls while the real browser rehearsal intentionally executes the I/D/P/O/J bindings from a loop. The product code was not weakened; the source regression was corrected to verify the exact shortcut→section table plus `page.keyboard.press(shortcut)`.

Green before merge on the final head:
- CI pull-request run `47548654230`, including the dedicated Trader shortcut regression and customer Auth lifecycle;
- Cloudflare Preview run `47548654262`;
- Isolated Product Browser Rehearsal run `47548654272`, including real Chromium focus, editable-field suppression and continuation into the existing paper-planning journey.

Green again on merged `main`:
- CI push run `47549071463`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47549071507`;
- Isolated Product Browser Rehearsal push run `47549071523`.


### PR #398 — bounded large Option Chain payloads and rendering

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `3f4719e879f7ed97977b73b2cbfafbb93430b94a`.

Final verified PR head: `cb1cf0381f60eb53e80604254790c8e26e05a981`.

Delivered:
- canonical Option Chain snapshots reject more than 1,024 strikes before projection;
- the browser initially renders at most 81 validated strikes around the explicitly selected strike, otherwise ATM;
- edge windows clamp without losing the requested context;
- users can explicitly expand to all validated strikes and refocus again;
- expansion resets when underlying/expiry context changes;
- PCR, Max Pain, ATM IV and completeness evidence continue to use the complete validated snapshot rather than the presentation window;
- dedicated regression covers strike ceiling, contextual windowing, edge clamping and full expansion.

Green before merge:
- CI pull-request run `47554972892`;
- Cloudflare Preview run `47554972881`;
- Isolated Product Browser Rehearsal run `47554972875`.

Green again on merged `main`:
- CI push run `47555464998`;
- Cloudflare Development push run `47555465005`;
- Isolated Product Browser Rehearsal push run `47555465014`.

### PR #399 — Option Chain market-data entitlement boundary

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `2edb328746bb1cc7522e87daf7ea2d5c131cd960`.

Final verified PR head: `2eb1262d58f1c7a99428258a2d1aebbf3b5686cc`.

Delivered:
- reviewed Option Chain provider registrations now declare `platform_redistribution` or `account_private_only` rights;
- runtime selections declare `public_product` or `verified_account_private`;
- public-product binding fails before provider I/O unless the registration has platform redistribution rights;
- user/account-private broker data can remain valid for the owning account without becoming a public NIVEDGE feed;
- registered reads retain market-data rights and compliance-review provenance;
- explicit provider selection, environment gating and no-fallback semantics are preserved;
- `docs/00-project/MARKET_INTEGRATION_READINESS.md` was added as the durable market/broker launch-gate map.

Green before merge:
- CI pull-request run `47555584147`;
- Cloudflare Preview run `47555584110`;
- Isolated Product Browser Rehearsal run `47555584161`.

Green again on merged `main`:
- CI push run `47556108312`;
- Cloudflare Development push run `47556108326`;
- Isolated Product Browser Rehearsal push run `47556108345`.

### PR #401 — public Option Chain entitlement runtime

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `9cdad3deab4ef269689531c201ac4ec098234bd9`.

Final verified PR head: `7f7b0fe8dd7b5b71bc979fbe3a07e12e12825a01`.

Delivered:
- public `/options` now routes through a dedicated public market-data runtime instead of directly calling the legacy disconnected read model;
- the runtime hard-codes `public_product`, so account-private broker rights cannot be selected by the route;
- current default runtime remains deliberately unconfigured under issue #7 and therefore returns a disconnected workspace with no fabricated Indian market data;
- configured reads must pass the reviewed provider registry/entitlement boundary before I/O;
- unavailable, stale and future provider observations fail closed to a disconnected model;
- fresh platform-entitled observations reuse the existing validated Option Chain projection;
- provider errors do not silently switch provider provenance or fallback;
- the public route imports neither the Zerodha edge adapter nor the user-scoped Zerodha Options adapter.

The first PR head exposed a TypeScript narrowing failure in Cloudflare Preview. The product gate was not bypassed: the runtime status handling was rewritten as an exhaustive `unavailable/stale/future/fresh` switch so only the fresh branch reaches the fresh-snapshot projector.

Green before merge on the corrected head:
- CI pull-request run `47556662463`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Preview run `47556662203`;
- Isolated Product Browser Rehearsal run `47556662160`.

Green again on merged `main`:
- CI push run `47557140768`;
- Cloudflare Development push run `47557140836`;
- Isolated Product Browser Rehearsal push run `47557140838`.

### PR #402 — bounded Paper Trades market-quote concurrency

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `cf1ea8e1381f251deb8090069897ece102baa130`.

Final verified PR head: `b717a7bdf7319b0f8871be3f1ce48fe59788e0d7`.

Delivered:
- the Paper Trades portfolio no longer awaits every open-position market quote serially;
- the complete stored aggregate snapshot validates/classifies before any provider I/O;
- independent open-position quote reads use a hard maximum of four concurrent workers;
- exactly one existing freshness-validated quote read is performed per open position;
- draft/awaiting/cancelled/expired/closed records perform no quote read;
- provider exceptions still propagate without hidden retry or fallback;
- concurrent read results are reduced deterministically, preserving newest-first output, freshness counts, option identity, gross/net accounting and stop/target projections;
- the regression creates nine open positions and proves nine total reads, maximum four simultaneous reads and zero reads when a later aggregate in the supplied snapshot is invalid.

Green before merge:
- CI pull-request run `47557094660`;
- Cloudflare Preview run `47557094648`;
- Isolated Product Browser Rehearsal run `47557094643`.

Green again on merged `main`:
- CI push run `47557546992`, including customer Auth / OTP / Chromium acceptance;
- Cloudflare Development push run `47557547006`;
- Isolated Product Browser Rehearsal push run `47557546979`, including database recovery/failure-recovery and the real Auth/public product journey.


### PR #404 — production Option Chain launch-readiness gate

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-06 IST.

Merged main: `dec72da94c2ebe8a6ff736b6734fe60b7e2439bf`.

Final verified PR head: `894d6c8a4cc20a87159aed456377356c014f6c39`.

Delivered:
- production public Option Chain reads now require reviewed launch-readiness evidence before provider I/O;
- the evidence binds the exact registry, registration, provider, capability review, platform-redistribution rights and compliance review;
- production activation additionally requires opaque evidence references for production environment designation, transport-adapter review, server-side credential binding, rate-limit/reconnect/cache/outage policy, canonical instrument acceptance, freshness/completeness acceptance, browser acceptance, operations ownership and rollback;
- non-production development/preview behavior remains governed by the existing registration/rights/freshness gates without fabricating production approval;
- the default public Options runtime remains deliberately unconfigured under issue #7;
- no vendor adapter, credential, REST/WebSocket transport, cache, scheduler or live Indian public market feed was activated.

QA exposed one regression-fixture bug before merge: an explicit missing-readiness case accidentally reinserted the fixture default. The helper was corrected without weakening the production gate.

Green before merge on the corrected head:
- CI pull-request run `47558794737`, including customer Auth/OTP/Chromium and the dedicated launch-readiness regression;
- Cloudflare Preview run `47558794747`;
- Isolated Product Browser Rehearsal run `47558794854`.

Green again on merged `main`:
- CI push run `47559230016`, including customer Auth/OTP/Chromium acceptance;
- Cloudflare Development push run `47559230008`;
- Isolated Product Browser Rehearsal push run `47559230002`, including disposable backup/restore, intentional failed-migration recovery and the real Auth/public product journey.

The external mailbox was also checked on 2026-12-06:
- TrueData has acknowledged receipt of the market-data inquiry but has not provided licensing, redistribution, pricing or technical-access approval;
- DhanHQ has acknowledged the API/partner inquiry and states it is under review, but has not provided partner approval, credentials or commercial terms;
- no inbound response from NSE Data & Analytics, Global Financial Datafeeds or Zerodha was present at that check;
- these acknowledgements are **not** production approvals, and support-ticket access links/keys are not stored in repository documentation.

## 3. Roadmap status by stage

| Stage | Area | Status | Evidence / remaining boundary |
|---|---|---|---|
| 1 | Product shell, language, navigation | COMPLETE (internal) | Product shell/navigation and responsive foundation are established and continuously regression-tested. |
| 2 | Core trader workspace | COMPLETE (internal) | Trader workflow, market context, paper planning, research continuity and structured unavailable states are implemented. |
| 3 | Indian Options workspace | COMPLETE (internal) | Options workspace, chain semantics, metrics, contract identity, paper handoff, accessibility hardening, bounded large-chain presentation (#398), executable market-data entitlement (#399), fail-closed public activation runtime (#401), and a production launch-readiness gate that fails before provider I/O unless exact reviewed operational evidence is present (#404) are implemented. The public Indian feed remains unavailable until issue #7 yields written platform redistribution rights, an approved provider adapter/credentials and real-provider/production acceptance. |
| 4 | Paper trading engine | COMPLETE (internal) | Durable development paper lifecycle, fills, positions, portfolio accounting, journal, audit/review analytics and recovery tests are present. |
| 5 | Broker connections | PARTIAL | Zerodha read-only/control-plane and connection lifecycle exist; production broker approval/credentials and provider rollout are external-gated under #7. |
| 6 | Live execution review flow | PARTIAL | Provider-neutral safety, intent, confirmation, submission/reconciliation and fail-closed domain contracts are extensive; production live transport/order submission is intentionally not activated. |
| 7 | Strategy and basket workspace | PARTIAL | Paper-only multi-leg Options Strategy Lab exists; broader basket execution/provider mapping remains. |
| 8 | Alerts and watchlists | PARTIAL / ACTIVE | Browser/account-backed watchlists/price alerts, foreground delivery (#361), account intent gating (#367), background evaluation (#371), price persistence (#372), transport lifecycle/persistence (#374/#376), generic transport intent (#378), paper stop/target (#379), family-scoped non-price persistence (#383), setup expiry reminder/expired evaluation/persistence (#384/#385), and broker-connection attention evaluation/persistence (#388/#389) are verified. Current opportunity-state alerts remain pending a validated current-state source. Hosted schema/adapter activation, active scheduler/ingestion and real notification-provider delivery remain separate blocked/reviewed boundaries. |
| 9 | Crypto workspace | PARTIAL / ADVANCED | Spot/perpetual market surfaces and public market context exist. PR #422 makes public spot streaming Data Saver-aware with an explicit one-time current-symbol override while retaining the REST snapshot; exchange-connection/live-trading production scope remains gated. |
| 10 | Forex workspace | PARTIAL | Pair-centric FX reference and paper-risk workspace exist; licensed event/provider and broker production scope remains. |
| 11 | Equity swing workspace | PARTIAL | NSE/BSE Equity Swing workspace exists; licensed corporate/event context and longer-horizon production monitoring remain. |
| 12 | Accounts, preferences, onboarding | PARTIAL / ADVANCED | Account security, preferences/onboarding, passwordless Auth UX (#411), server-side Turnstile activation boundary (#413), safe Auth recovery/session navigation (#414), and machine-enforced production Auth readiness (#417) are verified. Production customer Auth remains disabled until a distinct production Supabase/Auth environment and all #16 acceptance evidence pass. |
| 13 | Backend hardening and data platform | PARTIAL / ADVANCED | Dedicated development isolation, RLS, recovery, maintenance, correlation, runtime diagnostics and security controls are substantial. PR #406 removed repeated alert invariants and enforces central reuse; PR #408 adds reviewed broker Edge source-parity change control. Production environment, hosted database inspection/RLS/advisors, observability/incident ownership, hosted recovery and some rate-limit activation remain. |
| 14 | Performance and mobile quality | PARTIAL / ADVANCED | Runtime/public-asset budgets, low-bandwidth chart behavior, mobile Trader improvements and navigation-only desktop Trader shortcuts (#396) exist. Large Option Chain rendering is bounded (#398), Paper Trades quote projection caps independent reads at four concurrent requests (#402), local mobile LCP/CLS regression budgets are enforced (#419), reviewed-symbol Find navigation is bounded and transport-free (#420), live crypto streaming respects Data Saver (#422), public marketplace reads are request-cached (#425), the global Find dialog/search catalog is lazy-loaded under a 190 KB cold-script ceiling (#427), and Auth-disabled public routes make zero session-status probes (#429). Further work must continue only from measured evidence. |
| 15 | Release readiness | BLOCKED / PROTECTED PRE-LAUNCH | PR #409 keeps publication/indexing fail-closed. PR #415 records the acquired/configured `nivedge.net` domain and protects it on Vercel while making Vercel only the production-hosting candidate. Anonymous public access, production hosting acceptance, legal publication, production Auth/persistence and custom-domain publication approval remain false. Release still requires #6 legal, #7 provider/data/broker, #8 repository protection, #16 production persistence plus final production-domain operational acceptance. |

## 4. Recently completed work that must not be redone

The current `main` includes the recent sequence:
- #299 live market charts and broker connectivity hub;
- #300-#302 Zerodha read-only control plane, connection lifecycle and fresh TOTP re-authentication;
- #303-#310 multi-asset markets, depth/stream gateway and stream hardening;
- #311-#343 broker workflow continuity, derivative paper planning/lifecycle/journal/review analytics and Zerodha Options paper/reference integration;
- #344-#352 FX reference, market overview, Strategy Lab, crypto perpetual context, browser watchlists, Forex pair workspace and Equity Swing workspace;
- #353 account-scoped planning preferences/onboarding;
- #355-#358 performance, low-bandwidth, asset-budget and mobile Trader improvements;
- #359 durable watchlist/price-alert storage rehearsal;
- #360 account-synced watchlists and price alerts;
- #361 deduplicated permission-aware foreground browser alert delivery;
- #363 explicit account-preference planning defaults reconciled onto current Trader/Watchlist behavior;
- #367 account notification intent safely gates foreground price-alert delivery;
- #371 bounded background-ready alert evaluation with trigger episodes, freshness/rate controls and metadata-only audit planning;
- #372 atomic receipt-idempotent persistence-command semantics for evaluation state, delivery intents and audit envelopes.
- #374 channel-permit-bound transport lifecycle with exact retry-policy snapshots, provider-acknowledgement separation, capped explicit retry, retry exhaustion and ambiguous-outcome manual review.
- #376 atomic receipt-idempotent transport lifecycle persistence commands with first-attempt state absence, exact retry/observation CAS, scoped attempt/outcome/audit uniqueness and no database/provider activation;
- #378 generic bounded alert transport intent envelope so non-price families reuse the verified transport/retry stack without weakening price-domain validation;
- #379 authoritative paper-position stop/target alert episodes with retained trigger evidence, notification-intent deferral/resume, sustained deduplication, re-arm and generic transport reuse without automatic paper closing;
- #383 family-scoped non-price evaluation persistence with shared full-state CAS, paper namespace/evidence/audit validation and cross-family isolation;
- #384 validated setup expiry reminder + separate expired-state alerts using the shared domain-alert transition primitive and generic transport lifecycle;
- #385 explicit `paper_setup_expiry` non-price persistence with reminder→expired atomic semantics and price/paper cross-family protection;
- #388 validated broker-connection attention episodes with fresh current-state evidence, reauthorization/degraded/sync-health alerts, explicit unexpected-disruption evidence for disconnected/revoked alerts, shared transport reuse and no broker mutation;
- #389 explicit `broker_connection_attention` non-price persistence with shared full-state CAS, broker namespace/audit/intent validation, intentional-disconnect suppression evidence and cross-family protection;
- #391 bounded saved-timezone consumption for the protected Account creation timestamp, with deterministic formatting, semantic raw ISO evidence and public-route/Auth isolation;
- #393 scoped saved-theme consumption across protected Account/Preferences/Security, including nested dark-palette hardening and customer-auth Chromium verification while keeping the public root layout Auth-independent;
- #396 navigation-only Trader desktop shortcuts with editable-target suppression, global-command separation, accessibility metadata and real Product Browser focus verification.
- #398 bounded Option Chain provider payloads to 1,024 strikes and initial browser rendering to an 81-row selected-strike/ATM window without changing full-chain metrics;
- #399 explicit Option Chain market-data rights/usage surfaces preventing account-private broker data from becoming a public NIVEDGE feed;
- #401 fail-closed public `/options` activation runtime hard-bound to `public_product` entitlement and explicit unconfigured/stale/future/unavailable states;
- #402 bounded Paper Trades open-position quote projection with full-snapshot pre-I/O validation and a four-read concurrency ceiling.
- #404 production public Option Chain launch-readiness gate binding exact provider/rights/compliance evidence plus transport, credential, rate/reconnect/cache/outage, acceptance, operations and rollback references before production provider I/O.
- #411 upgraded passwordless registration/sign-in UX while preserving the existing Auth security boundary.
- #413 hardened the production Auth activation seam with server-side Turnstile Siteverify, hostname/action binding, secret gating and enumeration-resistant sign-in while keeping production Auth disabled.
- #414 completed safe same-site Auth continuation, fresh-challenge resend/recovery, private session status and session-aware navigation with encoded redirect hardening.
- #415 protects the acquired `nivedge.net` Vercel candidate, disables automatic Vercel preview/domain promotion, records ADR-008 and reconciles the release topology without declaring production acceptance.

Use these merged features as foundations. Do not create duplicate pages, duplicate services or parallel persistence models unless an explicit migration/replacement plan exists.

## 5. Database / Supabase state

Approved development project:
- NIVEDGE Development: `pnnnujpxugsuiqmcatcz`, region `ap-south-1`.

Forbidden for NIVEDGE:
- PlaceAI-associated project: `cnpsvfpcxbrygynihlxs`.

The December 3 durable market-monitoring migration exists in source:
- `supabase/migrations/20261203194456_durable_market_monitoring.sql`.

Current hosted-inspection blocker:
- project metadata reports NIVEDGE Development as `ACTIVE_HEALTHY`;
- direct SQL/migration tooling still fails PostgreSQL `28P01` for the database inspection path;
- project security/performance/health checks report unavailable because Supabase simultaneously reports the internal project as hibernated;
- a single non-destructive restore/wake attempt was rejected because the control plane says the project is already `ACTIVE_HEALTHY`;
- the unified log stream returned no current rows explaining the database-tool authentication failure;
- therefore no hosted migration, RLS/grant/advisor or broker Edge source-parity promotion is claimed.

Next database action: resolve the Supabase control-plane/database-tool access inconsistency, then inspect hosted migration receipts, tables, RLS/grants/advisors and broker runtime prerequisites before any promotion statement.

## 6. Explicit production blockers

### #6 — Legal / SEBI operating model
Requires qualified Indian securities legal/compliance sign-off for the operating model, research/expert taxonomy, execution agency boundary, performance claims and mapped obligations.

### #7 — Broker, market-data and production deployment approval
Requires an approved broker/API path, production credentials/terms, licensed/authorized market-data rights and explicit production hosting acceptance. The internal public-feed entitlement/runtime/readiness seam is implemented (#399/#401/#404), and Vercel is now only the protected production-hosting candidate under #415.

Latest 2026-12-06 external evidence:
- **TrueData** replied and requires completion of its Market Data API inquiry form. Its standard API terms are not sufficient for NIVEDGE's multi-user public-feed/paper-simulation use case; explicit enterprise/platform redistribution rights plus any exchange/regulatory approvals they require remain necessary.
- **DhanHQ** moved NIVEDGE to the formal **Fintech Partnership** lane: submit the partnership application and book a discussion covering production API access, KYC flow, revenue sharing, sandbox and partnership structure. This is onboarding, not approval.
- **Zerodha Kite Connect** acknowledged the inquiry as ticket **599756** and promised a substantive response; no approval/terms have been supplied yet.
- No new substantive Global Datafeeds response was present in the connected Hostinger mailbox at the latest check.

No reply above grants redistribution rights, credentials, production broker approval or live-execution authority.

### #8 — GitHub-enforced main protection
`main` is not protected by a repository ruleset. Required checks/review, force-push/deletion protection and least-privilege bypass must be configured with repository administration permission.

### #16 — Production NIVEDGE Auth/persistence acceptance
Dedicated development isolation and the application-side production Auth boundary are advanced. PR #417 now makes production Auth acceptance machine-enforced: a distinct production Supabase project, hosted migrations/RLS/grants/advisors, backup/restore, production Turnstile and OTP/email, secret custody, protected-domain browser acceptance and rollback must all pass before approval. Production customer Auth remains disabled. NIVEDGE Development database inspection still fails PostgreSQL `28P01` while the control plane reports `ACTIVE_HEALTHY` and advisor checks report hibernation.

## 7. Ordered continuation queue

1. **Resolve NIVEDGE Development database inspection access** — rechecked after #431: metadata is still `ACTIVE_HEALTHY`, security/performance/health checks simultaneously report hibernation, and migration listing, table inspection and read-only SQL still fail `28P01`. Do not apply/redeploy hosted database or broker Edge changes until migrations, RLS, grants, advisors and runtime prerequisites can be inspected.
2. **Create/accept the isolated production Auth/persistence environment under #16** only when its ownership, cost/credentials, backup/recovery, RLS and secret custody are explicitly approved. #413/#414 are application readiness, not production database evidence.
3. **Configure enforceable GitHub `main` protection/ruleset under #8** — repository rulesets remain empty and the connected GitHub App cannot administer branch protection. Do not remove Vercel pre-launch protection before this release-control gate closes.
4. **Keep `nivedge.net` protected and publication fail-closed** — the protected candidate is exact main `b6acb7e1bda71002205c606fa0abf8d76c4474ee` / Vercel `dpl_GkLcWZZBkAT3Ljz8ht8zxvZypCii`. SSO protection remains on all targets, `www` redirects to the apex, automatic custom-domain assignment remains disabled and production customer Auth remains false. Run the #431 stale-promotion preflight before every future protected-domain promotion. Do not make the domain anonymously public or indexable until #6/#7/#8/#16 and production acceptance pass.
5. **Complete TrueData qualification only through the enterprise/platform rights lane** — submit the API requirement form with explicit multi-user public display/redistribution and paper/simulation usage; do not buy/activate a standard single-subscriber API plan for NIVEDGE.
6. **Advance Dhan through the Fintech Partnership application + discussion** and obtain written production API/KYC/sandbox/commercial/compliance terms before provisioning credentials.
7. **Review Zerodha ticket 599756 when the substantive response arrives**; treat the acknowledgement as no authorization.
8. **After an approved public Indian market-data provider exists**, implement its real server-side adapter behind #399/#401/#404 and verify freshness, completeness, canonical instrument identity, rate-limit/reconnect/cache/outage behavior and browser acceptance before production activation.
9. **After an approved production broker path exists**, provision production credentials only inside the selected production secret boundary and run account-private authorization/profile/portfolio/quote/stream/Option Chain/reconciliation acceptance before evaluating live-order transport under #6/#7.
10. **Publish final legal surfaces only from qualified approved wording** — site-wide Terms, Privacy Notice, Securities/Trading Risk Disclosure and Grievance surfaces remain a launch requirement; do not fabricate them from architecture notes.
11. **Inspect Render only after the correct workspace is explicitly selected** — the connector exposes more than one workspace and prohibits choosing one by inference.
12. **Continue Stage 13/14 only from measured evidence** — do not duplicate existing Auth, alert, options, paper-trading, recovery, deployment or provider abstractions.

## 8. Rules for all future NIVEDGE work

- Read this tracker and `docs/00-project/CURRENT_WORKING_CHECKPOINT.md` before coding.
- Verify current `main`, open PRs and latest workflow results; do not rely on chat memory.
- Reuse existing modules and routes before creating new architecture.
- Keep NIVEDGE isolated from PlaceAI data/projects.
- Never fabricate market data, licensing, legal approval, production readiness or live-order capability.
- Merge only with the required code, browser and deployment checks green.
- After every meaningful merged slice, update this file with exact PR/SHA/evidence and the next continuation point.
