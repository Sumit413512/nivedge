# NIVEDGE Option Chain Production Launch Readiness Gate v0.1

Date: 2026-12-06  
Scope: production public Indian Option Chain activation evidence; no provider transport activated

## Purpose

NIVEDGE already blocks public Option Chain reads unless the reviewed provider registration carries `platform_redistribution` rights. Production activation still needs more than a rights flag.

This gate makes the remaining operational acceptance explicit before a production public Option Chain read can reach provider I/O.

## Required production evidence

One reviewed launch-readiness record must bind the exact:

- provider registry;
- provider registration;
- provider identity;
- reviewed capability record;
- market-data rights reference;
- compliance review reference.

It must also carry reviewed opaque references for:

- production environment designation;
- provider transport-adapter review;
- server-side credential binding;
- vendor rate-limit policy;
- reconnect policy;
- cache policy;
- outage policy;
- canonical instrument-identity acceptance;
- freshness/completeness acceptance;
- production browser acceptance;
- operations ownership;
- rollback runbook.

The record contains only evidence references. It must never contain an API key, password, bearer token, provider credential or destination secret.

## Production fail-before-I/O rule

When the public Options runtime is configured with `environment: "production"`:

1. launch-readiness evidence is mandatory;
2. the exact selected registration must exist;
3. the registration must be enabled for `production`;
4. its market-data rights scope must be `platform_redistribution`;
5. registry, registration, provider, capability-review, rights and compliance references must exactly match the launch-readiness record;
6. the launch review timestamp cannot be in the future relative to the runtime evaluation timestamp.

Any failure occurs before the provider adapter is invoked.

Development and preview continue to use the existing provider registration/rights/freshness gates without manufacturing production acceptance evidence.

## Why this is separate from provider registration

Provider registration answers:

- which provider is selected;
- which environments it may run in;
- whether rights are public redistribution or account-private;
- which capability metadata is reviewed.

Production launch readiness answers:

- whether the real transport adapter was reviewed;
- whether production secrets have an approved server-side binding;
- whether rate-limit/reconnect/cache/outage behavior is accepted;
- whether instrument/freshness/browser acceptance has been completed;
- who owns operations;
- how rollback is performed.

Keeping these separate prevents a rights/compliance registration from being mistaken for full operational launch approval.

## Current production state

The default public Options runtime remains unconfigured under GitHub issue #7.

No Indian production provider, credential, transport adapter, cache, WebSocket, polling loop or public market feed is activated by this gate.

## Verification

`scripts/test-options-provider-launch-readiness.mjs` verifies:

- exact registry/registration/provider/capability/rights/compliance binding;
- production-environment registration requirement;
- mandatory operational evidence references;
- launch-review chronology;
- production failure before provider I/O when evidence is absent or mismatched;
- private-rights rejection;
- valid reviewed production evidence can pass into the existing public runtime;
- development runtime remains separate from production evidence;
- secret-free and side-effect-free source boundaries.
