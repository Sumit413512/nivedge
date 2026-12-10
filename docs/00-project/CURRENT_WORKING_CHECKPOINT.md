# NIVEDGE Current Working Checkpoint

Date: 2026-12-10 (IST)
Gate: 4 — Development Foundation / In Progress
Project separation: NIVEDGE Production/Auth only for this continuation; NIVEDGE Development remains inactive.

## December 10 — protected live Dashboard fallback and route crawl

Merged application main: `a43c85d82a0c05722fa8d1ca9e9b1e96f5b951f1` (PR #469).

Why this slice existed:
- protected production `/dashboard` returned 404 while the product treated Dashboard as the canonical post-auth workspace;
- the route existed, but its delegated account page intentionally returned `notFound()` when production Auth config was absent.

Fix:
- Auth-disabled `/dashboard` now redirects to the existing fail-closed `/sign-in` availability screen;
- configured Auth still delegates to the existing protected Dashboard page;
- no authorization path was weakened;
- the account-readiness/Dashboard regression is now mandatory in `npm run verify`.

Reviewed gates:
- PR CI `48550512981`: PASS;
- PR Cloudflare Preview `48550512986`: PASS;
- PR Isolated Product Browser Rehearsal `48550513044`: PASS;
- post-merge CI `48551247155`: PASS;
- post-merge Cloudflare Development `48551247118`: PASS;
- post-merge Isolated Product Browser Rehearsal `48551247276`: PASS.

Live release:
- production deployment `dpl_9rW5G15ZYHhwEz2BRSpLXDDkPZXh`: READY on exact SHA `a43c85d82a0c05722fa8d1ca9e9b1e96f5b951f1`;
- `nivedge.net` points to this deployment;
- no recent Vercel runtime errors;
- SSO protection remains enabled for all deployments.

Direct protected live verification:
- `/dashboard`: HTTP 200 after same-origin redirect to `/sign-in`, no 404;
- activation copy present;
- customer Auth false;
- customer registration false;
- noindex preserved;
- all homepage-linked internal product/support routes and both brand assets returned HTTP 200;
- BANKNIFTY live workflow continuity was verified across Markets, Research, Trader and Paper Trades;
- the exact `expiry=2026-12-31&strike=60000&option=call` context persisted through the expected Options/Trader/Paper Trades handoffs;
- current-step accessibility semantics and paper-only labels remained present.

Safety state remains unchanged: Production Supabase runtime unbound, 0 Auth users, 17 migrations, public signup off, protected acceptance off, and paper/simulated-only execution.

## December 10 — PR #463 continuous page-flow live release

PR #463 was reconciled against current main without rewriting its already-reviewed head.

Reconciliation:
- reviewed head `2fa80f487dedc58384b1b4272cfc135e884b6188`;
- old base `374271f2e99c8686f6913cd55e65fd73b5400fda`;
- pre-merge main `98952f65a698c057567ab13613c3733871f7bcf9`;
- all seven existing changed files were blob-identical between the old base and pre-merge main;
- the two new workflow navigator files were absent on both;
- no refresh/rebase was necessary.

Pre-merge exact-head evidence:
- CI `48398049649`: PASS;
- Isolated Product Browser Rehearsal `48398049966`: PASS;
- Cloudflare Preview `48398049575`: PASS;
- Vercel preview `dpl_29kVA6KEef7Djf7pPKtsLmGTn9tG`: READY.

Merged release:
- merged main `93e421feadfe99b3ab2de816040fbf7706715311`;
- CI `48547847827`: PASS;
- Cloudflare Development `48547847564`: PASS;
- Isolated Product Browser Rehearsal `48547847588`: PASS;
- production deployment `dpl_7V64yJ5PCp7DXJVzfyYo6NFFEkXC`: READY on exact merged SHA;
- `nivedge.net` now points to this deployment;
- no recent Vercel runtime errors.

Live workflow now follows `Markets -> Options -> Research -> Trader -> Paper Trades`, including direct-entry navigation on Research/Trader/Paper Trades and context-preserving instrument handoffs.

Safety state is unchanged:
- Vercel SSO protection: enabled for all deployments;
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- Production Supabase URL/publishable key and privileged key remain unbound;
- protected acceptance off;
- public registration off;
- no real broker execution; simulated/paper trading only;
- no billing, AdSense, PlaceAI or Development-project activation.

## December 10 — exact reviewed main promoted to nivedge.net

Exact main `a0cf1cf490d9fcc3208bc4a6aa8659252b02521f` passed post-merge:
- CI `48539559146`;
- Cloudflare Development `48539559201`;
- Isolated Product Browser Rehearsal `48539559191`.

Vercel production deployment `dpl_BpZBmNbrwicvqPEtJkJXtqjVAt7y` is READY on that exact SHA and now owns the `nivedge.net` alias. The previous PR #462 deployment was removed from the apex alias; `www.nivedge.net` continues to redirect to the apex.

Post-cutover verification:
- no recent Vercel runtime errors;
- production customer Auth flag remains false;
- Production Supabase URL/publishable key remain unbound;
- no privileged Production Supabase key;
- Production Auth users remain 0;
- NIVEDGE Production remains ACTIVE_HEALTHY with 17 migration receipts;
- public registration remains closed.

This synchronizes the live host with the reviewed persistence evidence without moving the Auth lifecycle beyond `designated_unbound`.

## December 10 — Production persistence hosted acceptance

Repository source baseline: `086fea96825832e7a3c240a24b621c82c61a38ca` (merged PR #465).
Live application baseline remains PR #462 on Vercel deployment `dpl_CuyFe3LwaNxshnAYjSBe5ZBFaEAb`; the persistence PRs are schema/change-control only.

Completed hosted database slice:
- PR #464 established an exact schema-only Production migration permit and passed CI `48535709628`, Cloudflare Preview `48535709645` and Product Browser Rehearsal `48535709661`;
- 16 reviewed migrations were applied to NIVEDGE Production `ankuegrccqbzylznemes`, excluding all six development rehearsal history markers;
- one real Performance Advisor INFO finding identified an uncovered broker credential composite foreign key;
- PR #465 added only the covering index + manifest/change-control updates and passed corrected CI `48537462904`, Cloudflare Preview `48537462841` and Product Browser Rehearsal `48537462920`;
- the index was applied as Production migration receipt 17.

Final hosted inventory:
- 17 Production migration receipts;
- 27 managed NIVEDGE tables across `public` and `private`;
- RLS enabled on all 27;
- 29 policies;
- 0 Auth users;
- 0 direct browser-role table grants on the private schema;
- no remaining unindexed-foreign-key advisor finding;
- Security Advisor INFO only for five intentionally policy-less private broker tables that also have zero anon/authenticated grants;
- Performance Advisor INFO only for currently unused indexes on the empty schema;
- Health Advisor clean.

The reviewed evidence allows only these readiness fields to advance: schema migrations, RLS/grants, security advisor, performance advisor and health checks. Hosted backup/restore remains unverified. Public Auth, protected acceptance, Supabase runtime binding, public registration, provider access, notification delivery and privileged keys remain disabled.

Next Auth step is still external provider control-plane acceptance: two distinct Turnstile widgets, native Production Supabase CAPTCHA/email delivery, controlled ordinary + owner identities, then real protected role-separation and sign-out evidence.

## December 10 — live production aligned to current Auth-hardened main

Current main: `13c725c52b13cef98a80d375e58d72b365d8a566` (merged PR #460).

Production release evidence:
- GitHub CI run `48369645081`: PASS;
- Cloudflare Development run `48369644653`: PASS;
- Vercel production deployment `dpl_AqfHenJGHQBuVx2aYUBnY76dnRmk`: READY;
- deployment Git SHA matches current main exactly;
- `nivedge.net` alias now targets this deployment instead of old `dpl_CCFKo4LCaLSWzpHTHnfAWXQZYAbv`;
- `www.nivedge.net` remains a verified 308 redirect to the apex;
- Vercel SSO protection remains enabled for all deployments;
- recent post-release runtime-error scan found no errors.

Auth remains intentionally fail-closed after deployment:
- `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- Production Supabase public URL/publishable key are still not bound;
- protected acceptance is not enabled;
- NIVEDGE Production `auth.users` remains 0;
- public registration remains off;
- no OTP/CAPTCHA/email-delivery or ordinary-vs-owner acceptance evidence was promoted.

Repository hygiene:
- PR #454 closed unmerged as superseded by merged PR #458;
- draft smoke-only PR #444 remains open by design.

Next real step is not another simulation. It requires provider control-plane access for two distinct Turnstile widgets, native NIVEDGE Production Supabase Auth CAPTCHA/email configuration, and controlled ordinary/owner test identities. Only after the protected real run passes may readiness evidence advance toward public registration.

## December 9 — acceptance_bound provenance merged and verified

Current main: `6d1da4972d3de7dc6c413731ce9bb49b636cc1fe` (merged PR #459).

PR #458 established the production Auth lifecycle:
- `designated_unbound`: no Production Supabase runtime binding; both Auth modes off;
- `acceptance_bound`: public customer Auth remains off, protected acceptance is on, browser-safe Production Supabase URL/publishable key are bound, privileged key remains forbidden;
- `accepted_bound`: only after full provider/email/browser/ordinary-vs-owner/recovery evidence; protected acceptance is disabled before normal customer Auth is enabled.

PR #459 adds the machine-readable real-run provenance gate:
- exact PR head `660730fb7a9b4fc9655e35e7545970e086c9bea2`;
- PR CI #1437 / `48366722025`: PASS;
- Cloudflare Preview #1306 / `48366721920`: PASS;
- Product Rehearsal #633 / `48366721864`: PASS;
- merged main `6d1da4972d3de7dc6c413731ce9bb49b636cc1fe`;
- merged-main CI #1438 / `48367769380`: PASS;
- Cloudflare Development #347 / `48367769262`: PASS;
- Product Rehearsal #634 / `48367769188`: PASS.

`config/protected-auth-acceptance-evidence.json` currently remains `not_collected`. A real run can be recorded only when it actually occurs in `acceptance_bound` and includes exact Git SHA, protected Vercel deployment ID, UTC run window, public Auth=false, public registration=false, protected acceptance=true, browser-safe Production Supabase URL/key bound and privileged key absent. Readiness-v3 role-separation fields require matching passing evidence in `reviewed` status. Evidence references reject account emails and token/credential material.

Fresh hosted recheck:
- Production `ankuegrccqbzylznemes` is `ACTIVE_HEALTHY`;
- 0 total Auth users, 0 confirmed users, 0 owner users;
- security/performance/health checks complete with no current issues;
- Vercel production customer Auth remains false;
- protected acceptance is not configured;
- Production Supabase public runtime URL/key remain absent;
- server-only NIVEDGE admin allowlist remains configured.

Real protected acceptance is therefore still blocked on authenticated Supabase Auth control-plane access for native CAPTCHA/email/signup/admin-user configuration plus Cloudflare Turnstile management access. Keep public signup off, keep NIVEDGE Development inactive, and do not promote any hosted evidence field until the real run occurs.

## December 9 — protected Auth role-separation evidence gate

Checkpoint main: `926e5c5621bbdb090654f69f85a2dbd314d7a582` (merged PR #450).

PR #449 hardened protected production Auth acceptance before any real hosted OTP run:
- acceptance-cohort checks apply to existing sessions, not only OTP issuance;
- Account/Admin/session status and related private server paths fail closed for non-cohort sessions;
- protected acceptance is identity-only; registration, preferences, MFA-management and account-backed Watchlist mutations stay closed;
- Admin requires accepted-session authorization and then the independent NIVEDGE admin allowlist;
- `/api/account/acceptance-state` exposes only private/no-store authorization booleans and no PII/tokens.

PR #450 upgrades `config/production-auth-readiness.json` to schema `nivedge-production-auth-readiness/v3` and makes real hosted role separation mandatory before final approval:
- `protected_registration_closed_verified`;
- `ordinary_session_verified`;
- `ordinary_admin_denial_verified`;
- `owner_session_verified`;
- `owner_admin_allowlist_verified`;
- `signout_invalidation_verified`.

All six remain false until real evidence exists. The policy rejects inconsistent partial evidence, including ordinary admin denial without an authenticated ordinary session and owner admin allowlist success without an authenticated owner session.

Exact verification:
- PR head `ae985597bbbbd740db451f2ebc0ad26d0719e6e4`;
- CI #1425 / `48361381150`: PASS;
- Cloudflare Preview #1294 / `48361381276`: PASS;
- Product Rehearsal #624 / `48361381549`: PASS;
- merged main `926e5c5621bbdb090654f69f85a2dbd314d7a582`;
- merged-main CI #1428 / `48362341430`: PASS;
- Cloudflare Development #344 / `48362341221`: PASS;
- Product Rehearsal #626 / `48362341183`: PASS.

Hosted recheck:
- NIVEDGE Production remains `ACTIVE_HEALTHY`, `designated_unbound`;
- 0 total Auth users, 0 confirmed users and 0 owner users;
- security/performance/health checks complete with no current issues;
- Vercel production customer Auth remains false, admin allowlist remains server-side, and Production Supabase public runtime keys remain absent.

Current hosted blocker is unchanged: connected tooling cannot configure native Supabase Auth CAPTCHA/SMTP/signup settings, cannot administratively create the two controlled Auth identities, and has no Cloudflare Turnstile management surface. Keep public Auth/signup off; do not reactivate Development; do not deploy this source hardening as real acceptance evidence.

## December 7 — staged production Supabase designation before Auth acceptance

Checkpoint main: `4e0c89ec3b28939cea7cf6868acc6e36fb33993f` (merged PR #438).

PR #438 corrects issue #16 sequencing without enabling production Auth:
- readiness schema is now `nivedge-production-auth-readiness/v2`;
- production Supabase lifecycle is explicit: `not_designated` -> `designated_unbound` -> `accepted_bound`;
- a new isolated NIVEDGE Production project may be designated and tested before Auth approval;
- while it is unapproved, Vercel customer Auth/Supabase runtime binding must remain absent;
- NIVEDGE Development and every externally forbidden project remain invalid production refs;
- final acceptance still requires migrations, RLS/grants, security/performance/health checks, backup/recovery, production Turnstile, OTP delivery, secret custody, protected-domain browser acceptance and rollback evidence;
- deterministic tests cover valid designation, cross-project reuse rejection, premature binding rejection and full final acceptance.

Final PR verification on `8c1b92e90d43466b0d2f5a11b56c144f7ad70932`:
- CI/customer Auth `47769380780`;
- Cloudflare Preview `47769380797`;
- Isolated Product Browser Rehearsal `47769380823`.

Merged-main verification:
- CI/customer Auth `47770008540`;
- Cloudflare Development `47770008511`;
- Isolated Product Browser Rehearsal `47770008471`.

Live protected Vercel deployment:
- `dpl_CCFKo4LCaLSWzpHTHnfAWXQZYAbv`, READY from exact Git SHA `4e0c89ec3b28939cea7cf6868acc6e36fb33993f`;
- `nivedge.net` points to this deployment and `www` redirects to the apex;
- health/home/sign-in/register returned 200;
- `/admin` remains 404 while production customer Auth is disabled;
- no foreign-product marker was present on checked pages;
- SSO remains enabled for all targets and automatic custom-domain assignment remains disabled;
- production Vercel currently has no Supabase URL, Supabase publishable key, privileged Supabase key or production Turnstile keys.

### Next work

1. Select the Supabase organization for the new NIVEDGE Production project.
2. Obtain the Supabase project-cost quote and explicitly accept any non-zero cost before creation.
3. Create the project in `ap-south-1` and record its new project ref as `designated_unbound`; do not bind it to live Vercel yet.
4. Apply and verify the reviewed migration chain under change control, then run RLS/grants and Supabase security/performance/health checks.
5. Verify hosted backup/restore and rollback before production Auth binding.
6. Configure/verify production Turnstile and OTP delivery only after the database acceptance path is green.
7. Keep NIVEDGE-only isolation and exact-SHA deployment controls mandatory.

## December 7 — NIVEDGE-only project isolation contract and live promotion

Checkpoint main: `ce5c2f2215daaa8333b33ddb1790c4eaa1dfe735` (merged PR #436).

The project-separation rule is now executable rather than conversational:
- NIVEDGE repository identity is pinned to `Sumit413512/nivedge`;
- NIVEDGE Vercel identity is pinned to `prj_x0QScw5btvZenZn0Nd5iCFpUM16s`;
- canonical domain is pinned to `nivedge.net`;
- dedicated development Supabase is pinned to `pnnnujpxugsuiqmcatcz`;
- cross-project database, secrets, domains and deployment reuse are explicitly forbidden;
- a future production Supabase project must be distinct from development and every forbidden external project;
- CI runs the isolation boundary on every PR/push.

Final PR verification on `befa3b1fc6a09fa7b55232d6cb3b6d808913f014`:
- CI/customer Auth `47695614248`;
- Cloudflare Preview `47695614176`;
- Isolated Product Browser Rehearsal `47695614101`.

Merged-main verification:
- CI/customer Auth `47696154366`;
- Cloudflare Development `47696154318`;
- Isolated Product Browser Rehearsal `47696154352`.

Live protected Vercel deployment:
- `dpl_C1vJ7aSdKxqFSsVsz2hPArR3dhmA`, READY from exact Git SHA `ce5c2f2215daaa8333b33ddb1790c4eaa1dfe735`;
- `nivedge.net` and its `www` redirect point to this deployment;
- SSO protects all deployment targets;
- automatic custom-domain assignment remains disabled;
- health/home/Markets/Options/Research/sign-in/register checks passed;
- no foreign-product marker was present on checked live pages;
- `/admin` remains 404 while production customer Auth is disabled;
- no recent Vercel runtime errors were observed after candidate verification.

## December 7 — NIVEDGE violet brand and administrator boundary

Checkpoint main: `d07870d73954c90152e9ea60476ed81ca31323ec` (merged PR #435).

PR #435:
- applies the current NIVEDGE violet/lavender brand system across the public product and protected account surfaces;
- preserves semantic market colors rather than recoloring gains/losses/warnings;
- adds a server-side administrator allowlist with `sumit@nivedge.net` configured in the NIVEDGE Vercel project only;
- adds `/admin`, which requires enabled production Auth + verified user + server allowlist and grants no implicit broker/execution/compliance privilege;
- leaves production customer Auth disabled under issue #16.

Final PR verification:
- CI/customer Auth `47693535980`;
- Cloudflare Preview `47693535989`;
- Isolated Product Browser Rehearsal `47693536000`.

Merged-main verification:
- CI/customer Auth `47694199968`;
- Cloudflare Development `47694200005`;
- Isolated Product Browser Rehearsal `47694199980`.

### Next work

1. Keep the NIVEDGE-only isolation contract mandatory for every future change.
2. Create/designate a **new distinct NIVEDGE Production Supabase/Auth project** before production Auth can be activated; never reuse NIVEDGE Development or another product's project.
3. Complete #16 RLS/grants, advisors, backup/restore, production Turnstile, OTP delivery, secret custody, protected-domain browser acceptance and rollback evidence.
4. Keep `sumit@nivedge.net` as the server-authorized NIVEDGE administrator identity once production Auth is accepted.
5. Continue provider/broker and legal gates independently; administrator identity must not bypass those capabilities.
6. Keep exact-SHA Vercel promotion and all current pre-launch protection controls.

## December 7 — Trader conditional planner lazy loading and protected candidate

Checkpoint main: `b6acb7e1bda71002205c606fa0abf8d76c4474ee` (merged PR #433).

PR #433 uses the existing Stage 14 measurements to reduce default Trader client payload without changing paper-planner behavior:
- option and broker-linked manual planners are separate Next.js dynamic chunks;
- default `/trader` does not cold-load those implementations when their reviewed contexts are absent;
- no `ssr: false` escape hatch is used;
- the broker-linked lazy chunk has a real `NSE:INFY` browser journey covering calculate, session-only save and reload restore while preserving the no-price/no-fill/no-order/no-position boundary;
- the cold same-origin JavaScript ceiling is tightened from 190,000 to **185,000 bytes**.

Final measured acceptance on the exact PR head and merged main:
- `/trader` script transfer: **172,449 bytes**;
- merged-main local LCP: about **140 ms**;
- Find open-to-ready: about **839 ms**;
- disabled-Auth session probes: **0**.

Final PR verification on `770b7385d41b7de6604308be7a72a505d93e7450`:
- CI/customer Auth `47689126597`;
- Cloudflare Preview `47689126574`;
- Isolated Product Browser Rehearsal `47689126576`.

Merged-main verification:
- CI/customer Auth `47689653765`;
- Cloudflare Development `47689654169`;
- Isolated Product Browser Rehearsal `47689653830`.

Protected Vercel candidate:
- deployment `dpl_GkLcWZZBkAT3Ljz8ht8zxvZypCii` — READY from exact Git SHA `b6acb7e1bda71002205c606fa0abf8d76c4474ee`;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` remains HTTP 308 to the apex;
- SSO protection remains enabled for all targets;
- automatic custom-domain assignment remains disabled;
- production customer Auth and public indexing remain fail-closed.

Promotion-safety evidence:
- a pre-#431 asynchronous Vercel promotion request completed later and temporarily moved the apex backward to #422 deployment `dpl_BeHC85LtfR1YhZ12HxUdYhyMfg7F`;
- the protected apex was restored to verified #431 deployment `dpl_F3gvWA3GSwWBw9Zpk3mTYgZto6MR`;
- #433 was promoted only after current `main` was re-read, candidate SHA/READY state matched exactly, merged-main gates were green, SSO scope was `all`, and automatic domain assignment was reasserted off;
- the custom-domain alias was polled after the asynchronous request and explicitly confirmed on `dpl_GkLcWZZBkAT3Ljz8ht8zxvZypCii`.

External/hosted gate recheck:
- no newer substantive TrueData/Dhan/Zerodha/NSE Data/Global Datafeeds production approval was found;
- NIVEDGE Development still reports `ACTIVE_HEALTHY`, advisor checks still report hibernation, and migration listing still fails PostgreSQL `28P01`; no hosted database/Edge mutation is authorized;
- repository rulesets remain empty; #8 still requires repository-administration access.

### Next work

1. Restore reliable hosted Supabase inspection before any DB/Edge promotion.
2. Keep production Auth/persistence fail-closed under #16.
3. Enable GitHub-enforced main protection under #8 with repository-administration access.
4. Advance TrueData/Dhan/Zerodha qualification under #7; do not shortcut platform rights or partner approval.
5. Keep `nivedge.net` protected/noindex and use the #431 exact-SHA/docs-only promotion preflight before every candidate change.
6. Continue Stage 14 only from another measured bottleneck; the current post-#433 cold-route maximum after Trader is about 154.7 KB on Watchlist, so do not optimize without fresh evidence.

## December 6 — stale Vercel promotion guard and protected candidate reconciliation

Checkpoint main: `9bd228a662e9c3b46c8033a481e59303f0e71f82` (merged PR #431).

PR #431 adds an executable pre-promotion gate after a real asynchronous Vercel promotion exposed stale-candidate rollback risk.

The guard now requires:
- reviewed deployment Git SHA;
- Vercel candidate state `READY`;
- SSO/deployment protection scoped to `all`;
- automatic custom-domain assignment disabled;
- candidate SHA equal to current `main`, **or** an ancestor whose entire intervening diff is limited to `docs/**` / `PROJECT_STATUS.md`;
- any runtime/config/workflow/package drift fails the promotion preflight.

Final PR verification:
- CI/customer Auth `47680626271`;
- Cloudflare Preview `47680626210`;
- Isolated Product Browser Rehearsal `47680626262`.

Merged-main verification:
- CI/customer Auth `47681110439`;
- Cloudflare Development `47681110533`;
- Isolated Product Browser Rehearsal `47681110746`.

Protected Vercel candidate:
- deployment `dpl_F3gvWA3GSwWBw9Zpk3mTYgZto6MR` — READY from exact Git SHA `9bd228a662e9c3b46c8033a481e59303f0e71f82`;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` remains HTTP 308 to the apex;
- SSO protection remains enabled for all targets;
- automatic custom-domain assignment remains disabled;
- root/robots remain noindex and production customer Auth remains disabled.

Operational recheck:
- issue #7 now reflects the current protected Vercel candidate / Cloudflare development topology and remains open;
- no new substantive provider/broker approval arrived in the connected mailbox;
- NIVEDGE Development remains internally inconsistent at the control plane: `ACTIVE_HEALTHY` metadata, hibernated advisor checks, and PostgreSQL `28P01` for migration/table/read-only SQL inspection. No hosted database or Edge promotion is authorized.

### Next work

1. Restore reliable hosted Supabase inspection before any DB/Edge promotion.
2. Keep production Auth/persistence fail-closed under #16.
3. Enable GitHub-enforced main protection under #8 with repository-administration access.
4. Advance TrueData/Dhan/Zerodha qualification under #7; do not shortcut platform rights or partner approval.
5. Keep `nivedge.net` protected/noindex and run the #431 promotion preflight before future candidate changes.
6. Continue Stage 14 only from measured evidence.

## December 6 — Stage 14 Auth-disabled header network hardening

Checkpoint main: `d89b053d6c3161f531bda064ffad1124f3b7902e` (merged PR #429).

PR #429 removes a guaranteed no-op customer session-status request from every public route when customer Auth is explicitly disabled. The global header still renders **Sign in** and **Create account**, but it does not request `/api/account/session` unless the server-side Auth-enable gate is true.

The change is performance-only:
- the server root layout passes a non-secret boolean from `NIVEDGE_CUSTOMER_AUTH_ENABLED`;
- the existing private session endpoint remains authoritative whenever Auth is enabled;
- no `NEXT_PUBLIC_*` enablement flag was added;
- no authorization, Supabase, Turnstile, provider, broker, DNS, publication or execution behavior was enabled.

QA and measured acceptance:
- `test:public-header-auth-network` guards the server/client boundary;
- CI caught one stale Auth-entry assertion and it was updated to require the stronger disabled-Auth guard without removing the real session fetch;
- the enabled-Auth OTP/session lifecycle and Chromium registration/sign-in rehearsal passed;
- production-browser performance now records `sessionProbeRequests: 0` as a hard budget;
- **all 11 measured public routes report zero session probes**;
- the 190 KB cold-script ceiling remains green; merged-main Trader is about 176.9 KB;
- Find open-to-ready remains about 840-861 ms; existing FCP/LCP/CLS budgets remain green.

Final PR verification:
- CI/customer Auth `47664399661`;
- Cloudflare Preview `47664399665`;
- Isolated Product Browser Rehearsal `47664399613`.

Merged-main verification:
- CI/customer Auth `47664870918`;
- Cloudflare Development `47664870987`;
- Isolated Product Browser Rehearsal `47664870916`.

Protected Vercel candidate:
- deployment `dpl_EWasSB1eXtB4ELfBs51wDNEJ6ijc` — READY from exact Git SHA `d89b053d6c3161f531bda064ffad1124f3b7902e`;
- protected candidate and apex health are 200 with no-store/security headers;
- root remains `noindex, nofollow`; `robots.txt` remains `Disallow: /`;
- sign-in remains fail-closed because production customer Auth is still disabled;
- direct `/api/account/session` remains private/no-store and fail-closed;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` remains HTTP 308 to the apex;
- Vercel SSO protection remains enabled for all targets;
- no recent Vercel runtime errors were found after promotion.

### Next work

1. Keep the protected custom-domain candidate noindex and production customer Auth disabled.
2. Continue provider qualification: TrueData enterprise/platform rights, Dhan Fintech Partnership, Zerodha ticket 599756.
3. Resolve the NIVEDGE Development Supabase `ACTIVE_HEALTHY` / advisor-hibernation / PostgreSQL `28P01` inspection inconsistency before hosted DB/Edge promotion.
4. Configure enforceable GitHub main protection under #8 with repository administration access.
5. Continue Stage 14 only from another measured bottleneck; do not add client/server complexity without runtime evidence.

## December 6 — Stage 14 lazy global Find payload

Checkpoint main: `3c791ae25bc5dc42bba579a753f1067be14eeb76` (merged PR #427).

PR #427 moves the heavy global Find dialog, destination catalog and reviewed index/crypto/FX symbol-search payload behind an on-demand React lazy boundary while preserving the small launcher, keyboard shortcut, Escape behavior and accessible focus restoration.

QA did not treat the refactor as a source-only optimization:
- Watchlist and Strategy Lab regressions were updated to follow the intentional lazy dialog ownership instead of the old launcher;
- isolated browser rehearsal exposed a real focus-restoration regression caused by deferring trigger focus with `requestAnimationFrame`; immediate focus restoration was restored and source-guarded;
- Find readiness measurement now starts at the user open action rather than navigation start;
- the cold-script budget was tightened from 225 KB to 190 KB based on the measured exact-head result.

Final measured performance:
- all 11 mobile routes remain below 190,000 same-origin cold-script bytes;
- maximum measured route: Trader, 176,912 bytes;
- Find open-to-ready: 868-893 ms;
- existing local LCP/CLS budgets remain green.

Final PR verification:
- CI/customer Auth `47662375798`;
- Cloudflare Preview `47662375766`;
- Isolated Product Browser Rehearsal `47662375840`.

Merged-main verification:
- CI/customer Auth `47662829519`;
- Cloudflare Development `47662829561`;
- Isolated Product Browser Rehearsal `47662829501`.

Protected Vercel candidate:
- deployment `dpl_DL4bfefLXDpiu6rouDd5dwUborpk` — READY from exact Git SHA `3c791ae25bc5dc42bba579a753f1067be14eeb76`;
- protected candidate `/healthz` returned 200 with no-store/security headers;
- root metadata remains `noindex, nofollow` and `robots.txt` remains `Disallow: /`;
- sign-in remains fail-closed because production customer Auth is still disabled;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` remains HTTP 308 to the apex;
- Vercel SSO protection remains enabled for all targets.

This is a protected pre-launch promotion only. It does not close #6/#7/#8/#16 or activate production Auth, licensed Indian data, broker execution or anonymous publication.

### Next work

1. Keep the custom domain protected/noindex and production Auth disabled.
2. Advance TrueData through the enterprise requirement form and Dhan through the Fintech Partnership application/discussion; neither is production-approved.
3. Review Zerodha ticket 599756 only when a substantive reply arrives.
4. Resolve the NIVEDGE Development Supabase `ACTIVE_HEALTHY` / advisor-hibernation / PostgreSQL `28P01` inspection inconsistency before hosted DB/Edge promotion.
5. Configure enforceable GitHub main protection under #8 with repository administration access.
6. Continue Stage 14 only from another measured runtime/JS/network bottleneck; do not optimize the global shell speculatively.

## December 6 — Stage 14 public read-model request cache

Checkpoint main: `9237fdf79748e3eb281acf7ad62737cf8c934071` (merged PR #425).

PR #425 adds request-scoped React server caching only to the already-public Experts/Trade Ideas/Research read model. It deduplicates repeated metadata/page reads without persistent cross-request caching and explicitly excludes Auth/session, account/broker data and live market prices.

QA fixed two stale source assertions before merge rather than weakening them: the Research workspace test and design-component invariant now require the request-cached controlled read-model path while preserving the empty-by-default underlying repository checks.

Final PR verification:
- CI/customer Auth `47659621034`;
- Cloudflare Preview `47659621030`;
- Isolated Product Browser Rehearsal `47659621076`.

Merged-main verification:
- CI/customer Auth `47660089307`;
- Cloudflare Development `47660089272`;
- Isolated Product Browser Rehearsal `47660089373`.

Protected custom-domain candidate:
- Vercel deployment `dpl_7PFeac7gn2noq7VQiPRFoA7x52J6` — READY from exact Git SHA `9237fdf79748e3eb281acf7ad62737cf8c934071`;
- `nivedge.net` points to this deployment;
- `www.nivedge.net` remains a 308 redirect to the apex;
- Vercel SSO protection remains enabled for all targets;
- automatic custom-domain assignment remains disabled;
- production customer Auth remains false and no production Supabase URL/publishable key is configured.




## December 6 — approved live branding + Stage 14 low-bandwidth hardening

Checkpoint main: `cbdb9ccc5c55742985447d63ef4e90225154bdb8` (merged PR #422).

Exact merged-main evidence:
- CI/customer Auth `47658195001` — green;
- Cloudflare Development `47658194988` — green;
- Isolated Product Browser Rehearsal `47658195007` — green;
- protected Vercel candidate `dpl_BeHC85LtfR1YhZ12HxUdYhyMfg7F` — READY, exact GitHub commit `cbdb9ccc5c55742985447d63ef4e90225154bdb8`.

### Approved NIVEDGE branding

PR #423 merged `4dceb47b652e21de29c24c196624df634f72147d` and replaced the old mark/text treatment with the exact uploaded NIVEDGE horizontal wordmark in the header/footer plus the matching uploaded compact symbol as site icon. Web processing only removed empty margin/compressed the supplied image; the artwork was not redesigned.

Final PR #423 verification:
- CI/customer Auth `47656552778`;
- Cloudflare Preview `47656552840`;
- Isolated Product Browser Rehearsal `47656552824`.

Merged-main verification:
- CI/customer Auth `47657050482`;
- Cloudflare Development `47657050454`;
- Isolated Product Browser Rehearsal `47657050455`.

QA caught an obsolete browser assertion that still expected the old PNG favicon. It was corrected and the final browser journey explicitly verifies both the new wordmark and the new compact symbol.

The logo was promoted first to protected Vercel deployment `dpl_HfNGMHWievydSfumqGc1P1o38QCZ`, then retained by the later #422 deployment.

### Data Saver-aware live crypto streaming

PR #422 was the unfinished Stage 14 slice and was reconciled onto the live-logo main before merge. Its final reviewed head was `fbd4df630fbfaea22db4950c3e828f4450239794`.

Delivered:
- shared strict browser Data Saver detection for TradingView and live crypto;
- automatic continuous WebSocket streaming is paused under Data Saver while the REST snapshot remains available;
- a visible **Start live stream** action can explicitly override Data Saver for the current symbol only;
- product/environment disable and isolated rehearsal remain stronger than the user override;
- browser network preference changes can stop/cancel automatic streaming/reconnect;
- no override persistence in localStorage, sessionStorage or cookies;
- existing Kraken stream/CRC32/freshness/retry boundaries remain unchanged.

Code review found one additional bug before merge: a manual BTC override could survive a symbol change and become active again if the same mounted component later returned to BTC. The override now resets on symbol/environment context changes, making the action genuinely one-time/current-symbol scoped.

Final PR checks:
- CI/customer Auth `47657760962`;
- Cloudflare Preview `47657760882`;
- Isolated Product Browser Rehearsal `47657760908`.

### Other work after the prior #417 checkpoint

- #418 merged `11e3f7e9210a95add62f91706cc56088f484ba12`: reconciled provider qualification and production Auth checkpoint.
- #419 merged `b233494f84a562b539be8908a644311a5950fb0c`: local mobile LCP <= 2.5s and CLS <= 0.1 regression budgets; not production p75 CWV evidence.
- #420 merged `eb73ebc7e2f6b14c1589fdd4ff85914a63a651ea`: fast bounded reviewed index/crypto/FX symbol search in global Find with transport-free client catalogs.
- #421 merged `170bfad578591a9d7da84e15264dddb8e8f4254b`: collision-safe disposable customer Auth rehearsal ports; production Auth unchanged.

### Protected live candidate state

- `nivedge.net` -> Vercel `dpl_7PFeac7gn2noq7VQiPRFoA7x52J6` (exact main `9237fdf79748e3eb281acf7ad62737cf8c934071`);
- `www.nivedge.net` -> HTTP 308 to apex, same deployment;
- Vercel Deployment Protection / SSO remains enabled for **all** targets;
- automatic custom-domain assignment remains disabled;
- production `NIVEDGE_CUSTOMER_AUTH_ENABLED=false`;
- no production Supabase URL/publishable key is configured;
- public indexing/anonymous publication remains fail-closed.

### Remaining external/release gates

1. Supabase NIVEDGE Development inspection still has the `ACTIVE_HEALTHY` vs advisor-hibernation / PostgreSQL `28P01` inconsistency; do not promote hosted DB/Edge state until inspection works.
2. Production Auth/persistence under #16 remains unselected and disabled.
3. GitHub enforceable main protection under #8 still needs repository administration permission.
4. TrueData still requires its requirement form/platform-rights review; Dhan requires the Fintech Partnership application/discussion; Zerodha ticket 599756 remains pending. No provider is approved.
5. Final legal/publication approval under #6 remains required.
6. Keep the protected domain/noindex posture until #6/#7/#8/#16 and production acceptance pass.

## December 6 — production Auth readiness and provider qualification

Checkpoint main: `0309bfe770b5a3250bcd50253cab2343d5b764f9` (merged PR #417). PR #417 passed CI/customer Auth `47647689085`, Cloudflare Preview `47647688993` and Isolated Product Browser Rehearsal `47647688988` before merge. Post-merge CI/customer Auth `47648106820`, Cloudflare Development `47648106791` and Isolated Product Browser Rehearsal `47648106738` are all green.

### Production customer Auth acceptance

PR #417 converts issue #16 from a prose/environment-variable gate into an executable acceptance contract:

- production Auth remains disabled by default;
- production Supabase must be a distinct project, not NIVEDGE Development and not the PlaceAI-associated project;
- production approval requires exact migration, RLS/grants, security/performance/health, backup/restore, production Turnstile, OTP/email, secret custody, protected-domain browser acceptance and rollback evidence;
- application source cannot depend on concrete privileged Supabase credential identifiers;
- the server-only Turnstile secret is documented separately from the public site key and browser-exposed secret aliases are rejected;
- Vercel production currently has no production Supabase URL/publishable key and the legacy unused `SUPABASE_SECRET_KEY` was removed from the production target without decrypting its value.

No production Supabase project was created and customer Auth was not enabled.

### Provider qualification

The provider/broker gate now has substantive onboarding paths rather than acknowledgement-only status:

- TrueData requires its Market Data API requirement form and an enterprise/platform rights discussion for NIVEDGE's multi-user public display/redistribution + paper/simulation use case. A normal single-subscriber API plan is not treated as production entitlement.
- DhanHQ requires its Fintech Partnership application and a discussion covering production API access, KYC, revenue sharing, sandbox and partnership structure.
- Zerodha ticket **599756** is acknowledged but still awaits substantive business/compliance terms.
- NSE Data & Analytics and Global Datafeeds remain without substantive connected-mailbox responses at the latest check.

`docs/07-operations/13_PROVIDER_QUALIFICATION_EVIDENCE_2026-12-06.md` records the exact questions and selection rules. No provider is selected.

### Current remaining gates

1. Restore/repair Supabase database inspection access and verify hosted state.
2. Designate and accept an isolated production Supabase/Auth environment only after the #417 evidence contract can be satisfied.
3. Configure enforceable GitHub main/release protection under #8.
4. Keep `nivedge.net` protected/noindex and Vercel custom-domain promotion manual.
5. Complete TrueData/Dhan qualification and wait for Zerodha ticket 599756; no retail API shortcut.
6. Obtain qualified legal/publication approval under #6.

## December 6 — customer Auth completion, protected domain and provider onboarding

Checkpoint main: `078cc1fc01487176bc75a2d4d3623f167ed313f1` (merged PR #415). PR #415 passed CI/customer Auth `47646600653` and Cloudflare Preview `47646600689` before merge. Post-merge CI/customer Auth `47646762829` and Cloudflare Development `47646762824` are both green.

### Customer Auth

- PR #411 merged `b5fc5f361abbb594cbd5081b141f1f1df102ea3e`: upgraded passwordless Sign in/Create account interface, verification states and responsive/accessibility behavior without weakening Supabase/Turnstile boundaries. Merged-main CI `47640972030` and Cloudflare Development `47640972051` passed.
- PR #413 merged `612d0c7115b7146787776c70d77f5a7d7b186e51`: production activation now requires server-side Cloudflare Turnstile Siteverify with timeout, hostname/action binding and production secret gating; sign-in stays enumeration resistant; production Auth remains disabled. Merged-main CI `47643550067`, Cloudflare Development `47643550026` and Isolated Product Browser Rehearsal `47643550035` passed.
- PR #414 merged `c5de3b3c6490d0dd64c08bc1b222c4967bc4ae80`: safe same-site return handling, fresh-Turnstile resend/recovery, private no-store session status, session-aware header navigation and fail-safe proxy behavior. QA caught encoded CR/LF redirect handling before merge; final merged-main CI `47645901098`, Cloudflare Development `47645901089` and Isolated Product Browser Rehearsal `47645901006` passed.
- Production customer Auth is still **disabled**. The application seam is ready; a dedicated production Supabase/Auth environment plus approved production Turnstile/email configuration remain issue #16 work.

### Custom domain / hosting topology

Infrastructure inspection corrected an earlier assumption:

- `nivedge.net` is already externally registered and verified on the Vercel NIVEDGE project.
- `www.nivedge.net` redirects to the apex with HTTP 308.
- authoritative DNS is external to Vercel; unrelated DNS/email records must not be changed as a side effect of web hosting.
- Vercel had continued creating Git previews and a `main` production deployment even though source already had `git.deploymentEnabled: false`.

Pre-launch controls were applied before PR #415:
- Vercel Deployment Protection / SSO scoped to **all** targets, including custom domains;
- Vercel project preview deployments disabled; Cloudflare remains the reviewed PR-preview path;
- automatic Vercel custom-domain assignment disabled;
- the custom domains remain attached/verified; no DNS or domain deletion occurred.

PR #415 then merged the source/governance controls:
- `git.deploymentEnabled: false` plus compatibility `github.enabled: false`;
- machine-readable `nivedge.net` acquired/configured/protected state;
- machine-readable expected Vercel pre-launch controls;
- ADR-008: Cloudflare = development/PR-preview; Vercel = protected pre-launch custom-domain host/current production-hosting candidate, **not production-accepted**;
- updated architecture, security, environment, rollback, release, DNS, CI/CD, acceptance and risk controls.

After the controls were applied, neither the #414 merge nor #415 PR produced a new automatic Vercel deployment. The domain remained protected and pinned to the earlier candidate deployment. Public indexing, anonymous public access, production hosting approval, legal publication, production Auth/persistence and custom-domain publication approval remain fail-closed.

### Provider / broker evidence

Connected Hostinger mailbox review found substantive next steps, but no approvals:

- **TrueData:** asks NIVEDGE to complete its Market Data API inquiry form. The standard single-subscriber API path is not sufficient for NIVEDGE multi-user public display/redistribution and paper/simulation; explicit platform/enterprise rights plus applicable exchange/regulatory approval remain necessary.
- **DhanHQ:** asks NIVEDGE to use the **Fintech Partnership** application and book a discussion covering production API access, KYC, revenue sharing, sandbox and partnership structure. This is a real onboarding lane, not production approval.
- **Zerodha:** inquiry acknowledged as ticket **599756**; substantive response still pending.
- No new substantive Global Datafeeds response was present in the latest connected-mailbox search.

Issue #7 remains open. No provider credentials or market-data/live-execution activation follows from these messages.

### Persistence / release blockers

- NIVEDGE Development still reports `ACTIVE_HEALTHY`, but migration listing and direct SQL remain PostgreSQL `28P01`; project advisor checks simultaneously report hibernation. No hosted migration/RLS/advisor/broker-Edge promotion is claimed.
- GitHub repository rulesets remain absent; issue #8 remains open and was escalated in light of the acquired custom domain.
- Final legal/publication surfaces and operating-model approval remain issue #6.
- Render remains uninspected because multiple workspaces are exposed and the correct workspace has not been explicitly selected.

### Next work

1. Resolve Supabase database inspection access and verify hosted migrations/RLS/grants/advisors/runtime prerequisites.
2. Designate/accept an isolated production Supabase/Auth environment only with explicit ownership, secret custody, backup/recovery and RLS acceptance.
3. Configure enforceable GitHub main/release protection before Vercel pre-launch protection is removed.
4. Keep `nivedge.net` protected/noindex and Vercel custom-domain promotion manual until production acceptance.
5. Complete TrueData's enterprise/platform requirement form, Dhan's Fintech Partnership path and review Zerodha ticket 599756 when answered.
6. Publish final legal pages only from qualified approved wording.

## December 6 — pre-launch engineering audit and launch hardening

Checkpoint main: `8b25941515755570a45dab648a9ac66e405de272` (merged PR #409). PR #409 passed CI/customer Auth `47564239667`, Cloudflare Preview `47564239620` and Isolated Product Browser Rehearsal `47564239790` before merge. Post-merge CI `47564703037`, Cloudflare Development `47564702999` and Isolated Product Browser Rehearsal `47564703052` are all green.

- **Codebase duplication audit:** the recursive Git tree found only two exact duplicate blobs, both intentional Supabase migration/review mirrors. The meaningful repeated alert/watchlist invariant code was removed in PR #406 and is now protected by `check:background-alert-invariants`.
- **PR #406:** centralized background-alert hashing/canonicalization/opaque-reference validation without changing domain semantics. Pre-merge CI/Preview/Browser and merged-main CI/Cloudflare Development/Browser are green.
- **PR #407:** corrected deployment governance. Historical Vercel-only ADR-006 is superseded by ADR-007; Cloudflare is canonical development/preview, production hosting remains undesignated, and the false claim that a custom domain had already been acquired was removed. Current deployment/risk documentation is CI-guarded.
- **PR #408:** added reviewed source-parity change control for the Supabase `broker-zerodha` Edge Function. Hosted version 6 is known not to exactly match repository `index.ts`/`core.ts`; the manifest keeps deployment blocked and `production_approved: false`. No Edge redeployment occurred.
- **PR #409:** added an explicit publication-readiness gate. Public indexing, production hosting, legal publication, production Auth/persistence and custom-domain DNS remain false. CI now requires noindex/nofollow + robots fail-closed and prevents Cloudflare development/preview from activating publisher configuration while those gates are open.
- **Public route audit:** all 47 Next.js page routes were scanned for obvious unfinished markers (`TODO`, `FIXME`, “coming soon”, “not implemented”, `href="#"`, permanently disabled controls); none were found. Primary header, footer and global-command route targets map to existing routes.
- **GitHub release governance:** repository rulesets API returns an empty list. The connected GitHub App cannot read/administer branch protection, so issue #8 remains a real production gate.
- **Supabase state:** control-plane metadata reports NIVEDGE Development `ACTIVE_HEALTHY`, while database SQL still fails PostgreSQL `28P01` and security/performance/health checks simultaneously report the internal project as hibernated. One non-destructive restore attempt was rejected because Supabase says the project is already active. No hosted migration/RLS/advisor/source-parity promotion is claimed.
- **Broker Edge security boundary:** the inspected hosted route design intentionally keeps platform `verify_jwt=false` to support the OAuth callback, while protected account actions explicitly validate identity, sensitive actions require fresh AAL2, and streaming requires exact origin plus an authenticated stream token. No live-order route was found. Source parity still remains blocked on database inspection.
- **Cloudflare:** merged-main development deployments continue to build and pass stable health/privacy/origin/WebSocket probes. This remains development evidence, not production acceptance.
- **Vercel:** the historical project exists but repository Git deployment is disabled and Vercel is not a current production dependency.
- **Render:** the connector exposes more than one workspace and requires explicit user selection. No NIVEDGE Render service is asserted or modified by inference.
- **Legal/publication:** final site-wide Terms, Privacy Notice, Trading/Securities Risk Disclosure and Grievance surfaces remain required under issue #6. Current architecture notes are not final legal copy and were not published as such.
- **Domain position:** purchasing/holding a domain is not blocked. Public DNS activation is blocked until the production target, production Auth/persistence, legal publication, repository protection and operational acceptance gates are satisfied.

### Next internal/external work

1. Resolve the Supabase control-plane/database-tool inconsistency and then inspect exact hosted migrations, tables, RLS, grants, advisors and broker runtime prerequisites.
2. Configure enforceable GitHub `main` rules/protection under issue #8 using repository administration access.
3. Keep PR #409 publication readiness fail-closed; do not activate public indexing, publisher config or custom-domain DNS against development/preview.
4. Continue #7 provider/broker evaluation only from substantive written rights/onboarding/commercial evidence.
5. Publish final legal surfaces only after qualified approval of the actual NIVEDGE operating model.
6. Inspect Render only after the correct workspace is explicitly selected.
7. Do not duplicate existing Options, alert, paper-trading, provider, recovery or deployment abstractions.

## December 6 — market integration and measured runtime hardening

Exact verified main at this checkpoint: `dec72da94c2ebe8a6ff736b6734fe60b7e2439bf` (merged PR #404). Post-merge CI/customer Auth `47559230016`, Cloudflare Development `47559230008` and Isolated Product Browser Rehearsal `47559230002` are all green.

- PR #398 closed the measured large Option Chain rendering gap. Provider snapshots are capped at 1,024 strikes and the browser initially renders a contextual 81-row window around the selected strike or ATM. Full validated snapshots still drive chain-wide metrics.
- PR #399 made market-data rights executable in the provider registry. Public product usage requires `platform_redistribution`; `account_private_only` broker data cannot be bound to the public Options surface.
- PR #401 routed public `/options` through a fail-closed activation runtime. The route is still unconfigured today, so no Indian public quote/chain values are fabricated. Any future configured read is hard-bound to `public_product` rights and the reviewed provider registry.
- PR #402 replaced serial per-open-position Paper Trades quote reads with a maximum four-read worker pool. The complete stored aggregate snapshot validates before provider I/O; freshness/accounting semantics and deterministic newest-first projection are preserved.
- PR #404 hardened the production public Option Chain activation seam. A production read now fails before provider I/O unless exact reviewed launch evidence binds the selected registry/provider/registration, platform-redistribution rights, capability/compliance review, production environment, transport review, server-side credential binding, rate/reconnect/cache/outage policy, instrument/freshness acceptance, browser acceptance, operations ownership and rollback. The default public runtime remains unconfigured; no vendor or feed was activated.
- `docs/00-project/MARKET_INTEGRATION_READINESS.md` is now the durable market/broker integration gate map.
- Production public Indian market activation remains external-gated. Licensing/platform-use inquiries were sent to NSE Data & Analytics, Global Financial Datafeeds and TrueData. Broker-platform inquiries were sent to Zerodha Kite Connect business/compliance and DhanHQ. TrueData has acknowledged receipt only; DhanHQ has acknowledged the API inquiry and says it is under review. No substantive response from NSE Data, Global Datafeeds or Zerodha was present at the latest mailbox check. None of these acknowledgements is an approval.
- The public feed and broker feed remain separate trust lanes: exchange-authorized/licensed platform data for NIVEDGE-wide surfaces; user-scoped broker data only inside the owning verified account.
- The dedicated NIVEDGE Supabase project still reports healthy metadata, but database-level connector inspection still fails PostgreSQL `28P01` for migration and read-only paths. No hosted market-monitoring promotion is claimed.
- Live broker order submission remains disabled. Issues #6, #7, #8 and #16 remain authoritative for legal/execution, external provider/hosting, repository protection and production Auth/persistence closure.

### Next internal/external work

1. Review/respond to substantive provider/broker replies. TrueData and DhanHQ are currently acknowledgement-only; do not select or activate them until written rights/onboarding/commercial evidence exists.
2. Restore NIVEDGE Development database connector access and inspect exact hosted migrations/RLS/grants/advisors; the latest direct connector retry still returns PostgreSQL `28P01`.
3. After a public Indian market-data provider is approved, implement its actual server-side adapter behind the #399/#401/#404 entitlement/runtime/readiness seam, provision only approved server-side credentials, then run development/preview real-provider freshness, completeness, identity, rate/reconnect/cache/outage and browser acceptance before production activation.
4. After a production broker is approved, provision its credentials in the production secret boundary and run account-private read/stream/reconciliation acceptance before evaluating any live-order transport under #6/#7.
5. Continue Stage 13/14 work only from measured runtime evidence; do not duplicate existing alert, options, paper-trading, recovery or provider abstractions.

## December 4 — active launch slice

Exact main at slice start: `0b48e46` (merged PR #359).

- PR #358 improved browser performance and the mobile Trader workspace. PR #359 added the rollback-only durable watchlist/price-alert design and strengthened browser persistence, alert validation, quota handling and foreground snapshot messaging.
- The active slice promotes that exact reviewed storage design into a controlled development migration source and adds verified-customer account sync for watch items and price alerts. Browser data can be merged without replacing existing account records; browser-only behavior remains the fail-safe for signed-out users or unavailable schema.
- Direct account mutations use the signed-in Supabase session, verified-customer checks and table RLS. No service-role credential, user-metadata authorization, background evaluator, server notification delivery or order execution is introduced.
- The isolated customer Auth workflow now installs only this self-contained migration and rehearses browser-to-account import, reload persistence and cross-browser retrieval. Product rehearsal continues to verify grants, owner isolation, quota, immutable alert terms and cleanup.
- Hosted migration promotion remains pending because the NIVEDGE development database connector is rejecting database authentication. The migration must not be described as hosted until exact application and post-promotion inspection succeed.
- After account persistence is hosted and verified, the next alert slice is bounded background evaluation, deduplication and delivery audit. Notification channels and their external permissions remain separate launch decisions.
- The next source slice adds explicit, user-permissioned browser notifications for alert transitions evaluated in the open Watchlist workspace. Sustained conditions are deduplicated, waiting/disabled conditions re-arm delivery, temporary price outages do not duplicate delivery and removed alerts clear local delivery state. This is useful foreground delivery, not a server scheduler or background-monitoring claim.

The December 1 section below is historical context; this section is authoritative for the current slice.

## December 1 — current authoritative checkpoint

Exact verified main: `909cf15dd4746c14a6d97538204c54452d27332b` (merged PR #289).

- PR #272 introduced first-class durable option-contract identity across canonical instruments, market-data/pre-trade checks, the paper lifecycle and Paper Trades read models. PR #273 made exact account-history filtering authoritative only to that stored identity; legacy/unclassified rows remain excluded rather than inferred from symbols or URL state.
- PR #275 added a coarse Cloudflare edge request-budget hook for selected private development routes. It remains explicitly inactive by default; no rate-limit binding, paid entitlement, production quota or security claim was activated.
- PR #276 added fail-closed maintenance/recovery write control at the Next proxy and Cloudflare Worker boundaries. Safe reads/liveness remain available while protected unsafe mutations fail before normal Auth/database handling when maintenance is active or malformed.
- PR #277 refreshed the public Trust & Account Safety surface so unavailable live-feed, broker-session and live-submission capabilities remain explicitly unavailable instead of fabricated.
- PR #278 added bounded development production-runtime performance regression evidence. It remains a CI regression guard only, not production capacity, geographic latency or SLA evidence.
- PR #280 aligned the living architecture/environment/security/release/hosting documents with the verified current platform: Cloudflare Workers for development/preview, dedicated NIVEDGE Development Supabase, Vercel historical/optional, and production hosting/Auth/persistence still undesignated.
- PR #282 added executable loopback-only database rebuild and synthetic data restore with exact schema/data fingerprints. PR #283 added intentional failed-migration recovery proving no migration receipt/partial DDL survives and a clean reviewed reset restores the exact baseline.
- PR #285 added Chromium accessibility-tree and reflow regression evidence for core routes: named landmarks/interactive controls, first-Tab skip-link behavior, reduced-motion CSS and a 640 CSS-pixel reflow equivalent for 200% zoom. This is development regression evidence, not WCAG/manual assistive-technology certification. Merged as `ef27b24f7d8202ec2e4db65a723c22583c7317d9`.
- PR #286 added a server-owned Cloudflare request correlation boundary. Each Worker request receives a fresh UUID-style `X-NIVEDGE-Correlation-ID` before maintenance, edge budgeting and OpenNext routing; client-supplied values are overwritten; the same ID is returned on secured responses; preview/development probes require valid unique IDs. The correlation helper does not inspect/log request bodies, Authorization headers or cookies. This is request-reference evidence, not production telemetry/retention/alerting acceptance. Merged as `21129650a9c24b2ef67b443365ec1f992b04afe5`.
- PR #287 added a metadata-only browser runtime diagnostics smoke across Home, Markets, Options, Research, Trader, Paper Trades and Security. It fails on console errors, uncaught page exceptions, failed same-origin requests or same-origin 5xx responses without capturing console message text, bodies, request headers, cookies, Authorization values, post data or URL query/hash data. It runs after the full product journey and accessibility smoke. Merged as `526f31af109d76c4788a967e95aba46b90884f04`.
- PR #289 added a bounded development Next server runtime-log safety smoke after the full browser acceptance sequence. It rejects logs above 5 MiB, selected fatal/unhandled markers, and exact exposure of the disposable rehearsal DB URL/admin key. Failure output contains only safe category or environment-variable names; raw log lines and secret values are never printed, and the disposable log is not uploaded. This is development runtime/redaction evidence, not production logging/retention/alerting acceptance. Merged as `909cf15dd4746c14a6d97538204c54452d27332b`.
- Exact merged-main verification for `909cf15dd4746c14a6d97538204c54452d27332b`: CI #878 passed the complete verify suite including edge correlation, recovery, accessibility, browser-runtime-diagnostics and server-runtime-log-safety source contracts, TypeScript, production build/public-artifact policy, normal runtime smoke, maintenance-mode smoke, development performance smoke and isolated customer Auth/Chromium lifecycle; Isolated Product Browser Rehearsal #195 passed database recovery, intentional failed-migration recovery, the authenticated/public product journey, accessibility/reflow smoke, browser runtime diagnostics, the real captured server-log safety scan, screenshots and cleanup; Cloudflare Development #203 passed Worker build/deploy, stable workers.dev route enablement, health, correlation-aware security/privacy probes and deployment summary.
- The shared workflow remains Markets → Option Chain → Chart & Plan → Research → Paper Trades. Exact option identity survives both session workflow continuity and durable Paper Trade records only where identity was actually stored.
- No licensed production market-data source, live broker transport, live order submission, production promotion or fabricated market values were activated by these batches.
- GitHub currently reports the repository as public, `main` unprotected and zero repository rulesets. Issue #8 remains the GitHub-administration hardening gate.
- Cloudflare Workers remains the verified development/preview hosting path. This is not explicit production deployment acceptance; issue #7 remains open.
- Dedicated NIVEDGE Development isolation remains verified and PlaceAI-associated Supabase remains forbidden. Production Auth/persistence designation and acceptance remain open under issue #16.

### Exact remaining boundaries

- Issue #6: qualified Indian securities legal/compliance operating-model sign-off.
- Issue #7: licensed/authorized market-data entitlement, approved production broker/API path and explicit production deployment/environment acceptance.
- Issue #8: GitHub-enforced `main` protection/ruleset.
- Issue #16: explicit production NIVEDGE Auth/persistence environment designation, migration/RLS/secret/hosted-backup recovery acceptance and production application-persistence verification. Local migration rebuild, synthetic data restore and failed-migration recovery are verified but do not close the production gate.
- Exact option-contract history filtering applies only to records with durable stored option identity. Legacy/unclassified records intentionally remain outside exact option-filtered history.
- The edge abuse-budget control is present but intentionally inactive until Cloudflare entitlement/bindings, thresholds, monitoring and activation evidence are separately approved.
- Development performance, accessibility/reflow, browser runtime diagnostics and server runtime-log safety are regression guards only. They do not establish production capacity/SLOs, WCAG/manual assistive-technology certification, production telemetry/log retention/on-call acceptance or external-provider health.

### Next internal work

Continue only with source-verifiable work that does not pretend external approvals exist. Durable option history, fail-closed maintenance, development performance regression, local recovery/failure recovery, accessibility/reflow, edge request correlation, core-route browser diagnostics and bounded server runtime-log safety are complete. Highest-value internal work is now to keep checkpoint/issue controls accurate, preserve fail-closed unavailable states, and close only genuinely missing security/release evidence that does not require licensed feeds, broker rights, paid/provider commitments, production secrets, production environment designation, production telemetry ownership or GitHub-admin permission.

Older sections below are historical checkpoints. Their dated "next" instructions do not override this section.

## November 25 batch 16 — restricted runtime promotion and internal recovery acceptance

- #227 fixed Worker-first application routing, exact asset paths required by OpenNext and bounded strict stable probes. Exact head cd7cf3d273d864028ac25a6e82529f40c4a086ef CI 45607693070 and preview 45607692916 passed; merged bded4b92c60db1a6b3aa589479c6c2a83556efc7. #229 checkpoint merged 756079b9471da0e386059796af37b1d008437dea; stable 45612123128 passed.
- #228 verified actual committed SQL response-loss recovery using exact read-only receipt; first browser attempts exposed signed AMR ordering differences (password before TOTP). Common step-up policy now derives latest method by verified timestamps, accepts legitimate same-second ties, rejects newer password/stale/invalid methods. Head 646fc4330f817b212924ea02583cee750a375ce5 CI 45612722419, preview 45612722305, local browser 45612722364 passed; merged 1ce5b39a05ceefcc80ef7b8a2101a2dad6f2aa4b. Exact stable 45613240226 passed 12 full probes.
- #230 owner-authorized migrations 20261125121813_development_restricted_broker_runtime (SHA256 0cc7bc898fabd6d558d284fd8919ec0feedc8a1e40ab21d62469fef3eeea73a9) and 20261125122032_development_broker_runtime_amr_freshness (284709a9f2aa849a62e369f90a82e6622c462c01d47c143794af96070af810ae) applied only to NIVEDGE Development pnnnujpxugsuiqmcatcz. 26 baseline and 29 AMR regression assertions passed in actual rollback before/after promotion. Seven private fixed functions with session/current user/TOTP/expiry/rights checks; runtime NOLOGIN, no RLS bypass, no direct table grants or client membership, existing postgres definer owner has BYPASSRLS, trusted server must verify claims before transaction-local installation. No hosted login or key provisioning. Latest exact head bc6de07e9922a9749a69507bb4c65698c41f8092 CI 45613418775, preview 45613418662, browser 45613419017 all passed, merged 41f6946c2386d7fa16b3bc261cc6d6e6efcfd005. Main stable 45614080882 and browser 45614080936 passed. Main CI 45614081371 failed customer Auth stack port 55432 in use, not a source assertion failure. #233 separates customer 5553x/product 5543x ports with exact environment guards; latest head aa21db79fb3afad814a2dda56ec5241521645fb8 pending.
- #231 exact allowlisted transaction adapter re-verifies Auth/MFA each operation and binds minimal signed claims and fixed runtime role in one transaction with expiry and lock/statement deadlines. Prior CI/preview passed; browser timed out on independent reader reload before suspension committed. Corrected reviewer wait, merged runtime schema into branch, replaced privileged fixture query adapter with real restricted loopback transaction executor. Latest head 19de3c817771eb2c84a25c1824c995fa2efd8919 CI 45614458234 passed; preview 45614456018 and local browser 45614456053 pending. No actual hosted secret provisioning.
- #232 async durable fixture service reuses domain transitions with read/CAS and no mutation retry. PostgreSQL private fixture CAS SQL initially failed syntax due literal replacement; corrected and actual 12 rollback assertions passed, fixture table absent afterward. New local test races independent psql processes, simulates actual committed-response loss, backs up only synthetic fixture table and restores separate local DB. Head 7d78f9d3c2d09ee2a1170530297f635f92123765 CI 45614192473 and preview 45614192243 passed; browser 45614192312 pending. No hosted fixture schema or actual trading.
- Hosted independent inspection: 20 migration receipts, 25/25 product tables RLS enabled, 7 runtime functions, 0 direct table grants to runtime, 0 client memberships, runtime locked/no login, zero users/sessions/states/connections/credentials/approvals/captures. Five intentional private deny-default RLS/no-policy INFOs, no security WARN/ERROR.
- Engineering maturity remains 1075/1600 = 67.1875%; 32.8125% remaining; 0/16 launch acceptance. Existing evidence stronger, external and hosted runtime dependencies remain. No PlaceAI changes.

Remaining internal acceptance: verify #231/#232/#233 exact heads and combined main; trusted hosted DB connection with verified JWT, separate secure key material provisioning and operation-specific runtime, bounded expiry/maintenance, hosted recovery plan/test without copying real data, final internal end-to-end security and performance release gates. External approvals intentionally deferred: broker APIs, market-data licence, regulatory/legal sign-off and production. No paid expenses or real execution.

## November 25 batches 14–15 — approved storage, verified integrated broker service and crash recovery

Owner approved routine internal development, development-only schema promotion, runtime/security preparation, backup/recovery and testing. No paid services, real orders, production launch or external entitlements approved. NIVEDGE only.

- #219/#220/#221 merged; concurrency defaults to serial, keyboard/reflow and main browser trigger verified. #222 exact migration 20261125082233_development_broker_storage applied to pnnnujpxugsuiqmcatcz only, SHA256 46a56c403a20e3122509f71fe550aaf5cf8bbc0a42b3ed9b79611f2a5f299333. Head 1f0e9daca120018dc1cb4d07c02833ef0464d23a CI 45576124149, preview 45576124204, local browser 45576124251 passed. Merged 7f8ae1b7665ed9bb73448b1317fd8e0685a195b5. Fresh migration install verified 60 rollback SQL assertions and 17 disposable restricted-role checks. No runtime grants or active connections.
- #223 active/retired key-version lifecycle, nonextractable per-use keys, material clearing and separate disconnect rights. Head 0149ec037e7d7cac990b87bfed77469f20d5d962 CI 45576045531, preview 45576045433, browser 45576045446 passed; merged 7c874279dde72a7f6677ce666ff1bf848801bbf2. No hosted KMS.
- #224 real isolated Supabase Auth/MFA, owner/signed recent TOTP session verification, actual state issue/replay denial, encryption-key resolver, encrypted credential DB write/read, synthetic read-only transport through normalization and actual revision-bound capture, storage digest, revocation, disconnect and complete cleanup. Head eedc45c4d77d8205944be93aab065d0133ea2015 CI 45606473725, preview 45606473824, browser 45606473829 passed; explicit log confirms integrated service and fixture removal. Merged 89548c8deb134d30157b7a33ef74219412df9afe. The loopback adapter is privileged test-only; do not claim a deployed restricted runtime or real provider access.
- #225 mandatory revision (no unguarded TypeScript capture path), exact read-only receipt recovery after ambiguous write, current rights/owner/connection/account/revision/ciphertext and JSONB digest binding, never repeats mutation. Head 5c88924a9779f46d512c35b76e7d5bf901da48bc CI 45606771712, preview 45606771076, browser 45606771516 passed; merged d3b962d17c3b0cbd7eaed1427070d3bced167a35. #228 actual committed SQL response-loss integration head 55fe4c374cc80a37048ca0aefaab530c2059cbe3 pending at observation.
- #226 actual abrupt SIGKILL after SQLite reservation, online backup/restore with integrity check and exact recovered state; no duplicate reservation, synthetic reconciliation. Head 712c9ec7eef2918e17ec976e9601507bfdb72992 CI 45606993344 and preview 45606993113 passed; explicit crash/restore log; merged 255e52c92fa4b86be5dc2b966a5450710385b5b6. This is fixture backup acceptance, not hosted disaster recovery.
- Deployment blocker: exact main 7c874279 CI and browser passed, but stable development run 45606138679 failed twice (first healthz, then options missing nosniff); health body and upload succeeded. #227 explicit Worker-first application routing and bounded full probe recheck, no weakened assertions, head 67c31103fb835c30388340cb87a01b4eb8918032 pending. Root cause unconfirmed; do not claim latest stable deployment accepted.
- Independent hosted NIVEDGE Development inspection: 25 product tables, 0 missing RLS, 0 users/sessions/connections/credentials/approvals/captures/states, 0 unexpected broker table grants to anon/authenticated/service_role. Security advisor 5 intentional no-policy INFO entries on private deny-default tables, no WARN/ERROR.
- Merged maturity 1075/1600 = 67.1875%; 32.8125% remaining; 0/16 launch acceptance. No additional credit for unmounted or external-dependent work.

Next internal acceptance: verify #227/#228 and latest combined main; implement restricted non-login runtime role/function ownership and exact SQL receipt boundary (no broad table access), actual server key/DB secret integration within free development infrastructure, bounded maintenance/expiry, durable server execution/reconciliation with synthetic-only mode, hosted backup/restore acceptance and operational readiness. Separate external approval register: broker/API rights, market-data licensing, legal model, regulatory/performance claims, and production acceptance. No PlaceAI changes.

## November 25 batch 13 — earlier durable offline recovery and verified evidence release

- #215 exact main a05394ec0b77b3f4e1e2c100cdf0c216b625b5e5 CI 45567953942 and stable development 45567953817 passed.
- #216 initial disposable role test failed with permission to SET ROLE; corrected by granting only the disposable rehearsal connection temporary SET membership inside the rollback transaction. Exact head 04c16728f1b56b0d4b4a94ab4012bb185289476a CI 45568153649, preview 45568153749, local SQL/browser 45568153963 passed. Logs explicitly record 17 privilege/owner/session/revision/replay assertions, role/table rollback and browser completion. Merged f37cb4366d6d8af7717b682f26b477fe7689dcfa. Final non-superuser owner, JWT verification and actual runtime role/KMS remain unapproved.
- #217 exact head da6d63f1561ecba3939fa96ffb5721cb38c53001 CI 45568000258, preview 45568000233 and local browser 45568000373 passed. Logs confirm actual authorized manifest download and withdrawal denial, with independent hash reproduction. Merged bbbc143dbb26624cd7a5448b16dfd2b0121da654.
- #201 prior documentation merged 0f149e677aac8ebed2d2e5f2e870d078d7c6261f; exact combined main CI 45570010382 and stable development 45570010384 passed, stable probe logs explicitly confirm 12 checks including anonymous publication evidence denial. This is the latest confirmed stable release at observation.
- #218 replaces direct Map dependency with injected owner/revision CAS store (memory default); test-only local SQLite fixture store and separate Node process steps exercise two concurrent reservation contenders (one success/one conflict), recovery after process exit, synthetic fill reconciliation, stale revision and owner isolation. Exact head a787a06db6a38a0d6cc2079d751f2889fb569714 CI 45570151670 passed with explicit durable process restart/concurrent reservation log; preview 45570151621 passed; browser 45570151624 pending at observation. No production persistence or actual broker orders.
- #219 unmounted approved quote worker accepts opt-in concurrency 1–3, serial default, preserves input result order/one job visit, retains exact write receipt behavior, denies banned accounts; explicit cookie-free GET and string-only credential validation. Exact head 93a5453e47e9f24140cc17a258a2efec08ce4d1e CI 45570283109, preview 45570283122, browser 45570283206 pending. No actual provider calls or licensing; concurrency does not implement provider rate limits.
- #220 adds relevant main-push isolated product browser trigger, real Tab/Space/Enter selection and calculator activation, 320/768/1024 viewport reflow, retains prior local privilege/identity tests. Head 9fb6bb971580fe3ca35e17a35dfea2216de737b5 CI 45570373001, preview 45570372945, browser 45570372924 pending. Not full WCAG or screen reader acceptance.
- Merged-source maturity remains 1075/1600 = 67.1875% (32.8125% remaining): merged #216/#217 strengthen existing milestones, pending PRs excluded. Launch acceptance 0/16. No actual broker orders, production activation, promoted broker schemas or PlaceAI changes.

Next: verify exact pending heads and merge only after success; preserve main-push workflow and combined browser assertions. Owner gates: explicitly approved broker-schema promotion and secure runtime/KMS; licensed provider/market data and real read-only approval; qualified counsel operating-model sign-off; designated isolated production infrastructure. See issues #6/#7/#8/#16. No secrets in chat, no real trading activation.

## November 25 batch 12 — earlier confirmed-order rehearsal and evidence controls

- #213 combined main c12278c84502aa39ffcf536a4dbe38f58ec11b83 CI 45565622133 and stable development 45565622146 passed.
- #214 exact head 23efeedd298090976f203a486fafc2af56b136e0 CI 45565472304, preview 45565472389, browser 45565472301 all passed. Merged 25bd9ab57399afcb21cb429d9c4a171df09761d0; exact main CI 45567355786 and stable development 45567356024 passed. Integrated encrypted read-to-capture pipeline remains unmounted; drafts remain rolled back.
- #215 integrated offline in-memory fixture execution service: consumes existing domain confirmation, validates four safety permits, reconstructs canonical command and transport plan (never executes it), reserves one dispatch, applies synthetic acknowledgement or timeout, reconciles missing/conflicting/partial/filled/cancelled observations, denies duplicate dispatch, cross-owner and stale revision. Exact head 4d5a922340bc3f5e64c385533d22d44d249448a0 CI 45567504200, preview 45567504138, browser 45567504151 passed. Merged a05394ec0b77b3f4e1e2c100cdf0c216b625b5e5; combined main CI 45567953942 and stable development 45567953817 pending at observation. No actual transport, real confirmation, persistent runtime or broker fills. PR-009 25→50.
- #216 disposable private capture runtime proof: rollback draft 010, NOLOGIN restricted local role with private session/AAL2-bound function only, no direct inner write or ciphertext/table rights. Test installs exact drafts 007/008/009/010 in disposable local stack, schedules 17 privilege/session/revision/replay assertions and checks cleanup. Exact head ab658658592dc3b5bbe07f88a3c9259694d158b3 CI 45567724318 and preview 45567724337 passed, actual SQL/browser 45567724275 pending. Security-definer wrapper uses local owner and explicit auth.uid/session binding; final design requires a reviewed non-superuser owner, fresh JWT verification and runtime role provisioning. No hosted role grants.
- #217 private reviewed publication audit manifest and offline hash verifier, fresh authenticated/RLS-filtered attachment download, no-store and limited exact projection (opaque application reference required for existing hash). Tests check independent hash, tampering, unauthenticated denial, and withdrawal denial. Stable anonymous probe expanded to 12 checks. Latest head da6d63f1561ecba3939fa96ffb5721cb38c53001; CI/preview/browser pending. No new broker-derived or regulatory evidence.
- Merged-source maturity 1075/1600 = 67.1875% (32.8125% remaining), +1.5625 points. No credit for open PRs; launch acceptance 0/16. No real broker calls, production activity, or PlaceAI changes.

Next: verify #216/#217 actual local runs, correct failures if present and merge only exact passing heads; verify stable 12 checks after #217. Reconcile docs branch and record final statuses. Continue with durable execution runtime design and provider/data/counsel approval gates; do not activate production or promote broker drafts without explicit approval.

## November 25 batch 11 — earlier verified reviewer lifecycle and bound broker capture

- #211 combined main f14b7cf7de629440347de64e399540e615429524 CI 45561302568 and stable development 45561302518 passed.
- #212 exact head 9af4ea02db7daa39f1813e650c89a4f907ddd03f CI 45561353531, preview 45561353591 and isolated browser 45561353607 all passed; merged 5feb94767e03ea0ef6a4274cb7915dbc50b13822. Main stable 45565214242 passed; combined main CI 45565214273 still in progress at observation. Encrypted credential storage/rotation/disconnect remains unmounted and unpromoted.
- #213 first actual browser run 45561271128 passed real local TOTP and reviewer approval but timed out on nested select locator in publication creation. Fixed selector; exact head 0cdcaae91d41ed445f647dceea6ef49ab64fcea2 CI 45565235257, preview 45565235229 and browser 45565235235 passed. Browser logs explicitly record real reviewer TOTP, approval, publication, suspension and all prior journeys. Disposable stack removed. Merged c12278c84502aa39ffcf536a4dbe38f58ec11b83; latest main CI/stable not yet verified.
- #214 unmounted integrated private capture orchestration: resolves encrypted synthetic credential, checks approval/revision around fixed read-only GETs, normalizes and verifies capture, then calls revision-bound SQL receipt boundary. Added draft 009 wrapping drafts 007/008 under connection/credential locks and checking expiry again after nested write. Exact combined rollback-only 13 SQL assertions passed (missing credential, wrong owner/account/revision, replay, rotation, revoked approval, expiry, disable, row count and client execution denial). All temporary tables/functions absent afterwards; zero auth users and sessions. Test source retained, latest head 23efeedd298090976f203a486fafc2af56b136e0 CI/preview/browser pending. Existing standalone unguarded write remains fixture-only; eventual promotion needs a reviewed role/privilege design eliminating direct unguarded runtime invocation (security-invoker wrapper alone cannot enforce this), connection/approval registry binding and KMS.
- Merged-source planning maturity remains 1050/1600 = 65.625% (34.375% remaining); new verified work strengthens existing 50/75 milestones, not a higher evidenced milestone. 0/16 launch acceptance. Ten-point target not achieved. No actual broker requests, licensed feed, production changes or PlaceAI resources.

Next: verify #214 exact combined workflow and merge only after all pass; ensure latest combined stable deployment passes. Close remaining engineering gaps with isolated test data, then obtain explicit approval for private schema promotion, runtime roles/KMS, provider/data rights and legal/production acceptance. Do not imply that rollback-only drafts are deployed.

## November 25 batch 10 — earlier integrated analytics, consent and private broker boundaries

- #207 merged main `d486fb8ea2446aecb6c1dd15b5a8a69f5eb9af07`: main CI 45559241014 and stable development 45559240744 passed.
- #208 exact head `afe1b79ed233267c067324a8a6a8201b2e3fb9c5`: CI 45559290110, preview 45559290145 and isolated browser 45559290157 all passed. Merged `37518cc37bfd37c53c71f7c5ea82c30e90bcea80`. Audited daily simulated outcomes displayed nonzero net and correct positive count, hidden after access revocation.
- #209 head `7b58a5ff3a43e06502e2d9856a8b6a2d6c9ecfd8`: CI 45559185124 and preview 45559185032 passed. Merged `00dfe3b2d1a3901982a7e1a58e4eeeebd1d0fe1a`; combined main CI 45560684312 and stable development 45560684329 passed. No permanent private capture schema.
- #210 preserved merged #208 browser assertions when reconciling branch. Exact combined head `10eb65ba48d1baab24c5933aef56c1c593d90956`: CI 45560731553, preview 45560731559 and browser 45560731489 all passed. Actual isolated Auth logs explicitly confirm versioned consent, re-consent, profile onboarding, mobile expert application, reviewer MFA gate and previous full paper/analytics journey, followed by local stack removal. Merged `5e70767ea33e9f378c0a85cce0e05e19bb0821ee`.
- #211 reconstructs all normalized broker order/fill rows, recomputes digest, compares reconciliation and coverage, rejects extra nested fields and changed identity, binds exact persistence parameters and fails closed on uncertain write. Exact head `9ad4d728546d74b681b0e60db0a0e7be29e3a209`: CI 45560814679, preview 45560814740 and browser 45560814720 passed; merged `f14b7cf7de629440347de64e399540e615429524`. Unmounted adapter to unpromoted draft; source authenticity remains a separate trust gate.
- #212 encrypted-only broker connection/credential lifecycle SQL draft: initial generated SQL malformed by JavaScript replacement of dollar-apostrophe, repaired and executed exact rollback test. 24 actual dedicated-development assertions passed (owner/provider isolation, expiry, optimistic revision, replacement, local erase, denial, RLS/privilege boundaries); both draft tables absent afterwards, users and sessions zero. Added unmounted credential adapter with injected non-extractable keys, no plaintext persistence, fresh rights and exact revision checks, rotation/disable handling and no automatic retries. Reconciled with #211 to head `9af4ea02db7daa39f1813e650c89a4f907ddd03f`; exact combined CI pending. No runtime role, KMS, real keys, real provider tokens or provider revocation.
- #213 actual local TOTP enrollment/verification through UI, independent expert approval, draft save/submit/publish and suspension browser test added. Head `2f15ab1c5cc2ef15ac2f3e1396d280c6b4399edd`; CI/browser/preview pending. Do not claim completed reviewer MFA approval until workflow passes.
- Merged-source planning maturity 1050/1600 = 65.625% (34.375% remaining), +1.5625 percentage points. PR-011 50→75 after actual browser re-consent. No extra credit for unpromoted broker drafts, and no credit for pending PRs. Launch acceptance remains 0/16. Ten-point target not achieved; external rights, counsel, actual broker/KMS and production acceptance still constrain maturity. No PlaceAI resources changed.

Next: finish exact combined #212 and #213 checks and integrate only passing changes; inspect real local MFA/browser logs if failure. Review draft dependency ordering, account binding, runtime least-privilege and retention before seeking promotion authorization. Continue without real broker orders, rights activation or unrelated project access.

## November 25 batch 9 — earlier closed paper acceptance

- #202 combined main `5f71346541e5d91abd2cc47379945331062f10bb`: CI 45556034987 and stable development 45556034905 passed.
- #206 exact-head CI 45556083311, preview 45556083293 and isolated browser 45556083280 passed. Merged `9efdea93e1e3c717bfb853aadfaa55e7f122e16c`; main CI 45558756376 and stable deployment 45558756477 passed including actual eleven route/security/privacy probes. Authorization store is still rollback-only draft, not deployed schema.
- #207 exact-head `9f032669fb8c9c8b4e745b6e01c0f9b67b6a6c78`: CI 45558849097, preview 45558849042, browser 45558849031 passed. Actual real local Auth desktop/mobile journey persisted a journal note across reload, denied open and close without an approved quote, used explicitly marked synthetic quote fixtures for open at INR100 and close at INR110 with quantity 2, verified 20 gross/2 simulated charges/18 net in actual downloaded audit, verified peer isolation and revocation, and removed local stack. Merged `d486fb8ea2446aecb6c1dd15b5a8a69f5eb9af07`; combined main CI 45559241014 and stable 45559240744 pending at observation. All data simulated.
- #208 private daily closed-paper outcome metrics and accessible table. Exact prior head b1aa4f97 CI 45558949116 passed; branch integrated #207 and added nonzero browser assertion plus access-revocation hiding. Latest head `afe1b79ed233267c067324a8a6a8201b2e3fb9c5`, fresh CI/preview/browser pending. No account drawdown, broker returns or predictions.
- #209 private capture persistence SQL draft: initial JSONB projection precedence failure corrected. Actual 18 rollback-only dedicated NIVEDGE development assertions passed; both draft tables absent afterwards, zero auth users and sessions. Capture receipt identity, account/owner rights, exact replay, conflicts, database storage digest, expiry/revocation, public-performance denial and client privilege boundaries tested. No promoted schema, runtime grant or actual rights. Application verification of input digest/nested content, connection registry and retention still required. Head `7b58a5ff3a43e06502e2d9856a8b6a2d6c9ecfd8`, CI 45559185124 passed, preview pending at observation.
- #210 local profile/onboarding, explicit versioned re-consent, mobile expert application and reviewer MFA gate browser tests committed. Head `2afdb063250539ee465a984a1c1c2a183a32ed11`; CI/browser pending; no reviewer approval through MFA yet.
- Merged-source planning maturity 1025/1600 = 64.0625% (35.9375% remaining), up 3.125 points. PR-010/014 moved 50→75 based on focused actual simulated browser acceptance. Unmerged #208/209/210 excluded; 0/16 launch acceptance. No real trading or PlaceAI resources.

Next: verify and merge #208/#209/#210 when exact checks pass; reconcile overlapping browser test branches without dropping assertions; durable credential storage and capture adapter review, runtime least-privilege role and promotion authorization remain required. Real provider and legal dependencies cannot be bypassed. Continue in large batches without inflating scores.

## November 25 batch 8 — earlier verified integration

- #203 combined main `89f8129aca4f21b334b7850c894201cdf0b30abc`: CI 45551997430 and stable development 45551997465 passed including all eleven stable security/privacy/route probes.
- #204 equity order/fill normalization: exact PR CI 45551941633 and preview 45551941473 passed. Merged `fe9f1fffc2027b4b39cdf21a2743c1d4d83c86b0`; combined main CI 45555587533 and stable development 45555587463 passed. No real provider calls.
- #205 account-bound private Kite read transport (official v3 user/orders docs checked), explicit current approval checks, profile identity before/after capture, bounded fixed GET paths, sanitized errors and no automatic retries. PR CI 45555708354 and preview 45555708393 passed. Merged `3d6c6d5fff611e0ddb0d58e235cd8f0588563511`. Still unmounted and fixture-only; no durable capture storage or actual entitlements.
- #202 first revised run 45552067950 diagnosed local email_provider_disabled; corrected ONLY disposable config to enable email provider with global signup disabled. Final exact-head `fd6e54df3369e39cc741abffdababcca395b7734` CI 45555614852, preview 45555614942 and actual isolated Chromium 45555615002 all passed. Logs explicitly record local password preflight and desktop/mobile discovery, comparison, fingerprint, stress, saved plan, zero-closed-record audit export, peer isolation, withdrawal, revocation and unapproved-user denial; disposable stack removed. Merged `5f71346541e5d91abd2cc47379945331062f10bb`. Reviewer decisions are fixture-seeded, not browser-tested; nonzero closed audit export, full accessibility/device acceptance and production remain pending.
- #206 private broker authorization state SQL draft and parameterized adapter: 16 actual dedicated-development rollback assertions passed; afterwards draft table and function absent, auth users and sessions zero. RLS, atomic state consume, session/owner/provider/expiry binding, revocation and client privilege denial tested. No persistent schema or credentials, runtime role/grants or migration promotion. Branch reconciled with main to head `303280453657ffd87983854dbf413108104f0724`; fresh CI pending. 
- 975/1600 = 60.9375% merged-source engineering maturity (39.0625% remaining), up 4.6875 points from 56.25%. PR-003 moved 25→50, PR-007 and PR-016 moved 50→75. All other scores unchanged; launch acceptance 0/16. Latest combined main release after #202 still requires fresh verification.

Next: finish exact-head #206 checks, review/promote only after approval of durable role/schema design; expand isolated browser rehearsal to nonzero closed simulated portfolio audit, journal and reviewer flows; implement provider-specific read authorization lifecycle and durable evidence persistence, keeping rights/KMS/legal gates separate. Never use PlaceAI resources or activate real trading.

## November 25 batch 7 — earlier continuation

- #199 exact merged main `ca6a4bc9cca79df3318dbad9473a3a19b6b1171c`: [main CI](https://github.com/Sumit413512/nivedge/actions/runs/45500683082) and [stable development](https://github.com/Sumit413512/nivedge/actions/runs/45500682994) both completed successfully, including the actual eleven stable health/route/security/private API/origin probes. The earlier missing-header defect is closed for that release.
- #200 reconciled the branch with main without discarding existing test suites; exact merged-parent head `36b5b3601153c819d03ece0384f442b200967955` [CI](https://github.com/Sumit413512/nivedge/actions/runs/45551471096) and [preview](https://github.com/Sumit413512/nivedge/actions/runs/45551471165) passed. Squash-merged `521aa324b8b4127370412ba2f37268e52816887b`. State/credential primitives are working in fixtures only; durable store, key management and real broker authorization are not activated.
- #203 exact [CI](https://github.com/Sumit413512/nivedge/actions/runs/45551759792) and [preview](https://github.com/Sumit413512/nivedge/actions/runs/45551759660) passed. Merged `89f8129aca4f21b334b7850c894201cdf0b30abc`; one exact historical quote receipt lookup can recover an uncertain write, with no automatic retry. Executed its actual SQL against dedicated development in a read-only transaction with an absent fixture ID; no quote records existed, no rights or data changed. Confirmed-match behavior is fixture-tested, not real licensed-feed acceptance. Latest combined main release and CI 45551997465/45551997430 still in progress at observation. Superseded #200 stable workflow was cancelled by newer push.
- #202 isolated Chromium journey: local Supabase with approved migrations started, disposable real Auth identities and publication fixtures created; first browser run 45551654809 timed out waiting for approved sign-in and cleaned up the local stack. Revised head `d2aa12d7fce2faf931c13d515ce8933220eae6b7` adds direct password-auth/metadata preflight, authenticated navigation marker and safe diagnostics. Full acceptance remains pending. Never count this run as a browser pass.
- #204 Kite equity order/trade evidence normalization: deterministic identity/day binding, exact duplicate suppression, quantity reconciliation, missing coverage, source fingerprint and private field minimization. Only fixture code, no broker transport or data rights. Head `e76de173ff8adf23ec3f058f123e1e1921ad45af`, CI and preview pending at observation.
- Merged-source maturity estimate: 900/1600 = 56.25% (43.75% remaining), +1.5625 points from previous batch. Do not adjust the rubric merely to achieve ten points. Launch acceptance 0/16.

Next: inspect latest #202 login preflight and browser diagnostics, repair and rerun until actual desktop/mobile journey passes; verify #204 exact-head CI/preview and merge only after success; verify combined main deployment and stable security gates; retain distinct real broker/market data approvals, durable credential storage, and production/legal acceptance. No PlaceAI project, credentials, production changes, or actual broker orders.

## November 25 batch 6 — earlier integrated source and verification

- Latest observed main: `ca6a4bc9cca79df3318dbad9473a3a19b6b1171c` (#199). #193–#199 are merged; all passed exact-head PR CI and Cloudflare preview before merge. NIVEDGE's Vercel project has no linked Git repository or production target; main's release workflow targets the existing Cloudflare development Worker only.
- #196 Stress Lab: corrected test runner, CI 45498972980 and preview 45498973055 passed. #197 reviewed opportunity comparison: CI 45499176686 and preview 45499176386 passed. #198 reviewed publication Evidence Passport, bounded author discovery and comparison, owner-only closed paper metric audit/export: CI 45500058845 and preview 45500058577 passed.
- Main `d76ce8234e26fd3064a8a6b8082e7e9323f7a870`: push CI 45499719454 passed. Development run 45499719301 deployed and passed health but failed newly added actual privacy/security probe: missing nosniff at /healthz. Do not report that deployment as accepted.
- #199 implements the final HTTP response policy through the OpenNext custom Worker entrypoint. CI 45500294603 passed. Actual immutable preview 45500294528 passed all six health/public route security probes, including nosniff and frame protection. Merged main push CI 45500683082 and development run 45500682994 were in progress at observation; all eleven stable privacy/route checks must pass before stable release acceptance.
- Dedicated development database rollback-only multi-author acceptance: 11 assertions passed across distinct identities with the same display name, publication counts, comparison selection, unpublished/unauthorized content denial, withdrawal/suspension, surviving unrelated publication, and anonymous denial. Post-test counts of users, expert applications, decisions, drafts and publications all zero. No schema or credentials modified.
- #200 isolated broker authorization state and read-only credential encryption primitives: new source and fixtures committed; atomic durable store, provider-specific authorization/refresh/revoke, KMS and real provider approval remain outstanding. No real tokens or provider calls. Latest head `74d935448fa984de20ca8926e368cc601d58d724`; exact-head CI pending.
- Updated MVP maturity rubric in [traceability matrix](06_REQUIREMENTS_TRACEABILITY_MATRIX.md): 875/1600 = 54.7% merged-source maturity, 45.3% remaining, +6.25 percentage points from 48.4%. This does not count unmerged source, production or full browser acceptance. Launch acceptance remains 0/16.

Next batch: verify combined stable run and repair any failed probe before claiming stable acceptance; complete #200 exact-head CI/merge checks; execute isolated authenticated browser flows for author discovery, comparison, Stress Lab and paper audit; move toward broker read evidence/reconciliation only within approved fixture scope. Target roughly ten percentage points per continuation, without changing the maturity rubric to meet the target. External rights, production authorization, legal sign-off and actual broker credentials remain separate gates. Do not touch PlaceAI.

## November 25 continuation — earlier source checkpoint

Main was read directly from GitHub and resolves to [`1d9a9fccc38586c7f3a2fac8b3dbfe8a71399b71`](https://github.com/Sumit413512/nivedge/commit/1d9a9fccc38586c7f3a2fac8b3dbfe8a71399b71), merged PR [#192](https://github.com/Sumit413512/nivedge/pull/192), 2026-11-22 UTC. This supersedes earlier source checkpoints below. The exact-main push deployment and health records were subsequently recovered and passed; fresh authenticated runtime acceptance remains pending.

### Merged implementation since the previous checkpoint

- #176: refreshed development baseline and security dependency patch; recorded restoration of the dedicated database and 14 migration receipts at that time.
- #177–181: development authenticator/session controls, test-document consent, onboarding, password change, expert applications and reviewer decisions/suspension; owner approval of the 16 MVP requirements is not release acceptance.
- #185–186: development opportunity drafting, review, publication, withdrawal and following reviewed immutable publication terms into saved paper plans; withdrawal/suspension stops new saves.
- #187 and #192: reviewed read-only Kite mapping/quote adapter and bounded private batch, checking licensed approval and exact plan scope before provider resolution and again at ingestion. PR #192 records 15 rollback-only database assertions. No runtime producer, credentials, real provider access, scheduled polling or live broker orders activated.
- #188: Learn hub and three educational guides; hostname-gated publisher record and restricted crawler inventory for AdSense review, with no ad scripts. Publisher approval and ad activation are separate.
- #189–191: customer registration, confirmed-email code sign-in, protected account, isolated Auth/SMTP and browser tests. Hosted customer signup is still disabled; the isolated rehearsal does not constitute production email delivery or customer acceptance.

### Exact observed CI evidence

- #192 head `a3a408a992d0f7bf9b5fa4dfcff58fcaba20da37`: [CI](https://github.com/Sumit413512/nivedge/actions/runs/45067827905) verify job passed, including application/tooling high-critical vulnerability gates, market-data tests, TypeScript, build and runtime smoke. Auth lifecycle job succeeded with its substantive tests intentionally skipped because this change did not touch Auth. [Preview](https://github.com/Sumit413512/nivedge/actions/runs/45067827910) actually built, deployed and health-probed the Worker.
- #191 head `83e3e4efb4a2461f8ba3f37b42ada6fc34d9a4f7`: [CI](https://github.com/Sumit413512/nivedge/actions/runs/45065256071) verify passed; the actual isolated Auth/Mailpit setup, OTP/session lifecycle and Chromium registration/sign-in steps all passed, including cleanup. [Preview](https://github.com/Sumit413512/nivedge/actions/runs/45065256090) actually deployed and health-probed.
- Exact main `1d9a9fccc38586c7f3a2fac8b3dbfe8a71399b71`: [push CI](https://github.com/Sumit413512/nivedge/actions/runs/45068096906) and [stable development deployment](https://github.com/Sumit413512/nivedge/actions/runs/45068096894) passed; actual build, deployment, route enablement, and health steps succeeded. Fresh direct stable browser/API acceptance remains outstanding.
- Database restoration above is historical; the fresh November 25 database checks below supersede the older inventory.

### Fresh November 25 database and workflow acceptance

- Dedicated NIVEDGE Development was observed ACTIVE_HEALTHY. Its 17 migration receipts include the expert onboarding, opportunity publication and publication-to-paper migrations from #181, #185 and #186.
- Supabase security advisor: zero findings. Performance advisor: five INFO unused-index findings; no index changes made on an empty development workload.
- Catalog verification: all 20 public/private product tables have RLS enabled, all nine private tables deny SELECT to anon/authenticated, and private ingestion and core actor-parameter mutation functions deny EXECUTE to anon/authenticated.
- Re-executed the exact main versions of `supabase/tests/development_expert_onboarding.sql`, `development_opportunity_publication.sql` and `development_publication_paper_follow.sql` against the dedicated database. All three returned their success marker after rollback.
- Extended the publication-to-paper rehearsal with a second independently published opportunity, granted-peer detail/portfolio isolation, no invented portfolio marks, suspension blocking new saves and preserving existing history. Executed the extended SQL against the same database: PASS, rollback complete.
- Post-rehearsal counts were zero across Auth users, applications, decisions, drafts, publications, sources, grants, paper records, receipts, audits, feed approvals, quotes, fills and ledger (14 counts). No persistent fixtures, migrations or credentials changed.
- #193 prior head `b35504dd` CI and preview passed. #194 exact-head CI and preview passed; private quote batch hardening remains unmerged and inactive. #195 exact-head CI and preview passed; stable release privacy probes require merge and actual stable deployment execution. #196 first CI failed at the incompatible TypeScript test import; corrected head `8366d84e` passed the product-shell regression step, with full CI and preview still pending at observation. #197 adds private reviewed opportunity comparison with complete-selection validation, factual fields only, and no performance scores; CI pending.
- Earlier direct stable health/site/portfolio probes were blocked by DNS in the chat environment; recorded main deployment health passed independently through GitHub. Fresh authenticated browser acceptance remains pending.
- Existing automatic-exit rehearsal executed against dedicated development: 150 scenario and four client/snapshot assertions passed, all disposable fixtures rolled back. No real provider data or live orders used.
- Planning maturity rubric proposed in #196: merged implementation 775/1600 = 48.4% maturity (51.6% remaining); launch acceptance 0/16. Proposed Stress Lab raises maturity to 50% after merge and verification. #197 extends PR-006 without claiming complete discovery/compare acceptance.

### Next execution sequence (development-first)

1. Review and integrate independently tested open PRs after the release boundary is approved; run actual stable development privacy probes from #195 and authenticated browser checks. Exact-main push CI/deployment and dedicated database catalog/advisor checks are recorded above.
2. Complete development HTTP/browser acceptance for the expert-to-paper journey and quote-driven simulated lifecycle. The database-layer expert, publication, withdrawal, suspension, saved-plan and granted-peer portfolio isolation rehearsals now pass. Do not repeat those unless regression or release verification requires it.
3. Review the private quote batch for concurrency, replay, authorization revocation and worker failure boundaries before designing any bounded development invocation. Keep the adapter unmounted and use deterministic fixtures until rights, credentials and provider approval are actually confirmed.
4. Prepare production customer Auth acceptance (isolated production-designated backend, canonical host, Turnstile, custom SMTP, consent/legal copy and session/security checks), but do not switch on hosted signup without explicit acceptance.
5. Track external gates: [#6 legal operating model](https://github.com/Sumit413512/nivedge/issues/6), [#7 broker/data and deployment access](https://github.com/Sumit413512/nivedge/issues/7), [#8 protected main](https://github.com/Sumit413512/nivedge/issues/8), [#16 production backend designation and isolation](https://github.com/Sumit413512/nivedge/issues/16). All four were observed open. Ads require separate review/approval. Do not infer permissions or enable live trading.

No production changes, credential changes, or migrations were made during this checkpoint reconciliation. Database fixture exercises were rollback-only.

---

## Historical checkpoint (November 20 and earlier)

## Current verified baseline

- On November 20, GitHub main still pointed to PR #172 at `41029508ee4918cd048c0c1784698fa70a45c275`. Its [main CI](https://github.com/Sumit413512/nivedge/actions/runs/39912616223) and [development deployment](https://github.com/Sumit413512/nivedge/actions/runs/39912616215) passed on October 23.
- A fresh development health probe returned HTTP 200. The anonymous portfolio API returned HTTP 401 with private, no-store caching.
- The dedicated NIVEDGE development database was paused and was restored to ACTIVE_HEALTHY on November 20.
- PR #172 completed automatic private detail and portfolio refresh, valuation expiry and access-denial clearing for the development paper workflow. See [verification scope](../09-testing/19_DEVELOPMENT_READ_REFRESH_2026-10-23.md).
- [Launch acceptance](06_REQUIREMENTS_TRACEABILITY_MATRIX.md) now records the existing evidence and the remaining checks for each of the 16 product requirements. Public identity and consent, approved publication, licensed real data, and broker integration remain open.

Older release notes below describe the evidence and pending work at each historical checkpoint.

## October 23 handoff and earlier release history

Active batch: [automatic private screen updates and quote aging](../09-testing/19_DEVELOPMENT_READ_REFRESH_2026-10-23.md). Local tests/browser acceptance passed; exact release verification belongs on its PR/handoff. Preceding PR #171 is fully released at `826972969ebd1662727a1d37134bb56a14f919e3`. Its ingestion/exit/portfolio migrations are complete with fourteen receipts. No real feed/producer is connected. Earlier active-release wording below is historical.

Active batch: [development ingestion/automatic exits/portfolio](../04-architecture/DEVELOPMENT_PAPER_INGESTION_PORTFOLIO_V0_1.md). Two forward migrations are retained in Development (14 receipts). See [current acceptance](../09-testing/18_DEVELOPMENT_INGESTION_PORTFOLIO_2026-10-21.md). Exact release CI/deployment/acceptance evidence belongs on the PR/handoff. Real provider transport/continuous delivery remains disconnected; never manufacture entitlements or prices. The preceding durable lifecycle release is PR #170 at `ca1c1537cbdcb4e3f530b3da5f7a289d28b828cf`. Older paragraphs below retain historical scope.

The current source extends the development workspace with durable preparation, simulated opening, manual closing, immutable protected quote/fill evidence and an atomic P&L ledger. See [architecture](../04-architecture/DEVELOPMENT_PAPER_POSITIONS_V0_1.md) and [acceptance scope](../09-testing/17_DEVELOPMENT_PAPER_POSITIONS_2026-10-21.md). Forty database assertions, 61 local lifecycle HTTP assertions, domain-calculator parity, six post-restart checks and local browser/accounting verification passed. Exact release CI/deployment evidence is recorded on this change's pull request and continuation handoff. No real feed, broker execution or production route is activated. Automatic exits, fresh portfolio marks/totals and reviewed real-data ingestion remain unfinished.

PR #168 is merged, deployed and verified at `b1f43993a87e66db29bad2c0ee5b1e733971e172`. [Main CI](https://github.com/Sumit413512/nivedge/actions/runs/39432440322) and [Development](https://github.com/Sumit413512/nivedge/actions/runs/39432440296) passed, including actual deploy/health steps. Approved development accounts can browse bounded private history, review saved setup details, append notes and confirm cancellation/expiry at `/development/paper`. See [implementation and released acceptance](../09-testing/16_DEVELOPMENT_PAPER_WORKSPACE_2026-10-20.md).

Validation: 92 local CI checks, 39 history contract/cursor assertions, 14 live rollback-only SQL assertions, 41 local and 41 deployed history HTTP assertions, 83 deployed paper API regressions and 53 deployed Auth/profile regressions. Local phone/tablet/desktop and keyboard checks passed. Deployed browser sign-in/navigation/note/cancel/reload passed without console warnings/errors. Browser network-failure injection was not performed.

Dedicated NIVEDGE Development is `pnnnujpxugsuiqmcatcz`, with 11 retained migration receipts. All disposable sessions were globally signed out and fixture data/private files removed; final user/profile/grant/record/receipt/audit/source counts were zero. Security advisor: zero findings; performance: one informational existing unused FK index retained. Production password security remains separately required. PlaceAI `cnpsvfpcxbrygynihlxs` is forbidden.

This workspace batch is 100% complete, 0% remaining; this is not a whole-product percentage. Gate 4 remains open. Next unfinished work is durable full paper lifecycle/accounting with approved market-data provenance, approved source/publication and paper-creation integration, portfolio/onboarding and production acceptance. Existing domain contracts must be reused. Do not repeat released migration or Auth work, expose rehearsal sources as real data, or activate broker execution.

The following PR #164–#167 source-stage paragraphs are retained as history; pending release wording in them has been superseded by the verified release above.

PRs #164 and #165 are merged and deployed. Verified main is `533d52bc2b82dc48dbe47b4500061864ecd242d0`: [main CI #509](https://github.com/Sumit413512/nivedge/actions/runs/39377590032) and [Development #94](https://github.com/Sumit413512/nivedge/actions/runs/39377590004) passed. M001 migration promotion, generated types/compatibility and controlled development sign-in/profile API acceptance are complete. The deployed HTTPS suite passed 53 assertions; browser sign-in/save/sign-out passed. Disposable accounts were removed. See [Auth/API verification](../09-testing/15_DEVELOPMENT_AUTH_API_2026-10-20.md).

PR #166 released the [versioned paper storage codec](../04-architecture/PAPER_STORAGE_CODEC_V0_1.md), with70 focused assertions and90 local checks. Verified main is `b1491e631edc7a7a4385088229facfcd02fe92c6`; PR/main CI, preview/development deployments, cleanup and direct site probes passed.

The active source batch implements [durable development paper plans/journal](../04-architecture/DEVELOPMENT_PAPER_STORAGE_V0_1.md): five private RLS tables, expiring database access grants, immutable source versions, constrained atomic writes with receipts/audit and a development-only API. Real database48 assertions plus strict-boolean supplemental check passed; local API/schema62 assertions, real HTTP83 assertions, Auth/profile52 regressions and six checks after process restart passed. Full CI/deployment/deployed HTTP acceptance remain release requirements at this source checkpoint. Production, full position/fill lifecycle and mounted Paper Trades controls remain gated. Schema security findings are resolved; the Free-project leaked-password-protection Auth warning remains a production requirement.

All sections below retain earlier batch history. Their older baseline commits and completed next-step suggestions do not override this latest release record.

## Earlier verified merged baseline

- Released baseline before this batch: `a02182fc4744c86136a260627342c811ce2a61cf` (PR #162). PR #162 main CI #502 and Development #91 passed; stable health/routes passed.
- Previous application baseline: `51ce8685fe76eebfa8c459e0cdf2dacd1531021a` (PR #161).
- [Main CI #500](https://github.com/Sumit413512/nivedge/actions/runs/39257774471) succeeded, including quote request/policy isolation regressions, audits, TypeScript, production build and runtime smoke.
- [Cloudflare Development #90](https://github.com/Sumit413512/nivedge/actions/runs/39257774530) succeeded, including tooling audit, Worker build/deploy, stable route enablement and health verification.
- [PR #161 close-event cleanup](https://github.com/Sumit413512/nivedge/actions/runs/39257774729) succeeded using Wrangler `4.151.0`.
- A separate stable-site probe returned HTTP 200 and the expected `nivedge-web` JSON at `/healthz`. Homepage, `/options`, `/trader`, `/paper-trades` and `/security` returned HTTP 200 with the checked `DENY`/`nosniff` headers. This is route/health verification, not new interactive browser QA or production-launch acceptance.
- PR #145 already implemented explicit provider registry selection and single-read orchestration. Do not rebuild the chat-only design.
- PRs #146–#148 patched application dependencies and established permanent high/critical application dependency audit gates.
- PR #149 exact-pinned OpenNext `1.20.6` and Wrangler `4.151.0`; the committed application graph remained unchanged.

## Completed security batch — PR #152

The security batch is merged and verified on the exact main commit above.

The separately installed Cloudflare tools now receive their own fail-closed audit before preparation/build in CI, previews, development deployments and manual Cloudflare builds.

- Read exact tool versions from the reviewed `cloudflare:prepare` command.
- Copy the application manifest and committed lockfile into a temporary directory so resolution retains the application's exact dependency constraints.
- Remove lifecycle scripts from the temporary manifest.
- Resolve the combined application/tooling graph using lockfile-only installation with scripts disabled and all dependency types included.
- Verify that resolution actually locked the reviewed tool versions.
- Run the full graph vulnerability audit at the high/critical threshold.
- Reject command failures, timeouts, abnormal termination, invalid reports, missing vulnerability counts and any high/critical findings.
- Always remove the temporary graph; never edit the application manifest, lockfile or installed dependencies.
- Keep preview cleanup on the same reviewed Wrangler version; the older cleanup-only pin was corrected.
- Exercise success, vulnerability findings, malformed reports, resolver failures, timeouts, graph drift, cleanup and application-file preservation in deterministic tests.

The gate audits a newly resolved temporary graph. Tooling transitive dependencies remain unlocked between audit and the existing no-save preparation, so this does not claim reproducible or byte-identical tooling installations.

## Security-batch verification

All 83 local CI regression/guard checks passed. Final real tooling and full/production application audits passed with zero vulnerabilities. Exact PR-head CI and Cloudflare preview deployment/health also passed before merge.

Local Next.js compilation and TypeScript completed, but Windows denied a prerender output-directory creation. The canonical Linux CI production build and runtime smoke passed on both the exact PR head and merged main commit. Generated local build edits were discarded.

## Completed CI/handoff batch — PR #153

The missing development-workflow guard is now part of GitHub CI. README/status/index/roadmap point to the current verified checkpoint, and the older PR #105 implementation record is explicitly historical. Full PR/main CI, preview/development deployment, cleanup and stable health/route checks passed.

## Completed navigation batch — PR #154

PR #154 is merged and verified. All six quick actions focused their named sections at both 390 by 844 and 1440 by 900 on the deployed main build (12 destination checks). Tab from the paper section advanced to the following How We Check link rather than returning to the action bar. The browser warning/error log was empty. The actual browser reduced-motion preference was active during the tested walkthrough.

Live browser QA reproduced a keyboard-navigation defect: activating Paper Trade scrolls to the form while focus remains on the action-bar button. The next Tab focuses Paper positions in the action bar and scrolls the user back away from the form.

- Make the five section destinations programmatically focusable without adding them to the normal Tab order.
- Move focus to the selected destination without a second automatic scroll, then preserve the existing section-scroll offset.
- Respect the existing reduced-motion preference instead of forcing smooth scrolling.
- Preserve disabled paper controls, unavailable market data and all execution/persistence boundaries.

Full PR/main CI, preview/development deployment, cleanup, stable health/routes and direct keyboard regression checks passed. See [the regression procedure](../09-testing/10_TRADER_SECTION_NAVIGATION_QA.md).

## Completed integrity batch — PR #155

Branch: `fix/options-underlying-isolation`

The Options UI previously cleared spot, expiry and rows when changing the selected underlying but retained the old snapshot's VIX, PCR, Max Pain, ATM IV, source and timestamp. A populated test-only NIFTY fixture reproduced the leak when selecting BANKNIFTY. The production feed remains disconnected, so this is a latent data-integrity repair, not activation of market data.

- Use a small pure workspace-selection module with type-only dependencies on the broader read model.
- An exact underlying match preserves the original snapshot and its reviewed metrics/provenance.
- An unmatched selection clears every snapshot value and source/timestamp, returns an empty chain and marks selected-chain market data unavailable.
- Preserve independent broker state and the source model; switching back recovers the unchanged matching snapshot.
- Reject unsupported or non-canonical selections. Do not fetch, retry, generate data or infer another provider.
- Reuse the disconnected snapshot constructor for the production empty model.
- Run behavioral regression tests for all six cross-underlying combinations, matching/restored snapshots, provenance clearing, broker-state preservation and invalid selections in local verification and CI.

All 85 local CI checks passed. Exact PR-head and merged-main CI, preview/development deployment and close-event cleanup passed. Direct stable health/routes/security headers passed. Keyboard switching across all three underlyings passed at 390 by 844 and 1440 by 900 (six checks): the selected heading updated, all metrics stayed unavailable, rows stayed empty and no page overflow appeared. Browser warning/error logs were empty. Populated-data behavior is verified by test-only regression fixtures; the live feed remains disconnected.

## Completed table accessibility batch — PR #156

Branch: `fix/options-table-accessibility`

The existing visual Calls/Puts legend is hidden from assistive technology. Repeated OI, IV, Delta and LTP column names therefore do not identify which side of the chain they describe. The table also lacks an accessible name tied to the selected underlying.

- Name the table for its selected underlying.
- Give each column a unique Call/Put name and expand abbreviated metrics for assistive technology while preserving familiar visible labels.
- Retain native table semantics, column scopes, row headers and layout.
- Trace to the screen-reader naming requirement in [the product test strategy](../09-testing/07_PRODUCT_TEST_STRATEGY_V0_1.md#7-accessibilityresponsive).
- Verify rendered table/header names and underlying switching at mobile and desktop sizes using [the QA procedure](../09-testing/11_OPTIONS_TABLE_ACCESSIBILITY_QA.md).

All 85 local checks, exact-head/main CI, preview/development deployment and cleanup passed. The deployed accessibility tree exposes the named table and all 15 explicit column names. Six keyboard selection cases at mobile and desktop sizes passed; no page overflow or browser warnings/errors appeared. Direct stable health/routes/security headers passed. This verifies rendered semantics, not full assistive-technology/device certification.

## Completed keyboard scrolling batch — PR #157

Branch: `fix/options-keyboard-scroll`

The wide table's scrolling container has no explicit keyboard tab stop or region role. The inspected browser focuses it automatically, so this batch does not claim a reproduced failure in that browser. Other browsers may require explicit focusability; [MDN's guidance](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow#accessibility) recommends a zero tabindex, region role and accessible name.

- Add a native keyboard stop and named region to the existing horizontal scroll container.
- Keep its focus outline inside the container so panel clipping cannot hide it.
- Preserve table/header semantics, native scrolling and normal Tab/Shift+Tab exit. Add no key handlers or JavaScript scroll logic.
- Verify arrow-key scrolling, forward/reverse focus order and a visible focus ring on the deployed preview, at mobile and desktop sizes.
- Follow the expanded [Options table QA procedure](../09-testing/11_OPTIONS_TABLE_ACCESSIBILITY_QA.md#keyboard-access-to-the-wide-table).

PR #157 merged as `96ed264ad03285df27fa6f0889b5ff7538463c29`. Main CI #492, Development #86 and cleanup passed before PR #158 was merged. Stable health/routes/security headers passed. Six deployed selection/viewport checks passed; mobile arrow scrolling moved 0 to 40 and back to 0. Both sizes passed forward/reverse Tab order and visible inset focus. Browser warning/error logs were empty. Viewport reset.

## Completed Paper action snapshot batch — PR #158

The resolver now copies, validates and freezes action details after the persistence/authentication gates and before repository lookup. Lookup and planning use the same snapshot. A regression reproduced Start changing to Cancel during the repository wait; Start/Close mutation, caller preservation, normalized ID and malformed-input tests pass. All 85 local checks, full PR/main CI, preview/development deployment, cleanup and direct stable health/routes/security headers passed. No mounted UI or runtime activation was introduced.

## Completed Paper service isolation batch — PR #159

Branch: `fix/paper-service-owner-scope`

The service normalized scope for receipt lookup but reread the caller-owned scope for later aggregate lookup. A regression reproduced owner/request drift during the receipt wait. Scoped prepare/cancel/expire/open/close now reuse the private normalized scope. Scoped aggregate results and replay receipt metadata/embedded aggregates must bind the requested owner and request; invalid adapter results fail before planning or writes.

Further review reproduced mutable operation details changing during receipt lookup. Each scoped mutation now captures a private deep input copy before awaiting either repository read, so fingerprinting and planning share the same values, including nested plan/fill data and assumptions. Mark reads also capture price/time/source evidence before lookup. Fingerprint format and raw input values remain unchanged.

The service tests cover all five asynchronous scope cases, ten payload-mutation cases across both waits, nested fill/plan data, mark evidence, corrupt aggregate and receipt identities, unchanged caller ownership, exact retries, missing records and single-attempt conflicts. All 85 local checks, revised-head/main CI, preview/development and cleanup passed. A route probe received Cloudflare 1042 while deployment was still running; strict direct health and all five route/header probes passed after deployment completed. No mounted UI or runtime activation was introduced.

## Completed Paper Journal isolation batch — PR #160

Branch: `fix/paper-journal-input-isolation`

A regression reproduced journal mutation ID and note details changing during receipt lookup. Append now snapshots its data-only input before either repository wait, preserving original note ID/kind/text/time and fingerprint semantics. Scoped append/read results and retry receipt metadata/embedded contexts must match the captured owner/request. Invalid adapter results fail before returning data or writing; exact retries, missing-record masking, chronology and single-attempt conflicts remain intact.

All 85 local checks, exact-head/main CI, preview/development deployment and cleanup passed. Strict direct stable health and all five route/security-header probes passed after deployment. No journal write route, persistence adapter, provider read or broker behavior was enabled.

## Completed quote request/policy batch — PR #161

Branch: `fix/market-quote-request-binding`

A provider could mutate the canonical instrument object passed to it and then return that changed instrument, bypassing the later comparison against the same object. A regression reproduced the bypass. The reader now retains its private canonical reference and gives the provider a separate flat copy. The validated freshness policy is captured before the await so caller changes cannot widen age/future-skew limits while the quote is loading.

Tests cover drift in all four instrument fields, a correct quote despite provider-local argument mutation, stale/future policy drift, invalid policy before provider access, exact cutoffs and single-read behavior. All 85 local checks, exact-head/main CI, preview/development and cleanup passed. Strict post-deployment health and five route/header checks passed. No real provider transport, feed, credentials, retries, fallback or simulated execution was enabled.

## Dedicated backend preflight — verified 2026-10-19

The user selected Sumit413512's Org. A separate NIVEDGE Development project `pnnnujpxugsuiqmcatcz` was created in the existing Free organization, region `ap-south-1` (Mumbai). It reports healthy; read-only product-schema table and migration inventories are empty, and security/performance advisor findings are empty. See [the complete preflight record](../09-testing/12_NIVEDGE_DEVELOPMENT_PREFLIGHT_2026-10-19.md).

That record describes the original empty preflight. The subsequent authorized rehearsal below temporarily created and removed M001 objects; Auth settings, application keys, runtime/deployment environment and persistence activation remain unchanged.

## Completed M001 harness and database rehearsal — 2026-10-19

Development Auth/API batch: [the 2026-10-20 acceptance record](../09-testing/15_DEVELOPMENT_AUTH_API_2026-10-20.md) describes the exact development-only gate, trusted account approval, owner-bound API, real session tests and remaining deployment/fixture cleanup checks. Local HTTP acceptance passed 52 assertions; browser sign-in/profile save passed. No global production sign-in method or paper/broker persistence is activated.

Subsequent 2026-10-20 checkpoint: [M001 development promotion](../09-testing/14_M001_DEVELOPMENT_PROMOTION_2026-10-20.md) applied the exact rehearsed migration to the dedicated database, generated types, typed all Supabase clients and passed the compile-only compatibility contract. All 39/66 database checks passed again. The development schema is now retained; the empty cleanup baseline described below is historical. Source controls allow only the reviewed migration and six inert history markers. Controlled development sign-in/API testing is next; production remains gated.

All 39 access cases now execute under actual API roles, with 49 matrix assertions and 17 additional controls. Three database cycles passed (198 assertions); two matching final-candidate setup/test/cleanup cycles prove repeatability. Review found and repaired a missing creator foreign-key index, redundant indexes and inherited service-role privileges beyond the four intended DML verbs. An initial RESTRICT cleanup dependency failure rolled back atomically; explicit policy removal corrected the cleanup order.

Final inventory matched seven RLS tables, ten policies, four triggers, sixteen indexes and exact grants. Security advisors are clean. Three informational unused-index notices on the empty candidate are accepted with foreign-key coverage rationale. Final cleanup restored zero product objects, private schema and Auth users. Six development setup/cleanup receipts remain as audit history. Source fingerprints and observed per-assertion results are committed and CI-checked; the CI check validates saved evidence rather than claiming a fresh database run.

See [the rehearsal evidence and remaining gate work](../09-testing/13_M001_DATABASE_REHEARSAL_2026-10-19.md). This batch's harness/database rehearsal is 100% complete. Source migration promotion, generated types/application compatibility and controlled development HTTP Auth/API acceptance remain; Gate 4 is still open.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI schema/data/migration artifacts. Do not apply NIVEDGE M001 or any NIVEDGE DDL, modify PlaceAI data, or point NIVEDGE runtime/Auth/persistence at that project.

Dedicated project selection/isolation preflight is now complete. Paper Trades production routes remain at `persistence_unavailable / environment_unverified` until safe rehearsal, policy/grant/advisor verification and controlled runtime activation are complete.

## Provider and market-data boundary

The merged provider registry requires exact reviewed provider identity and runtime environment selection. There is no default provider, implicit discovery, automatic fallback or retry loop.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free. Issue #7 gates an approved/licensed source, display/redistribution rights and real transport/credentials. Stop extending provider-routing abstractions until that external decision is made.

## External production dependencies

- Issue #16 — dedicated development project, M001 promotion/types and controlled development Auth/API complete; production designation/onboarding and application persistence acceptance remain.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the private repository plan.

These blockers must not be silently worked around in source code.

## Continuing boundaries and next work

Ads remain postponed. This batch does not enable real vendor transport, credentials, a populated production provider registry, broker submission, live trading, automatic paper execution, fabricated market values or production persistence.

Next: review the durable paper schema with its audit/opportunity dependencies, rehearse owner policies and atomic CAS/replay behavior in development, then implement the database adapter and controlled API/browser acceptance. Follow the migration sequence; the codec does not promote M006 or bypass earlier prerequisites. Keep unresolved integrations and production promotion gated.
