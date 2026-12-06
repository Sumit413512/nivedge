export function parseNivedgeAdminEmails(value: string | undefined): readonly string[] {
  if (!value) return [];
  const emails = value
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  return [...new Set(emails)].slice(0, 20);
}

export function isNivedgeAdminEmail(
  email: string | null | undefined,
  configuredAllowlist: string | undefined
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return parseNivedgeAdminEmails(configuredAllowlist).includes(normalized);
}
