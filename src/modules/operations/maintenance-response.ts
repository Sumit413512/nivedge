import { NextResponse } from "next/server";
import {
  maintenanceRetryAfterSeconds,
  readMaintenanceModeEnvironment,
  shouldBlockMutationForMaintenance
} from "./maintenance";

export function maintenanceMutationResponse(
  request: Request
): NextResponse | null {
  if (
    !shouldBlockMutationForMaintenance(
      request.method,
      readMaintenanceModeEnvironment()
    )
  ) {
    return null;
  }

  return NextResponse.json(
    { error: "maintenance_mode" },
    {
      status: 503,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": String(maintenanceRetryAfterSeconds),
        "Vary": "Cookie",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}
