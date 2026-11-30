const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export const maintenanceModeEnvironmentKey =
  "NIVEDGE_MAINTENANCE_MODE";

export const maintenanceRetryAfterSeconds = 60;

export function readMaintenanceModeEnvironment(
  environment: NodeJS.ProcessEnv = process.env
): string | undefined {
  return environment[maintenanceModeEnvironmentKey];
}

/**
 * Maintenance mode is intentionally fail-closed for mutations.
 *
 * Unset, blank, or the exact value "false" means writes are allowed.
 * Any other configured value blocks unsafe methods. This prevents a typo
 * such as "tru" from accidentally re-enabling mutations during recovery.
 */
export function isMaintenanceWriteGateEnabled(
  value: string | undefined
): boolean {
  if (value === undefined) return false;
  const normalized = value.trim().toLowerCase();
  return normalized !== "" && normalized !== "false";
}

export function isSafeRequestMethod(method: string): boolean {
  return safeMethods.has(method.trim().toUpperCase());
}

export function shouldBlockMutationForMaintenance(
  method: string,
  maintenanceValue: string | undefined
): boolean {
  return (
    !isSafeRequestMethod(method) &&
    isMaintenanceWriteGateEnabled(maintenanceValue)
  );
}
