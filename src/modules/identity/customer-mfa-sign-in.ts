import { parseCustomerReturnPath } from "./customer-auth-return";

export type CustomerAssuranceLevel = "aal1" | "aal2" | null;

export type CustomerMfaSignInState = {
  error?: string;
};

export function parseCustomerAssuranceLevel(value: unknown): CustomerAssuranceLevel {
  return value === "aal1" || value === "aal2" ? value : null;
}

export function customerSessionNeedsMfa({
  currentLevel,
  verifiedFactorCount,
}: {
  currentLevel: CustomerAssuranceLevel;
  verifiedFactorCount: number;
}): boolean {
  // The live factor list determines enrollment even if assurance metadata is stale.
  return verifiedFactorCount > 0 && currentLevel !== "aal2";
}

export function parseCustomerMfaFactorId(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const factorId = value.trim();
  return factorId.length > 0 && factorId.length <= 200 && /^[A-Za-z0-9_-]+$/.test(factorId)
    ? factorId
    : null;
}

export function parseCustomerTotpCode(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim();
  return /^\d{6}$/.test(code) ? code : null;
}

export function customerMfaSignInHref(
  returnTo: FormDataEntryValue | string | null | undefined
): string {
  const safeReturnTo = parseCustomerReturnPath(returnTo);
  return safeReturnTo === "/dashboard"
    ? "/sign-in/verify"
    : `/sign-in/verify?next=${encodeURIComponent(safeReturnTo)}`;
}
