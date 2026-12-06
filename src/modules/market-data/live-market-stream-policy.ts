export type LiveMarketStreamConnectionDecision =
  | "disabled"
  | "checking_network"
  | "deferred_save_data"
  | "connect";

export interface LiveMarketStreamConnectionContext {
  readonly enabled: boolean;
  readonly clientPolicyReady: boolean;
  readonly saveData: boolean;
  readonly userRequested: boolean;
}

/**
 * Pure client connection policy for the shared public live market stream.
 *
 * Precedence:
 * 1. a product/environment disable is absolute;
 * 2. no WebSocket opens until the client network preference is known;
 * 3. explicit user action may override Data Saver for this component instance;
 * 4. otherwise Data Saver pauses the continuous stream;
 * 5. normal mode connects.
 */
export function decideLiveMarketStreamConnection(
  context: LiveMarketStreamConnectionContext
): LiveMarketStreamConnectionDecision {
  if (!context.enabled) return "disabled";
  if (!context.clientPolicyReady) return "checking_network";
  if (context.userRequested) return "connect";
  if (context.saveData) return "deferred_save_data";
  return "connect";
}
