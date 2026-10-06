import { requireNonEmptyText } from "../../domain/validation";
import type { VerifiedIdentity } from "../identity/auth-context";
import type { PaperTradeReadScope } from "./read-loader";

/**
 * Converts an already verified server-side identity into the owner scope used by
 * Paper Trade read loaders.
 *
 * This function does not authenticate a request, read cookies, call Supabase or
 * enforce a new assurance-level policy. The caller must supply the result of an
 * approved server-side verification boundary (for example requireVerifiedIdentity
 * once the dedicated NIVEDGE Auth environment is verified).
 */
export function createPaperTradeReadScopeFromVerifiedIdentity(
  identity: VerifiedIdentity
): PaperTradeReadScope {
  if (!identity || typeof identity !== "object") {
    throw new TypeError("identity must be an already verified identity object.");
  }

  return Object.freeze({
    userId: requireNonEmptyText(identity.userId, "identity.userId")
  });
}
