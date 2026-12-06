# Provider Qualification Evidence — 2026-12-06

Status: **IN PROGRESS / NO PROVIDER SELECTED**
Gate: issue #7
Scope: Indian public market-data rights and user-scoped production broker onboarding.

This record separates provider availability from NIVEDGE production authorization. Retail/personal API access, trial credentials or a sales acknowledgement do not grant multi-user display/redistribution, simulation usage, partner-broker approval or live-execution authority.

## 1. TrueData — public Indian market-data candidate

### Latest provider response

TrueData replied from its support channel and asked NIVEDGE to complete the Market Data API requirement/signup form so its API team can evaluate the use case, pricing and suitable solution.

### Current official form fields

The current TrueData Market Data API form asks for:
- name;
- verified email and phone;
- company name;
- entity type;
- website;
- address;
- whether another API/data provider is currently used;
- current provider and usage duration when applicable;
- purpose;
- additional comments;
- LIVE/REST streaming requirement;
- WebSocket / REST / WebSocket + REST delivery;
- operating environment;
- type of feed;
- fundamental/corporate-information requirement;
- exchange segments;
- programming language;
- final comments/feedback.

### NIVEDGE requirement statement

The form/application must describe the real product rather than a personal charting use case:

- multi-user web platform;
- public Indian market display for NIVEDGE users;
- server-side ingestion;
- NSE/BSE cash, indices and derivatives as actually licensed/available;
- Option Chain prices, OI, volume, bid/ask, IV/Greeks only where rights and provider coverage permit;
- WebSocket + REST transport;
- controlled caching and outage handling;
- watchlists/alerts;
- research context;
- paper/simulated trading workflows;
- no use of a customer-private broker feed as the platform-wide public feed.

Preferred technical requirement where the form permits:
- environment: Linux/cloud/server;
- language: Node.js/TypeScript;
- streaming: live;
- delivery: WebSocket + REST;
- initial priority segments: NSE indices + NSE F&O + NSE equity; add BSE segments only when the commercial/data-right package explicitly includes them.

### Rights blocker

TrueData's current standard Market Data API terms state that:
- data must terminate at the subscriber;
- standard data is for personal charting use of a single subscriber;
- the standard path is not provided for gaming / virtual trading / simulation usage under the stated NSE/SEBI guidelines;
- customers with redistribution/public-display/beyond-internal-use requirements should contact TrueData for compliant options.

Therefore **a normal TrueData API subscription is not an acceptable NIVEDGE production entitlement**.

Before TrueData can be selected, NIVEDGE needs written answers covering:
1. multi-user public web/mobile display rights;
2. server-side redistribution rights;
3. explicit paper/simulation usage permission;
4. applicable NSE/BSE/exchange approvals and who must obtain them;
5. cache/storage/derived-metric rights;
6. option-chain/OI/Greeks/depth coverage;
7. development/staging/production credential model;
8. connection/symbol/rate limits;
9. commercial pricing for the exact platform use case;
10. outage/replay/support/SLA terms.

No TrueData credential should be provisioned to production until those rights are explicit.

## 2. DhanHQ — user-scoped broker candidate

### Latest provider response

DhanHQ asked NIVEDGE to:
1. submit its **Fintech Partnership** application; and
2. book a discussion with the Dhan team.

The response specifically positions that discussion as the place to clarify production API access, KYC flow, revenue sharing, sandbox availability and partnership structure. A direct partnership/API contact was also supplied by Dhan.

This is a substantive onboarding route, **not approval**.

### NIVEDGE broker-lane requirement

Dhan must be evaluated only as a user-scoped broker integration unless separate written data rights explicitly permit broader use.

Required written answers:
1. NIVEDGE eligibility for the Fintech Partnership / API-provider facility under its actual legal entity structure;
2. production application/partner credential type;
3. user OAuth/login/consent and KYC ownership;
4. redirect/postback requirements;
5. sandbox/UAT availability;
6. static-IP requirements;
7. current exchange/algo/API-provider registration obligations;
8. rate limits and WebSocket connection limits;
9. order-confirmation / user-action requirements;
10. postback/reconciliation behavior and ambiguous-order handling;
11. market-data rights for the owning user's private session;
12. prohibition/permission for reuse outside the owning customer account;
13. commercials/revenue share/partner charges;
14. support/escalation and production approval process.

### Boundary

Retail Dhan access tokens or paid personal Data API plans do not by themselves constitute NIVEDGE partner approval. Customer credentials/tokens remain personal/user-scoped and must not become NIVEDGE public-feed credentials.

## 3. Zerodha Kite Connect — user-scoped broker candidate

Latest response is ticket acknowledgement **599756**. The provider said a team response would follow; no substantive business/compliance approval, partner terms or production authorization has yet been supplied.

Do not activate production credentials from the acknowledgement.

When the substantive response arrives, extract:
- platform/business onboarding route;
- multi-user application model;
- redirect/postback rules;
- static-IP/algo/API-provider requirements;
- data-use boundary;
- production credential issuance;
- user confirmation/execution requirements;
- commercial terms;
- sandbox/testing options;
- support and approval evidence.

## 4. NSE Data & Analytics / Global Datafeeds

No substantive provider reply was present in the latest connected-mailbox review.

Keep both lanes open until written terms are received or a provider is deliberately removed from evaluation.

## 5. Qualification matrix

| Candidate | Intended lane | Current state | Production decision |
|---|---|---|---|
| TrueData | Public Indian market data | Requirement-form / enterprise-rights clarification | **NOT SELECTED** |
| DhanHQ | User-scoped broker | Fintech Partnership application + discussion required | **NOT SELECTED** |
| Zerodha Kite Connect | User-scoped broker | Ticket 599756 acknowledged; substantive answer pending | **NOT SELECTED** |
| NSE Data & Analytics | Public Indian market data | Awaiting substantive response | **NOT SELECTED** |
| Global Datafeeds | Public Indian market data | Awaiting substantive response | **NOT SELECTED** |

## 6. Selection rule

A provider becomes eligible for implementation only when the relevant lane has:
- written rights/onboarding approval for NIVEDGE's exact use;
- commercial terms;
- credential/environment model;
- current compliance obligations;
- technical coverage and limits;
- development/acceptance path;
- operational support/rollback/outage expectations.

Technical availability alone never closes gate #7.
