# Navigation, Page and Screen Inventory v0.1

## Navigation principles
- Public navigation answers trust questions before sales questions.
- Authenticated navigation separates Discover, Evidence, Paper and Live concepts.
- Expert tools are distinct from trader tools.
- Compliance/admin capabilities never depend on a hidden front-end route for authorization; server/database authorization is authoritative.

## Public pages
1. Home `/`
2. Verification `/verification`
3. Methodology `/methodology`
4. Security `/security`
5. Experts `/experts`
6. Expert profile `/experts/[slug]`
7. Pricing `/pricing` — publish only after commercial/legal review
8. About / product principles `/about`
9. Legal index `/legal`
10. Privacy `/legal/privacy`
11. Terms `/legal/terms`
12. Risk disclosure `/legal/risk`
13. Research/expert disclosures `/legal/research-disclosures`
14. Grievance/complaints `/legal/grievance`
15. Verification/performance methodology disclosure `/legal/verification-methodology`

## Authentication/account screens
- sign in/sign up;
- email/phone/provider verification if selected;
- password/recovery or passwordless recovery;
- consent/updated terms;
- profile;
- security/sessions;
- broker connections;
- notification preferences;
- privacy/data request controls.

## Trader application
- Discover experts.
- Expert comparison.
- Expert evidence passport.
- Opportunity list/details.
- Stress-test workspace.
- Saved/watchlist.
- Paper portfolio and paper position detail.
- Live execution review/confirmation.
- Order status / unknown-state resolution.
- Broker orders/fills history.
- Execution Reality Delta review.

## Expert workspace
- onboarding/status;
- regulatory identity;
- broker evidence sources;
- evidence coverage/import health;
- opportunity drafts;
- publish/revise/withdraw flow;
- performance/evidence view with displayability restrictions;
- disclosures/conflicts;
- complaints/tasks.

## Compliance/admin
- expert review queue;
- regulatory registration review;
- claim/evidence review;
- opportunity moderation/takedown;
- complaints/grievance cases;
- broker connector health;
- reconciliation exceptions;
- audit-event explorer;
- legal-document version management;
- capability/role management;
- incident/status controls.

## Required state variants for each transactional screen
- loading;
- empty;
- partial data;
- permission denied;
- session expired;
- stale data;
- provider unavailable;
- recoverable error/retry;
- irreversible/high-risk confirmation;
- success only after authoritative acknowledgement.

## Responsive design references
- mobile: 390 CSS px design reference;
- tablet: 768 CSS px;
- desktop: 1440 CSS px;
- wide: 1728 CSS px.
These are QA frames, not rigid breakpoints.

## Accessibility annotations
Every Figma-ready screen specification must identify main landmark, heading order, keyboard sequence, focus restoration after dialogs/routes, accessible names for controls, chart/text equivalents and error announcement behavior.