import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AssuranceLevel = "aal1" | "aal2" | "unknown";

export interface AuthenticationMethodReference {
  method: string;
  timestamp: number;
}

export interface VerifiedIdentity {
  userId: string;
  email?: string;
  assuranceLevel: AssuranceLevel;
  authenticationMethods: readonly AuthenticationMethodReference[];
  appMetadata: Readonly<Record<string, unknown>>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parseAuthenticationMethods(value: unknown): AuthenticationMethodReference[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    const record = asRecord(entry);
    const method = record.method;
    const timestamp = record.timestamp;

    if (
      typeof method !== "string" ||
      typeof timestamp !== "number" ||
      !Number.isFinite(timestamp) ||
      timestamp < 0
    ) {
      return [];
    }

    return [{ method, timestamp }];
  });
}

/**
 * Returns a cryptographically verified request identity from Supabase Auth.
 * This function never uses getSession() as an authorization source.
 */
export async function getVerifiedIdentity(): Promise<VerifiedIdentity | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) return null;

  const claims = data.claims as Record<string, unknown>;
  const aal = claims.aal;

  return {
    userId: String(claims.sub),
    email: typeof claims.email === "string" ? claims.email : undefined,
    assuranceLevel: aal === "aal1" || aal === "aal2" ? aal : "unknown",
    authenticationMethods: parseAuthenticationMethods(claims.amr),
    appMetadata: asRecord(claims.app_metadata)
  };
}

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("A verified authenticated identity is required.");
    this.name = "AuthenticationRequiredError";
  }
}

export async function requireVerifiedIdentity(): Promise<VerifiedIdentity> {
  const identity = await getVerifiedIdentity();
  if (!identity) throw new AuthenticationRequiredError();
  return identity;
}
