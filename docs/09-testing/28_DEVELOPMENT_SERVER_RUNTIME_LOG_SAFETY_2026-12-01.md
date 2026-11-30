# Development Server Runtime Log Safety Smoke — 2026-12-01

Status: implemented on the feature branch; acceptance requires the isolated product/browser rehearsal to pass on the exact commit.

## Purpose

The product rehearsal already captures the loopback Next.js server output in `browser-app.log`, but that file was previously deleted during cleanup without an explicit safety inspection. The release/test strategy calls for runtime-log review where tooling is available.

This smoke adds a bounded development check after the full browser journey, accessibility/reflow smoke and browser runtime diagnostics.

## What is inspected

The smoke reads only the captured loopback Next server log and rejects logs larger than 5 MiB.

It fails if the log contains any of these fatal/unhandled categories:

- Next fatal/error marker (`⨯` at the start of a log line);
- `uncaughtException`;
- `UnhandledPromiseRejection` / `ERR_UNHANDLED_REJECTION`;
- `FATAL`;
- `Internal Server Error`;
- `EADDRINUSE`.

It also checks whether the exact configured values of these disposable rehearsal secrets appear in the server log:

- `NIVEDGE_PRODUCT_REHEARSAL_DB_URL`;
- `NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY`.

Values shorter than eight characters are ignored rather than treated as useful secret fingerprints.

## Redaction boundary

The smoke never prints:

- server log contents;
- matching log lines;
- database URL values;
- admin/service-role key values.

Failure output contains only safe category codes or environment-variable names. The source contract rejects direct attempts to print/embed raw log content or sensitive values in error output.

The captured log is not uploaded as an artifact and remains deleted with the disposable rehearsal directory during cleanup.

## Ordering

The runtime log safety smoke runs after:

1. promoted/restricted broker-storage rehearsals;
2. the full authenticated/public product-browser journey;
3. the accessibility/reflow smoke;
4. browser console/page/network/5xx runtime diagnostics.

This means the inspected log covers the completed browser acceptance sequence rather than only server startup.

## What this proves

A passing exact-head product rehearsal provides development evidence that the captured Next server log stayed within the bounded size, did not contain the selected fatal/unhandled markers, and did not contain the exact disposable rehearsal database/admin secret values checked by this control.

## What this does not prove

This is not:

- a production logging/telemetry pipeline;
- an exhaustive secret scanner for arbitrary unknown values;
- production log-retention or deletion acceptance;
- monitoring/alert delivery or on-call acceptance;
- proof that every warning/error message is harmless;
- external provider log verification.

Production observability acceptance still requires an explicitly designated production environment, approved logging/monitoring design, retention/access controls, alert ownership and production-specific secret/provider boundaries.
