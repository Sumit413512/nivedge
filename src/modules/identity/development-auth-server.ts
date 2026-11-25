import "server-only";
import { getPublicEnv } from "@/lib/config/env";
import { isDevelopmentAuthConfig } from "./development-auth";

export function isDevelopmentAuthEnabled(): boolean {
  try {
    return isDevelopmentAuthConfig(getPublicEnv(), process.env.NODE_ENV);
  } catch {
    return false;
  }
}
