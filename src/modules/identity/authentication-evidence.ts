export type SignedAssuranceLevel = "aal1" | "aal2" | "unknown";

export interface SignedAuthenticationMethodReference {
  readonly method: string;
  readonly timestamp: number;
}

export interface SignedAuthenticationEvidence {
  readonly assuranceLevel: SignedAssuranceLevel;
  readonly authenticationMethods: readonly SignedAuthenticationMethodReference[];
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

/**
 * Parses only signed Supabase JWT authentication evidence.
 * Malformed AMR entries fail closed rather than being silently ignored because
 * freshness authorization must consider every signed authentication method.
 */
export function parseSignedAuthenticationEvidence(value: unknown): SignedAuthenticationEvidence | null {
  const claims = record(value);
  if (!claims) return null;
  const assuranceLevel: SignedAssuranceLevel =
    claims.aal === "aal1" || claims.aal === "aal2" ? claims.aal : "unknown";

  if (claims.amr === undefined) {
    return Object.freeze({ assuranceLevel, authenticationMethods: Object.freeze([]) });
  }
  if (!Array.isArray(claims.amr) || claims.amr.length > 32) return null;

  const authenticationMethods: SignedAuthenticationMethodReference[] = [];
  for (const raw of claims.amr) {
    const entry = record(raw);
    if (!entry || typeof entry.method !== "string" || !entry.method ||
        typeof entry.timestamp !== "number" || !Number.isSafeInteger(entry.timestamp) ||
        entry.timestamp < 0) {
      return null;
    }
    authenticationMethods.push(Object.freeze({
      method: entry.method,
      timestamp: entry.timestamp
    }));
  }

  return Object.freeze({
    assuranceLevel,
    authenticationMethods: Object.freeze(authenticationMethods)
  });
}
