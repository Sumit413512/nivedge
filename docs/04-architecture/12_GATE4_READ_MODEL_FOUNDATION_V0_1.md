# Gate 4 Read-Model Foundation v0.1

Date: 2026-09-04

## Purpose
Establish persistence boundaries that can support UI/component development without inventing production experts, opportunities, broker events or verification evidence.

## Implemented
- Empty-by-default in-memory implementations for the public expert directory, published opportunity repository and evidence-passport repository.
- A marketplace read model composes approved expert/opportunity projections with evidence passports.
- The read model has no authority to rank, score, verify, publish or execute.
- No fixture generates identities, return figures, broker execution, verification layers or timestamps.
- The live `/experts` public page remains a controlled empty state until compliant real data exists.

## Boundary
These classes exist for deterministic component/service testing only. Production repositories will be backed by approved Supabase projections after staged migrations, RLS and publication rules pass their gates.

## Verification
CI statically enforces empty defaults, deterministic fixture behavior and the non-authoritative marketplace boundary. TypeScript/build/runtime checks provide the implementation evidence.
