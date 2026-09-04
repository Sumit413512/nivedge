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
    | "enroll"
    | "challenge"
    | "verify"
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
  if (!/^\d{6}$/.test(normalized)) {
    throw new TypeError("TOTP code must contain exactly 6 digits.");
  }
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
export async function beginTotpEnrollment(
  friendlyName = "Nivedge authenticator"
): Promise<TotpEnrollmentMaterial> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: friendlyName.trim() || "Nivedge authenticator"
  });

  if (error) throw new MfaOperationError("enroll", error);

  return {
    factorId: data.id,
    friendlyName: data.friendly_name ?? undefined,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri
  };
}

export async function createTotpChallenge(factorId: string): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.auth.mfa.challenge({
    factorId: requireIdentifier(factorId, "factorId")
  });

  if (error) throw new MfaOperationError("challenge", error);
  return data.id;
}

/**
 * A successful verification causes Supabase Auth to promote/refresh the current
 * session. Sensitive Nivedge actions still re-check signed AAL/AMR server-side;
 * this client result is never itself authorization evidence.
 */
export async function verifyTotpChallenge(input: {
  factorId: string;
  challengeId: string;
  code: string;
}): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.auth.mfa.verify({
    factorId: requireIdentifier(input.factorId, "factorId"),
    challengeId: requireIdentifier(input.challengeId, "challengeId"),
    code: requireTotpCode(input.code)
  });

  if (error) throw new MfaOperationError("verify", error);
}

export async function listVerifiedTotpFactors(): Promise<readonly TotpFactorSummary[]> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.auth.mfa.listFactors();

  if (error) throw new MfaOperationError("list_factors", error);

  return data.totp
    .filter((factor) => factor.status === "verified")
    .map((factor) => ({
      factorId: factor.id,
      friendlyName: factor.friendly_name ?? undefined,
      status: factor.status
    }));
}

export async function getMfaAssuranceState(): Promise<MfaAssuranceState> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (error) throw new MfaOperationError("assurance_level", error);

  return {
    currentLevel: normalizeAssuranceLevel(data.currentLevel),
    nextLevel: normalizeAssuranceLevel(data.nextLevel)
  };
}
