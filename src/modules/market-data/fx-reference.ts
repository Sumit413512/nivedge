import { isExternalMarketDataDisabled } from "./external-data-policy";

export const fxCurrencies = ["INR", "USD", "GBP", "JPY", "CHF", "AUD", "CAD", "SGD"] as const;
export type FxCurrency = (typeof fxCurrencies)[number];
export interface FxReference {
  readonly currency: FxCurrency;
  readonly date: string;
  readonly rate: number;
}
export interface FxSnapshot {
  readonly status: "available" | "partial" | "unavailable" | "disabled";
  readonly rows: readonly FxReference[];
}
const endpoint = "https://api.frankfurter.dev/v2/rates?base=EUR&quotes=" + fxCurrencies.join(",") + "&providers=ECB";
const dayMs = 86_400_000;

function isCurrency(value: unknown): value is FxCurrency {
  return typeof value === "string" && (fxCurrencies as readonly string[]).includes(value);
}

export function parseFxReferences(payload: unknown, nowMs: number): FxSnapshot {
  if (!Array.isArray(payload) || payload.length > 32 || !Number.isFinite(nowMs)) return { status: "unavailable", rows: [] };
  const seen = new Set<FxCurrency>();
  const rows: FxReference[] = [];
  for (const value of payload) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const raw = value as Record<string, unknown>;
    if (raw.base !== "EUR" || !isCurrency(raw.quote) || typeof raw.date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || typeof raw.rate !== "number" ||
        !Number.isFinite(raw.rate) || raw.rate <= 0 || raw.rate > 1_000_000) continue;
    const date = Date.parse(raw.date + "T00:00:00Z");
    if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== raw.date ||
        date > nowMs || nowMs - date > 7 * dayMs) continue;
    // Duplicate identities are ambiguous; reject the entire snapshot.
    if (seen.has(raw.quote)) return { status: "unavailable", rows: [] };
    seen.add(raw.quote);
    rows.push({ currency: raw.quote, date: raw.date, rate: raw.rate });
  }
  rows.sort((a, b) => fxCurrencies.indexOf(a.currency) - fxCurrencies.indexOf(b.currency));
  return { status: rows.length === fxCurrencies.length ? "available" : rows.length ? "partial" : "unavailable", rows };
}

/** Daily reference rates, not executable FX quotes. No user data or credentials are sent. */
export async function readFxReferences(
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
  disabled = isExternalMarketDataDisabled()
): Promise<FxSnapshot> {
  if (disabled) return { status: "disabled", rows: [] };
  try {
    const response = await fetcher(endpoint, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4500)
    });
    if (!response.ok) return { status: "unavailable", rows: [] };
    return parseFxReferences(await response.json(), now());
  } catch {
    return { status: "unavailable", rows: [] };
  }
}
