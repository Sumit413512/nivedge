# Paper storage codec v0.1

Date: 2026-10-20  
Gate: 4 — Development Foundation  
Status: Implemented pure boundary; durable database adapter and route activation remain pending.

## Purpose

Database results must not be trusted merely because TypeScript describes their shape. The codec converts paper trading/journal aggregates and historical mutation receipts to and from a versioned JSON envelope. Future persistence adapters use this boundary before returning stored data to the existing services.

`src/modules/paper-trading/storage-codec.ts` exposes separate encode/decode functions for trading aggregates, journal aggregates, trading receipts and journal receipts. An envelope contains exactly `version`, `kind` and `value`; v1 uses `paper-storage-v1`. Unknown versions/kinds, missing/extra envelope or aggregate/receipt fields, invalid JSON and revisions outside positive safe integers fail with TypeError. Each complete encoded envelope is limited to 1 MiB of UTF-8 bytes. Oversized data requires a separately reviewed pagination/storage design, not silent truncation.

Both directions reconstruct canonical domain values before use. Nested domain normalization follows the existing validators: recognized fields are validated and unknown nested fields are discarded. This is not a strict JSON-schema validator or a signature/integrity proof. Encoding is deterministic for the canonical domain object but is not a new operation-fingerprint format.

## Owner and request binding

The caller supplies an independently verified owner/request scope; neither owner nor request is inferred from untrusted stored data. Aggregate identity and receipt identity must both match. Receipt decoding additionally requires the independently requested mutation ID. Historical receipt revisions remain historical, even after the current aggregate advances. The service still compares semantic operation fingerprints on replay; the codec does not decide whether a retry is equivalent.

Journal codecs require the independently loaded canonical paper request. They reconstruct and validate the stored setup snapshot, then verify the entire context against that request, including the exact snapshot, opportunity version and owner. This is necessary because the existing context validator alone does not reconstruct every snapshot field. No context or caller-supplied object is mutated.

Legacy trading requests without a snapshot remain readable. Journals still require the canonical snapshot. Position, fill provenance, terminal timestamps, quantities and derived P&L use existing domain validation. Decoding creates independent values, so changing one decoded record cannot change the serialized source or a later read.

## Adapter obligations and remaining work

This batch performs no network, database or filesystem I/O at runtime. It does not enable paper routes, create schema, authenticate a caller, establish RLS or guarantee atomic transactions. Scope checks supplement authorization; they do not replace it.

A durable implementation must still provide:

1. A reviewed schema tranche consistent with `13_MIGRATION_SEQUENCE_V0_1.md`, including opportunity/version and audit dependencies. Paper storage is M006; this codec does not reorder or promote migrations.
2. Owner RLS and grants rehearsed only in the dedicated NIVEDGE development project.
3. Atomic request/position plus mutation-receipt commits, independent journal revisions, compare-and-set conflict handling and unique mutation identities under concurrent requests.
4. Real database isolation, replay, stale-write, rollback, restart and generated-type compatibility tests.
5. Controlled development API/browser acceptance before production designation or activation.

The 1 MiB limit applies to a complete record, including its receipt wrapper. No stored row format is prescribed yet; a future adapter may map database columns/JSONB into the envelope. Do not install a whole-envelope JSONB table solely to match this transport boundary.

## Validation

`npm run test:paper-storage-codec` compiles the actual implementation under strict TypeScript and exercises real domain/repository values. Seventy assertions cover draft/prepared/cancelled/open/closed round trips, historical receipts, Unicode journals, malformed JSON, version/kind confusion, missing/extra fields, unsafe revisions, cross-owner/request/mutation substitutions, bad provenance/snapshot binding, forged P&L, legacy compatibility, UTF-8 size limits on encode/decode and independent reads. The command runs in CI. Existing domain, service, repository, migration and authorization checks remain required.
