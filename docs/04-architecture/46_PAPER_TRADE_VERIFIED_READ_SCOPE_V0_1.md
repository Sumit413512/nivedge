# Paper Trade Verified Read Scope v0.1

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure server-identity adapter; does not authenticate requests or mount a route.

## Purpose

This slice defines the narrow bridge between the existing NIVEDGE `VerifiedIdentity` contract and the owner scope consumed by the Paper Trade read loader.

The adapter exists so a future authenticated Paper Trades route has one approved conversion path:

`verified server identity -> { userId } -> Paper Trade read loader`

It prevents route code from inventing a second identity shape or passing a user-controlled query/form value directly into owner-scoped Paper Trade reads.

## Function

`createPaperTradeReadScopeFromVerifiedIdentity(identity)`

Input:

- an already verified `VerifiedIdentity` produced by an approved server authentication boundary.

Output:

- an immutable `PaperTradeReadScope` containing only the verified `userId`.

The adapter validates that the subject ID is non-empty and fails closed otherwise.

## What deliberately does not cross the boundary

The Paper Trade read loader does not need the full authentication claim set.

The adapter therefore drops:

- email;
- application metadata;
- authentication method references;
- assurance level.

Only the owner subject ID is retained.

This follows least-privilege data flow: a read model should receive only the identity field required for repository owner scoping.

## This is not authentication

The adapter does **not** prove that an identity is authentic.

It deliberately performs no:

- Supabase client creation;
- cookie or header read;
- token parsing;
- `getVerifiedIdentity()` call;
- `requireVerifiedIdentity()` call;
- session lookup;
- assurance-level decision.

A future route must first use the approved NIVEDGE server authentication boundary and only then call this adapter.

The `VerifiedIdentity` dependency is imported with `import type`, so the adapter's compiled JavaScript does not pull `auth-context.ts` or Supabase Auth runtime into the Paper Trading module.

## Assurance policy

This slice does not invent an `aal1` or `aal2` requirement for read-only Paper Trade access.

If product/security policy later requires stronger assurance for a sensitive operation, that policy belongs in the established identity/step-up layer, not in this read-scope conversion helper.

## Relationship to Issue #16

Issue #16 remains production-blocking for NIVEDGE persistence and auth environment activation.

The currently contaminated / PlaceAI-associated Supabase project must not be used for NIVEDGE.

This adapter does not make the existing Supabase configuration safe and does not authorize mounting `/paper-trades`.

Before route mounting:

1. a dedicated NIVEDGE-only Supabase/Auth environment must be selected or created;
2. its project identity must be verified as isolated from PlaceAI;
3. NIVEDGE migrations/RLS must pass the documented non-production rehearsal;
4. server authentication must be verified against that NIVEDGE environment;
5. the verified identity may then be converted to the Paper Trade read scope;
6. durable owner-scoped repositories and browser authorization tests must pass.

## Security properties

The adapter:

- accepts the existing `VerifiedIdentity` TypeScript contract;
- validates `identity.userId`;
- returns an immutable scope;
- copies no unrelated claims;
- performs no I/O;
- performs no persistence access;
- performs no market-data access;
- performs no broker action;
- performs no live or paper execution.

## Verification

The dedicated regression test verifies:

- only `userId` crosses into the Paper Trade scope;
- email, metadata and assurance fields do not cross;
- blank subject IDs fail closed;
- invalid/null identities fail closed at runtime;
- the output scope is immutable;
- the `VerifiedIdentity` import is type-only;
- compiled JavaScript contains no `auth-context` runtime import;
- no Supabase/Auth/cookie/header/network/wall-clock activation exists in the adapter;
- no new assurance-level policy is invented.

The full NIVEDGE CI chain must still pass before merge.
