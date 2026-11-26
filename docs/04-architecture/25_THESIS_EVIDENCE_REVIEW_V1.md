# Thesis evidence review v1

Internal foundation only, not a financial recommendation or a claim of market novelty. Extends existing reviewed publication provenance, preserving its fingerprint and access checks. Inputs are explicit publication identity, fingerprint, publication/as-of timestamps, bounded assumptions and observations with source rights and availability. The engine does not fetch data, infer facts from thesis prose, rank trades, estimate returns or grant execution permission.

Current statuses distinguish support, contradiction, conflict, stale and unassessed. Fresh contradictory evidence is never outweighed by a larger count of supporting items. No evidence available after as-of or without permitted rights contributes. Neutral items cannot establish support. Policy uses explicit per-assumption maximum age, no universal decay score. Publication age is informational only. Ordering is deterministic and replay is tested with timezone/sub-millisecond boundaries. No storage or source-authenticity claim: caller must verify provenance, scope, timestamps, source rights and historical availability.

Approved development publication detail is the initial server-only integration. Current schema does not contain structured assumptions or entitled evidence feeds, so the route deliberately reports unassessed. No database changes, licensed sources, AI calls, real trades, or customer-facing advice are enabled.

Next gate: approved structured assumption revisions, authorized evidence ingestion with provenance/revocation and point-in-time availability, durable replay record, audit of source independence and rights, adversarial tests, and legal review before customer-facing intelligence. Tests run in product-shell CI; exact PR and deployment evidence required before merge.

## Replay foundation

The v1 replay envelope retains canonical assumption policies, only permitted observations available by the review cutoff (including stale ones), the publication fingerprint, methodology and deterministic result. Future or unconfirmed-rights identifiers and unmodeled metadata are excluded. Bounded serialized verification regenerates the record and its SHA-256 digest; a separately trusted digest is required for continuity with a prior record. A self-consistent digest is not a signature, source authentication, permission, or proof of completeness. No durable storage or export endpoint is activated. Historical rights must still be checked against current entitlements before disclosure.
