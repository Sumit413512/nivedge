import {
  requireVerifiedIdentity,
  type VerifiedIdentity
} from "./auth-context";
import type {
  AuthorizationContext,
  Capability,
  CapabilityResolver
} from "./capabilities";
import { requireStepUp } from "./step-up-policy";

export class AuthorizationDeniedError extends Error {
  readonly capability: Capability;

  constructor(capability: Capability) {
    super(`Authorization denied for capability ${capability}.`);
    this.name = "AuthorizationDeniedError";
    this.capability = capability;
  }
}

/**
 * Safe application default while durable capability/membership persistence is
 * not yet available. No capability is implicitly granted by authentication,
 * app route, email address, browser state, or user-editable metadata.
 */
export class DenyAllCapabilityResolver implements CapabilityResolver {
  async can(
    _identity: VerifiedIdentity,
    _capability: Capability,
    _context: AuthorizationContext
  ): Promise<boolean> {
    return false;
  }
}

/**
 * Authorization is intentionally ordered as:
 * 1. verified identity supplied by caller;
 * 2. resource-aware capability resolution;
 * 3. step-up authentication for high-risk capabilities.
 *
 * This avoids prompting an unauthorized principal for MFA and then revealing
 * that a protected action/resource exists.
 */
export async function authorizeCapability(
  identity: VerifiedIdentity,
  resolver: CapabilityResolver,
  capability: Capability,
  context: AuthorizationContext,
  nowEpochSeconds?: number
): Promise<void> {
  const allowed = await resolver.can(identity, capability, context);
  if (!allowed) throw new AuthorizationDeniedError(capability);
  requireStepUp(identity, capability, nowEpochSeconds);
}

export async function authorizeCurrentRequest(
  resolver: CapabilityResolver,
  capability: Capability,
  context: AuthorizationContext,
  nowEpochSeconds?: number
): Promise<VerifiedIdentity> {
  const identity = await requireVerifiedIdentity();
  await authorizeCapability(identity, resolver, capability, context, nowEpochSeconds);
  return identity;
}
