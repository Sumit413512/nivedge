export const zerodhaMarketTickEventName = "nivedge:zerodha-market-tick";

export interface ZerodhaMarketTickEventDetail {
  readonly instrument: string;
  readonly instrumentToken: number;
  readonly lastPrice: number;
  readonly browserReceivedAt: string;
  readonly relayReceivedAt: string;
  readonly exchangeTimestamp: string | null;
  readonly orderSubmission: "disabled";
  readonly persistence: "none";
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function readZerodhaMarketTickEventDetail(
  value: unknown
): ZerodhaMarketTickEventDetail | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.instrument !== "string" || raw.instrument.length < 3 || raw.instrument.length > 96 ||
      !Number.isSafeInteger(raw.instrumentToken) || Number(raw.instrumentToken) <= 0 ||
      typeof raw.lastPrice !== "number" || !Number.isFinite(raw.lastPrice) || raw.lastPrice <= 0 ||
      !validTimestamp(raw.browserReceivedAt) ||
      !validTimestamp(raw.relayReceivedAt) ||
      !(raw.exchangeTimestamp === null || validTimestamp(raw.exchangeTimestamp)) ||
      raw.orderSubmission !== "disabled" ||
      raw.persistence !== "none") {
    return null;
  }
  return Object.freeze({
    instrument: raw.instrument,
    instrumentToken: Number(raw.instrumentToken),
    lastPrice: raw.lastPrice,
    browserReceivedAt: raw.browserReceivedAt,
    relayReceivedAt: raw.relayReceivedAt,
    exchangeTimestamp: raw.exchangeTimestamp as string | null,
    orderSubmission: "disabled",
    persistence: "none"
  });
}
