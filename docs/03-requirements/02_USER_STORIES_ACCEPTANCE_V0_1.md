# Nivedge User Stories / Acceptance Criteria — v0.1

## Trader — evidence
### US-T01
As a trader, I can see which verification layers support an opportunity/metric so I do not confuse broker provenance with regulatory verification.

Acceptance:
- layer names and explanation visible;
- execution mode visible;
- coverage count/window visible where applicable;
- no generic “verified” label without layer semantics.

### US-T02
As a trader, I can inspect evidence gaps so incomplete history does not appear complete.

Acceptance:
- eligible/evidenced counts shown;
- gaps reduce coverage;
- unknown eligibility produces unknown/null state rather than fabricated 0/100%.

## Trader — stress / paper
### US-T03
As a trader, I can change stress assumptions and distinguish the result from live performance.

Acceptance:
- slippage, delay and cost assumptions recorded with run;
- result labelled simulation;
- original live/broker evidence is not overwritten.

### US-T04
As a trader, I can paper-follow an opportunity without creating a live broker order.

Acceptance:
- paper engine cannot call live order adapter;
- paper fills store fill-model/version;
- paper and live histories remain separated in database/API/UI.

## Trader — live execution
### US-T05
As a trader, I must explicitly confirm the exact live order before Nivedge submits it.

Acceptance:
- intent bound to user + opportunity version + broker connection + order draft version;
- server revalidates freshness/capability before confirm;
- confirmation is single use;
- changed order draft invalidates prior confirmation;
- no expert/background worker can confirm for user.

### US-T06
As a trader, an ambiguous broker timeout must not generate a duplicate blind retry.

Acceptance:
- state becomes reconciliation-required;
- adapter queries broker order/trade book using correlation identifiers;
- only after deterministic resolution may a new submission be considered.

## Expert
### US-E01
As an expert, I cannot publish actionable Indian-securities research until my publication permission is enabled by the compliance workflow.

Acceptance:
- registration/compliance source exists;
- publication action checks server capability;
- suspended/expired status disables future publication;
- published versions stay auditable.

### US-E02
As an expert, my published opportunity becomes immutable and amendments create a new version.

Acceptance:
- no in-place mutation after publication;
- every client view can reference exact version;
- withdrawal/suspension does not erase historical version/evidence.

## Compliance
### US-C01
As compliance, I can suspend publication without deleting historical evidence.

Acceptance:
- capability status changes atomically;
- reason/actor/time audited;
- active content follows approved hold/withdraw policy;
- historical evidence remains available to authorized review.

### US-C02
As compliance, I can determine why a public metric was eligible for display.

Acceptance:
- metric version/input evidence set available;
- verification state available;
- display-policy decision/version available;
- export reproducible for investigation.

## Security / privacy
### US-S01
A user cannot read another user's broker connection, orders, trades, fills, paper portfolio or execution intents.

Acceptance:
- RLS/server tests cover owner vs different authenticated user vs anon;
- IDs alone never authorize access.

### US-S02
Usable broker tokens never reach browser/client logs.

Acceptance:
- browser API types exclude token fields;
- secret scan/log redaction tests;
- private storage not exposed through PostgREST.
