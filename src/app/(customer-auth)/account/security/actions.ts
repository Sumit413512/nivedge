"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  isCustomerAuthIdentityAllowedForRuntime,
  requireCustomerAuthAction
} from "@/modules/identity/customer-auth-server";
import { customerFactorRemovalCandidate } from "@/modules/identity/customer-factor-removal-policy";

export interface CustomerSecurityFactor {
  factorId: string;
  friendlyName: string;
  status: string;
  removalAllowed: boolean;
}

export interface CustomerSecuritySnapshot {
  currentLevel: "aal1" | "aal2" | null;
  nextLevel: "aal1" | "aal2" | null;
  factors: readonly CustomerSecurityFactor[];
}

type SecurityResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; error: "invalid" | "failed" | "verify_required" | "last_factor" | "removal_changed" };

function level(value: unknown): "aal1" | "aal2" | null {
  return value === "aal1" || value === "aal2" ? value : null;
}

function factorId(value: string): string | null {
  const id = value.trim();
  return id.length > 0 && id.length <= 200 && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

async function customerClient() {
  const config = await requireCustomerAuthAction();
  if (!areExtendedCustomerAccountFeaturesEnabled(config)) redirect("/account");
  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)) {
    redirect("/sign-in");
  }
  return client;
}

async function removeUnverifiedCustomerTotpFactors(client: Awaited<ReturnType<typeof customerClient>>): Promise<void> {
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) throw new Error("security_state_unavailable");
  const pending = listed.data.all.filter(
    (factor) => factor.factor_type === "totp" && factor.status === "unverified"
  );
  for (const factor of pending) {
    const removed = await client.auth.mfa.unenroll({ factorId: factor.id });
    if (removed.error) throw new Error("pending_factor_cleanup_failed");
  }
}

async function securitySnapshot(client: Awaited<ReturnType<typeof customerClient>>): Promise<CustomerSecuritySnapshot> {
  const [assurance, factors] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors()
  ]);
  if (assurance.error || factors.error) throw new Error("security_state_unavailable");
  const verifiedFactors = factors.data.totp.filter((factor) => factor.status === "verified");
  const removalCandidate = customerFactorRemovalCandidate(verifiedFactors.map((factor) => factor.id));
  return {
    currentLevel: level(assurance.data.currentLevel),
    nextLevel: level(assurance.data.nextLevel),
    factors: verifiedFactors.map((factor) => ({
      factorId: factor.id,
      friendlyName: factor.friendly_name ?? "Nivedge authenticator",
      status: factor.status,
      removalAllowed: factor.id === removalCandidate
    }))
  };
}

