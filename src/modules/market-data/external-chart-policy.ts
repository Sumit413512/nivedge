export type ExternalChartLoadDecision =
  | "blocked_rehearsal"
  | "deferred_save_data"
  | "waiting_for_viewport"
  | "load";

export interface ExternalChartLoadContext {
  readonly isolatedRehearsal: boolean;
  readonly saveData: boolean;
  readonly nearViewport: boolean;
  readonly userRequested: boolean;
}

/**
 * Pure loading policy for third-party market-chart modules.
 *
 * Precedence:
 * 1. isolated product rehearsal never loads external widgets;
 * 2. explicit user request may override Data Saver / viewport deferral;
 * 3. Data Saver requires explicit user action;
 * 4. otherwise load only when the chart is near the viewport.
 */
export function decideExternalChartLoad(
  context: ExternalChartLoadContext
): ExternalChartLoadDecision {
  if (context.isolatedRehearsal) return "blocked_rehearsal";
  if (context.userRequested) return "load";
  if (context.saveData) return "deferred_save_data";
  if (!context.nearViewport) return "waiting_for_viewport";
  return "load";
}
