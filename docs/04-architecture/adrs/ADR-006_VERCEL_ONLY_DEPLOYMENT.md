# ADR-006 — Vercel-Only Deployment Architecture

Date: 2026-09-04
Status: ACCEPTED

## Context
The user explicitly directed that Nivedge should not be deployed through Cloudflare and should use Vercel together with Supabase, GitHub, and Gmail where appropriate.

## Decision
Vercel is the canonical hosting and deployment platform. Cloudflare is removed from active deployment architecture unless explicitly reintroduced by the user later.

## Consequences
- Preview and production deployments target Vercel.
- Domain/HTTPS/CDN planning is Vercel-native.
- No duplicate CDN/proxy layer is introduced without a concrete requirement.
- Existing Cloudflare planning documentation is retained only as superseded history.