export async function readCustomerSecurity(): Promise<SecurityResult<CustomerSecuritySnapshot>> {
  try {
    return { ok: true, value: await securitySnapshot(await customerClient()) };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function beginCustomerTotp(friendlyName: string): Promise<SecurityResult<{ factorId: string; secret: string }>> {
  const name = friendlyName.trim();
  if (!name || name.length > 64) return { ok: false, error: "invalid" };
  try {
    const client = await customerClient();
    const current = await securitySnapshot(client);
    if (current.factors.length > 0 && current.currentLevel !== "aal2") return { ok: false, error: "verify_required" };
    await removeUnverifiedCustomerTotpFactors(client);
    const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: name });
    if (error) return { ok: false, error: "failed" };
    return { ok: true, value: { factorId: data.id, secret: data.totp.secret } };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function verifyCustomerTotp(idValue: string, codeValue: string): Promise<SecurityResult<CustomerSecuritySnapshot>> {
  const id = factorId(idValue);
  const code = codeValue.trim();
  if (!id || !/^\d{6}$/.test(code)) return { ok: false, error: "invalid" };
  try {
    const client = await customerClient();
    const current = await securitySnapshot(client);
    if (current.factors.length > 0 && current.currentLevel !== "aal2") return { ok: false, error: "verify_required" };
    const listed = await client.auth.mfa.listFactors();
    if (listed.error) return { ok: false, error: "failed" };
    if (!listed.data.all.some((factor) => factor.id === id && factor.factor_type === "totp" && factor.status === "unverified")) {
      return { ok: false, error: "invalid" };
    }
    const challenge = await client.auth.mfa.challenge({ factorId: id });
    if (challenge.error) return { ok: false, error: "failed" };
    const verified = await client.auth.mfa.verify({ factorId: id, challengeId: challenge.data.id, code });
    if (verified.error) return { ok: false, error: "failed" };
    const updated = await securitySnapshot(client);
    return updated.currentLevel === "aal2" && updated.factors.some((factor) => factor.factorId === id)
      ? { ok: true, value: updated }
      : { ok: false, error: "failed" };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function verifyCustomerSessionTotp(idValue: string, codeValue: string): Promise<SecurityResult<CustomerSecuritySnapshot>> {
  const id = factorId(idValue);
  const code = codeValue.trim();
  if (!id || !/^\d{6}$/.test(code)) return { ok: false, error: "invalid" };
  try {
    const client = await customerClient();
    const current = await securitySnapshot(client);
    if (!current.factors.some((factor) => factor.factorId === id)) return { ok: false, error: "invalid" };
    if (current.currentLevel === "aal2") return { ok: true, value: current };
    if (current.currentLevel !== "aal1" || current.nextLevel !== "aal2") return { ok: false, error: "invalid" };
    const challenge = await client.auth.mfa.challenge({ factorId: id });
    if (challenge.error) return { ok: false, error: "failed" };
    const verified = await client.auth.mfa.verify({ factorId: id, challengeId: challenge.data.id, code });
    if (verified.error) return { ok: false, error: "failed" };
    const updated = await securitySnapshot(client);
    return updated.currentLevel === "aal2"
      ? { ok: true, value: updated }
      : { ok: false, error: "failed" };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function cancelCustomerTotp(idValue: string): Promise<SecurityResult<CustomerSecuritySnapshot>> {
  const id = factorId(idValue);
  if (!id) return { ok: false, error: "invalid" };
  try {
    const client = await customerClient();
    const listed = await client.auth.mfa.listFactors();
    if (listed.error) return { ok: false, error: "failed" };
    const pending = listed.data.all.find((item) => item.id === id && item.factor_type === "totp");
    if (pending?.status === "unverified") {
      const removed = await client.auth.mfa.unenroll({ factorId: id });
      if (removed.error) return { ok: false, error: "failed" };
    }
    return { ok: true, value: await securitySnapshot(client) };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function removeCustomerTotp(idValue: string): Promise<SecurityResult<CustomerSecuritySnapshot>> {
  const id = factorId(idValue);
  if (!id) return { ok: false, error: "invalid" };
  try {
    const client = await customerClient();
    const current = await securitySnapshot(client);
    if (current.currentLevel !== "aal2") return { ok: false, error: "verify_required" };
    if (!current.factors.some((factor) => factor.factorId === id)) return { ok: false, error: "invalid" };
    if (current.factors.length <= 1) return { ok: false, error: "last_factor" };
    if (!current.factors.some((factor) => factor.factorId === id && factor.removalAllowed)) {
      return { ok: false, error: "removal_changed" };
    }
    const removed = await client.auth.mfa.unenroll({ factorId: id });
    if (removed.error) return { ok: false, error: "failed" };
    return { ok: true, value: await securitySnapshot(client) };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function revokeCustomerSessions(scope: "local" | "others" | "global"): Promise<SecurityResult<{ signedOut: boolean }>> {
  if (!(["local", "others", "global"] as const).includes(scope)) return { ok: false, error: "invalid" };
  try {
    const client = await customerClient();
    if (scope !== "local") {
      const current = await securitySnapshot(client);
      if (current.factors.length > 0 && current.currentLevel !== "aal2") {
        return { ok: false, error: "verify_required" };
      }
    }
    const { error } = await client.auth.signOut({ scope });
    if (error) return { ok: false, error: "failed" };
    return { ok: true, value: { signedOut: scope !== "others" } };
  } catch {
    return { ok: false, error: "failed" };
  }
}
