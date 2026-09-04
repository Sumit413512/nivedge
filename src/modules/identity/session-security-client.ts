"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export type SessionRevocationScope = "local" | "others" | "global";

export class SessionRevocationError extends Error {
  constructor(readonly scope: SessionRevocationScope, cause?: unknown) {
    super(`Session revocation failed for scope: ${scope}.`, { cause });
    this.name = "SessionRevocationError";
  }
}

/**
 * Revokes Supabase Auth sessions using explicit scope semantics. This helper
 * never reads, returns, logs, or persists access/refresh tokens.
 */
export async function revokeSessions(scope: SessionRevocationScope): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.auth.signOut({ scope });
  if (error) throw new SessionRevocationError(scope, error);
}

export const signOutCurrentSession = () => revokeSessions("local");
export const signOutOtherSessions = () => revokeSessions("others");
export const signOutAllSessions = () => revokeSessions("global");
