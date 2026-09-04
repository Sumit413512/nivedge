# Marketplace Detail Route Baseline

Date: 2026-09-04
Gate: 4 — Development Foundation

## Implemented
- `/experts` now reads the approved-expert repository rather than assuming a permanently empty directory.
- `/experts/[slug]` renders an Evidence Passport only for an approved public expert projection; unknown/unapproved slugs return 404.
- `/opportunities` uses the composed marketplace read model and links immutable published versions when records exist.
- `/opportunities/[versionId]` requires both a published opportunity version and an approved expert projection; otherwise it returns 404.
- `/opportunities/[versionId]/stress` is an explicitly simulated surface and currently renders no scenario rows rather than manufacturing sample results.

## Safety invariants
- Preview repositories remain empty by default.
- Public experts must have publication permission `enabled` and regulatory status `active` or `expiring`.
- Evidence absence remains visible as insufficient evidence.
- Dynamic routes fail closed.
- Opening research never submits an order.
- Live execution remains disabled at this gate.
- Stress outputs remain empty until a versioned scenario methodology and input contract is approved.

## Runtime verification
CI production smoke now verifies all public top-level routes and asserts that nonexistent expert/opportunity/stress records return HTTP 404.
