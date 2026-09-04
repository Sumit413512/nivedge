# Nivedge Content and State Matrix v0.1

## Voice
Precise, evidence-led, restrained. Prefer `broker-derived execution history` over `verified returns`; prefer `insufficient evidence` over filling empty states with a score. Risk copy is factual, not theatrical.

## Evidence terminology
Allowed semantic labels:
- Broker-derived evidence.
- Regulatory/PaRRVA-verified performance — only when the actual qualifying mechanism supports it.
- Paper result.
- Simulation/backtest result.
- Nivedge-calculated metric.
- Evidence unavailable / insufficient / stale.

Prohibited without exact evidence:
- SEBI verified.
- Guaranteed.
- Risk-free.
- Sure-shot.
- 90% accurate or similar unsupported probability/accuracy language.
- Best expert / top performer solely from promotional ranking.

## State matrix

### Loading
Show skeleton/progress sized to content; retain page title/context. Broker imports may show stage/progress but not invented percent if provider gives none.

### Empty
Explain why it is empty and next safe action. Public expert directory with zero approved records says no approved experts are available; it does not seed fake examples.

### Insufficient evidence
Show missing coverage/sample/window and methodology requirement. Disable/limit comparisons that would mislead.

### Stale evidence
Show last observed timestamp and what action/refresh is available. Stale broker data is not silently treated as live.

### Error
State affected capability and recovery action. Avoid technical stack text.

### Provider unavailable
Separate Nivedge availability from broker/provider outage; execution action is disabled if safe authoritative state cannot be obtained.

### Unknown execution status
Mandatory wording concept: `Order status is not yet confirmed. Nivedge is reconciling with your broker. Do not assume the order failed or resubmit until status is resolved.`

### Unauthorized
Explain missing permission/capability without revealing private resource existence unnecessarily.

### Session expired
Preserve safe non-sensitive draft context where possible; require re-auth before high-risk continuation.

### Success
Only after authoritative persistence/provider acknowledgement. Live-order success must use reconciled broker state, not client request completion alone.

### Regulatory status change
Public-facing label and access changes are tied to reviewed state; historical publications retain audit/provenance context subject to legal takedown rules.

## CTA hierarchy
- Neutral/info actions: methodology, evidence detail, compare.
- Low-risk action: save, paper follow.
- High-risk action: live execution; visually clear but not promotional or oversized.
- Destructive/admin action: explicit danger language and confirmation.

## Numeric formatting
Always include currency/unit/time period and methodology context where ambiguity exists. Use tabular numerals for data tables. Do not imply precision beyond source quality.