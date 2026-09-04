# Nivedge Authentication / Authorization — v0.1

## Identity
Use Supabase Auth as the identity layer. Exact login methods are a Gate 2 UX/security decision.

## Authorization roles/capabilities
A single human may hold multiple business roles. Authorization must be capability/resource based rather than trusting a single client-editable role string.

Baseline roles:
- trader;
- expert_member;
- expert_admin;
- compliance_reviewer;
- platform_admin.

High-risk capabilities:
- expert.publish_research;
- broker.connect;
- broker.disconnect;
- execution.create_intent;
- execution.confirm_live;
- compliance.approve_expert;
- compliance.suspend_expert;
- performance.publish_claim;

## Security rules
- Authorization roles/claims controlled in server-managed `app_metadata` or database membership, never user-editable metadata.
- RLS remains the final data boundary for exposed Supabase tables.
- Server checks verified identity (Supabase `getClaims()`/equivalent current recommended method) for protected actions.
- Platform admin/service-role operations never run in browser.
- Broker connect/disconnect and live execution require recent/step-up authentication; MFA method to be frozen before implementation.
- Sensitive actions record audit event with actor, resource, request/correlation ID and outcome.

## Session policy candidates
- short inactivity sensitivity for execution confirmation;
- reauthentication/MFA challenge after risk threshold;
- revoke all server-side broker secrets on account closure after retention/legal checks;
- active-session/security-device management in settings.
