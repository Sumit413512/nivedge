import type { PaperTradeRouteRuntime } from "./route-controller";
import type { PaperTradeReadSource } from "./read-loader";

/**
 * Current production Gate 4 source.
 *
 * Durable NIVEDGE Paper Trade persistence is still blocked until a dedicated,
 * isolated NIVEDGE persistence/Auth environment is verified. This source must
 * never be pointed at the known PlaceAI-associated Supabase project.
 */
const currentPaperTradeReadSource: PaperTradeReadSource = Object.freeze({
  status: "persistence_unavailable",
  reason: "environment_unverified"
});

export function createPaperTradeRouteRuntime(): PaperTradeRouteRuntime {
  return {
    source: currentPaperTradeReadSource,
    async loadVerifiedIdentity() {
      // Keep the Auth runtime behind the persistence gate. With the current
      // environment_unverified source this dynamic import is never reached.
      const { getVerifiedIdentity } = await import(
        "@/modules/identity/auth-context"
      );
      return getVerifiedIdentity();
    },
    now() {
      return new Date().toISOString();
    }
  };
}
