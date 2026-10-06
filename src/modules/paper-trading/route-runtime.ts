import { requireVerifiedIdentity } from "@/modules/identity/auth-context";
import type { PaperTradeRouteRuntime } from "./route-controller";
import type { PaperTradeReadSource } from "./read-loader";

/**
 * Current production Gate 4 source.
 *
 * NIVEDGE does not yet have a verified dedicated persistence environment for
 * durable paper-trade data. Keep this explicit and fail closed. Do not point
 * this source at the known PlaceAI-contaminated Supabase project.
 */
const currentPaperTradeReadSource: PaperTradeReadSource = Object.freeze({
  status: "persistence_unavailable",
  reason: "environment_unverified"
});

export function createPaperTradeRouteRuntime(): PaperTradeRouteRuntime {
  return {
    source: currentPaperTradeReadSource,
    async requireIdentity() {
      const identity = await requireVerifiedIdentity();
      return { userId: identity.userId };
    },
    now() {
      return new Date().toISOString();
    }
  };
}
