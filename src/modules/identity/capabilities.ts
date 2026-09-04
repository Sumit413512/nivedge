import type { VerifiedIdentity } from "./auth-context";

export const capabilities = [
  "expert.publish_research",
  "broker.connect",
  "broker.disconnect",
  "execution.create_intent",
  "execution.confirm_live",
  "compliance.approve_expert",
  "compliance.suspend_expert",
  "performance.publish_claim"
] as const;

export type Capability = (typeof capabilities)[number];

export interface AuthorizationContext {
  organizationId?: string;
  resourceOwnerId?: string;
  resourceId?: string;
}

/**
 * Capability checks are resource-aware and may combine server-controlled JWT
 * app metadata with database membership. No browser-supplied role string is
 * authoritative.
 */
export interface CapabilityResolver {
  can(
    identity: VerifiedIdentity,
    capability: Capability,
    context: AuthorizationContext
  ): Promise<boolean>;
}
