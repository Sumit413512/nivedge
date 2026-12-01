import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseSignedAuthenticationEvidence } from "./authentication-evidence";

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

/**
 * Returns a cryptographically verified request identity from Supabase Auth.
 * This function never uses getSession() as an authorization source.
 */
export async function getVerifiedIdentity(): Promise<VerifiedIdentity | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) return null;

  const claims = data.claims as Record<string, unknown>;
  const evidence = parseSignedAuthenticationEvidence(claims);
  if (!evidence) return null;

  return {
    userId: String(claims.sub),
    email: typeof claims.email === "string" ? claims.email : undefined,
    assuranceLevel: evidence.assuranceLevel,
    authenticationMethods: evidence.authenticationMethods,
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
