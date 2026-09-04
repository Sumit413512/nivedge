# Nivedge India Regulatory / Compliance Research — 2026-09-04

This is a product/engineering compliance research memo, not legal advice. Final operating structure and launch controls require qualified Indian securities/privacy counsel.

## 1. Research Analyst scope is directly relevant
SEBI Research Analyst regulations currently define “research services” broadly and include buy/sell/hold recommendations, targets/stop-losses, model portfolios and trading calls concerning listed/proposed-to-be-listed securities. A person cannot act/hold itself out as a research analyst without the applicable registration, subject to regulatory exceptions.

Product consequence:
- actionable Indian-securities expert publishing cannot be treated as an unregulated creator feature;
- MVP expert publication privileges should be restricted to verified SEBI-registered/permitted research persons/entities until counsel approves a broader structure;
- Nivedge's own ranking/intelligence language must be reviewed so the platform does not accidentally create unlicensed advice/recommendations.

Primary sources:
- SEBI (Research Analysts) Regulations, 2014, last amended Nov 25, 2025.
- SEBI Master Circular for Research Analysts, Feb 06, 2026.

## 2. Research Analyst cannot execute a client's trades
SEBI's standardized Most Important Terms and Conditions for RAs state that the RA cannot execute/carry out a purchase/sell transaction on behalf of the client.

Product consequence:
- no expert-controlled execution;
- no discretionary copy trading in MVP;
- Nivedge live execution is designed as a user-created execution intent followed by an explicit per-order confirmation through the user's own broker connection;
- counsel/broker terms must validate the exact API agency model before production.

Source: SEBI Circular on MITC for Research Analysts, Feb 17, 2025.

## 3. PaRRVA is now operational
SEBI operationalised the Past Risk and Return Verification Agency framework on Apr 29, 2026 for eligible regulated persons including registered RAs/IAs and qualifying algo providers.

Product consequence:
- “broker-derived” is not equivalent to “regulatory-verified performance”;
- public risk/return claims need a verification-status model capable of representing PaRRVA verification;
- Nivedge should preserve underlying broker provenance because it is useful evidence, but public claim eligibility is a separate compliance decision.

Source: SEBI Circular HO/38/14/(4)2026-MIRSD-POD/I/10557/2026, Apr 29, 2026.

## 4. Association with unregistered advice/performance claim providers
SEBI's association rules prohibit regulated persons/MIIs/agents from associating with persons that provide securities advice/recommendations without permission or make unpermitted performance/return claims.

Product consequence:
- broker partnerships and regulated-entity partnerships require strict expert eligibility controls;
- unregistered “expert” trade-call profiles create partnership/regulatory risk;
- education-only content, if ever supported, must be segregated from actionable research and performance claims.

Source: SEBI Circular SEBI/HO/MIRSD/MIRSD-PoD-1/P/CIR/2025/11, Jan 29, 2025.

## 5. RA client terms/fees
The Feb 2026 RA Master Circular states a maximum ₹1,51,000 per annum per family for individual/HUF clients for all research services of an RA, subject to the stated exceptions and future revision. SEBI also established CeFCoM for secure fee payment to registered IAs/RAs and rolled out validated UPI handles/SEBI Check.

Product consequence:
- marketplace research-fee flows cannot be designed as an ordinary creator payout without legal review;
- platform-tool subscription charges and RA research-service fees need explicit classification/separation;
- payment architecture should support regulatory fee channels rather than defaulting to a generic marketplace wallet.

Sources:
- Feb 06, 2026 RA Master Circular.
- SEBI CeFCoM press release, Jun 12, 2025.
- SEBI validated UPI circular, Jun 11, 2025.

## 6. Retail API/algo trading framework
SEBI's Feb 04, 2025 retail algo framework, with later implementation timeline, applies across stock brokers from Apr 01, 2026 under the Sep 30, 2025 extension.

Product consequence:
- future recurring/automatic broker execution must be treated as a regulated broker/exchange integration project;
- MVP avoids auto-follow and uses explicit user confirmation;
- broker adapter capability metadata must record static-IP/algo-name/approved-strategy requirements.

Sources:
- SEBI Circular on Safer participation of retail investors in Algorithmic trading, Feb 04, 2025.
- SEBI extension circular, Sep 30, 2025.

## 7. Market price data
SEBI regulates real-time price-data sharing by MIIs/intermediaries. A May 08, 2026 circular changed educational-purpose sharing/usage to a 30-day lag effective Jul 01, 2026. Nivedge is not being designed as an education-only platform; production market-data rights must instead come from a permitted trading/research use and commercial/data agreement.

Product consequence:
- do not scrape/redistribute exchange/broker prices as a general public data feed;
- separate private user-scoped broker data from platform-wide licensed market data;
- record source, entitlement and redistribution restrictions in the market-data service.

Sources:
- SEBI Circular SEBI/HO/MRD/MRD-PoD-3/P/CIR/2024/56, May 24, 2024.
- SEBI Circular HO/47/17/12(11)2025-MRD-POD3/I/11107/2026, May 08, 2026.

## 8. Social media identification
SEBI's Feb 26, 2026 social-media circular requires regulated entities/agents to prominently disclose registered name/registration number on relevant handles/content under the specified rules.

Product consequence:
- expert share cards/social exports must include configurable regulatory identity fields;
- Nivedge's own regulated status, once determined, must be represented consistently.

## 9. DPDP / privacy
Digital Personal Data Protection Rules, 2025 were notified Nov 13/14, 2025 with staged commencement: some rules immediate, Rule 4 one year later, and major operational rules eighteen months later.

Product consequence:
- architect now for data minimization, purpose/notice records, consent where required, rights handling, retention/deletion and breach response rather than waiting for later effective dates;
- broker/account execution data is sensitive commercial/personal data even if not categorized as a special statutory class.

Source: Ministry of Electronics and IT, Digital Personal Data Protection Rules, 2025.

## 10. CERT-In
CERT-In directions require covered entities to enable ICT logs and retain them securely for a rolling 180-day period within India, with incident-reporting/assistance obligations.

Product consequence:
- security/log architecture needs an India-retention strategy and incident-response runbook;
- do not place trading credentials or sensitive payloads in logs.

Source: CERT-In Directions under section 70B dated Apr 28, 2022; current CERT-In directions page.

## 11. Regulatory launch checklist
Before production launch obtain written legal/compliance sign-off on:
- Nivedge entity registration(s) and RA/research-entity structure;
- expert eligibility and publication privileges;
- wording/ranking methodology;
- PaRRVA claim display;
- user-confirmed broker execution model;
- broker agreements and retail-algo boundary;
- RA fee/payment flow;
- KYC/client terms/MITC/complaint/ODR obligations;
- market-data licence;
- privacy notices/DPDP obligations;
- CSCRF applicability to the operating regulated entity;
- record retention/audit requirements.
