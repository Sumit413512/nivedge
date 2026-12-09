export const defaultCustomerReturnPath = "/dashboard";

const blockedReturnPrefixes = [
  "/api",
  "/development",
  "/sign-in",
  "/register"
] as const;

/**
 * Accepts only same-site relative destinations.
 *
 * Authorization remains the responsibility of the destination route; this
 * helper only prevents external redirects, auth loops and API/development
 * destinations from being used as post-auth navigation targets.
 */
export function parseCustomerReturnPath(
  value: FormDataEntryValue | string | null | undefined
): string {
  if (typeof value !== "string") return defaultCustomerReturnPath;
  const candidate = value.trim();
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate) ||
    /%(?:0[0-9a-f]|1[0-9a-f]|7f|2f|5c)/i.test(candidate)
  ) {
    return defaultCustomerReturnPath;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate, "https://nivedge.invalid");
  } catch {
    return defaultCustomerReturnPath;
  }

  if (parsed.origin !== "https://nivedge.invalid") return defaultCustomerReturnPath;
  if (blockedReturnPrefixes.some((prefix) =>
    parsed.pathname === prefix || parsed.pathname.startsWith(prefix + "/")
  )) {
    return defaultCustomerReturnPath;
  }

  return parsed.pathname + parsed.search + parsed.hash;
}

export function customerAuthHref(
  intent: "register" | "sign-in",
  returnTo: string | null | undefined
): string {
  const safeReturnTo = parseCustomerReturnPath(returnTo);
  const base = intent === "register" ? "/register" : "/sign-in";
  return safeReturnTo === defaultCustomerReturnPath
    ? base
    : base + "?next=" + encodeURIComponent(safeReturnTo);
}
