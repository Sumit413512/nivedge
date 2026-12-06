import "server-only";

import { customerAuthTurnstileAction } from "./turnstile-contract";

const siteverifyEndpoint =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const customerAuthRehearsalSiteKey = "1x00000000000000000000AA";

type TurnstileVerificationResponse = {
  readonly success?: boolean;
  readonly hostname?: string;
  readonly action?: string;
  readonly "error-codes"?: readonly string[];
};

function isCustomerAuthRehearsal(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_APP_ENV === "nivedge-auth-rehearsal" &&
    process.env.NIVEDGE_TURNSTILE_SITE_KEY === customerAuthRehearsalSiteKey
  );
}

function productionTurnstileSecret(): string | null {
  const secret = process.env.NIVEDGE_TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !/^[A-Za-z0-9_-]{20,128}$/.test(secret)) return null;
  if (/^[123]x0{20,}(AA|AB|BB|FF)$/.test(secret)) return null;
  return secret;
}

export function isProductionTurnstileConfigured(): boolean {
  return Boolean(productionTurnstileSecret());
}

export async function verifyCustomerTurnstile(input: {
  readonly token: string;
  readonly expectedHostname: string;
}): Promise<boolean> {
  if (!input.token || input.token.length > 2048) return false;

  if (isCustomerAuthRehearsal()) {
    return true;
  }

  const secret = productionTurnstileSecret();
  if (!secret) return false;

  try {
    const response = await fetch(siteverifyEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret,
        response: input.token
      }).toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000)
    });

    if (!response.ok) return false;

    const result = (await response.json()) as TurnstileVerificationResponse;
    return (
      result.success === true &&
      result.hostname?.toLowerCase() === input.expectedHostname.toLowerCase() &&
      result.action === customerAuthTurnstileAction
    );
  } catch {
    return false;
  }
}
