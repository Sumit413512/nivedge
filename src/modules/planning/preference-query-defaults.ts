export type PlanningAlertDirection = "above" | "below";

export function readPlanningDefaultQuantity(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{1,7}$/.test(value.trim())) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 1_000_000
    ? parsed
    : undefined;
}

export function readPlanningAlertDirection(
  value: unknown
): PlanningAlertDirection | undefined {
  return value === "above" || value === "below" ? value : undefined;
}
