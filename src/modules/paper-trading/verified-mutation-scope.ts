import type { VerifiedIdentity } from "../identity/auth-context";
import { requireNonEmptyText } from "../../domain/validation";
import type { PaperTradingRequestScope } from "./service";

/**
 * Converts one already-verified server identity plus one route request ID into
 * the narrow mutation scope consumed by the Paper Trading application service.
 *
 * Ownership always comes from VerifiedIdentity.userId. The request ID is only
 * an owner-scoped lookup key and never an authorization source by itself.
 */
export function createPaperTradeMutationScopeFromVerifiedIdentity(
  identity: VerifiedIdentity,
  requestIdInput: string
): PaperTradingRequestScope {
  return Object.freeze({
    userId: requireNonEmptyText(
      identity.userId,
      "identity.userId"
    ),
    requestId: requireNonEmptyText(
      requestIdInput,
      "requestId"
    )
  });
}
