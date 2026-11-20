"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export interface TotpEnrollmentMaterial {
  factorId: string;
  friendlyName?: string;
  qrCode: string;
  secret: string;
  uri: string;
}

export interface TotpFactorSummary {
  factorId: string;
  friendlyName?: string;
  status: string;
}

export interface MfaAssuranceState {
  currentLevel: "aal1" | "aal2" | null;
  nextLevel: "aal1" | "aal2" | null;
}

export class MfaOperationError extends Error {
  readonly operation:
    | "cancel_enrollment"
    | "enroll"
    | "challenge"
    | "verify"
    | "unenroll"
    | "list_factors"
    | "assurance_level";

  constructor(operation: MfaOperationError["operation"], cause?: unknown) {
    super(`MFA operation failed: ${operation}.`, { cause });
    this.name = "MfaOperationError";
    this.operation = operation;
  }
}

function requireIdentifier(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new TypeError(`${name} is required.`);
  return normalized;
}

function requireTotpCode(value: string): string {
  const normalized = value.trim();
  if (!/^\d{6}$/.test(normalized)) throw new TypeError("TOTP code must contain exactly 6 digits.");
  return normalized;
}

function normalizeAssuranceLevel(value: unknown): "aal1" | "aal2" | null {
  return value === "aal1" || value === "aal2" ? value : null;
}

/**
 * Starts Supabase TOTP enrollment and returns ephemeral enrollment material.
 * `secret`, `uri` and `qrCode` must stay in transient UI memory only: never log,
 * persist, add to analytics, or send to Nivedge application tables.
 */
export async function beginTotpEnrollment(friendlyName = "Nivedge authenticator", supabase = createSupabaseBrowserClient()): Promise<TotpEnrollmentMaterial> {
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: friendlyName.trim() || "Nivedge authenticator" });
  if (error) throw new MfaOperationError("enroll", error);
  return { factorId: data.id, friendlyName: data.friendly_name ?? undefined, qrCode: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
}

export async function createTotpChallenge(factorId: string, supabase = createSupabaseBrowserClient()): Promise<string> {
  const { data, error } = await supabase.auth.mfa.challenge({ factorId: requireIdentifier(factorId, "factorId") });
  if (error) throw new MfaOperationError("challenge", error);
  return data.id;
}

/** A successful client verification is never itself Nivedge authorization evidence. */
export async function verifyTotpChallenge(input: { factorId: string; challengeId: string; code: string }, supabase = createSupabaseBrowserClient()): Promise<void> {
  const { error } = await supabase.auth.mfa.verify({ factorId: requireIdentifier(input.factorId, "factorId"), challengeId: requireIdentifier(input.challengeId, "challengeId"), code: requireTotpCode(input.code) });
  if (error) throw new MfaOperationError("verify", error);
}

/** Factor removal belongs to an authenticated security-management flow and requires explicit UI confirmation. */
export async function unenrollTotpFactor(factorId: string, supabase = createSupabaseBrowserClient()): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId: requireIdentifier(factorId, "factorId") });
  if (error) throw new MfaOperationError("unenroll", error);
}

export async function discardPendingTotpEnrollment(
  factorId: string,
  supabase = createSupabaseBrowserClient(),
): Promise<"discarded" | "verified"> {
  const id = requireIdentifier(factorId, "factorId");
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new MfaOperationError("cancel_enrollment", error);
  const factor = data.all.find((item) => item.id === id && item.factor_type === "totp");
  if (!factor) return "discarded";
  // A verification may have succeeded even when its response did not arrive.
  if (factor.status !== "unverified") return "verified";
  await unenrollTotpFactor(id, supabase);
  return "discarded";
}

export async function listVerifiedTotpFactors(supabase = createSupabaseBrowserClient()): Promise<readonly TotpFactorSummary[]> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new MfaOperationError("list_factors", error);
  return data.totp.filter((factor) => factor.status === "verified").map((factor) => ({ factorId: factor.id, friendlyName: factor.friendly_name ?? undefined, status: factor.status }));
}

export async function getMfaAssuranceState(supabase = createSupabaseBrowserClient()): Promise<MfaAssuranceState> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new MfaOperationError("assurance_level", error);
  return { currentLevel: normalizeAssuranceLevel(data.currentLevel), nextLevel: normalizeAssuranceLevel(data.nextLevel) };
}
