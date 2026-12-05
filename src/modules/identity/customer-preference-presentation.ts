import { requireIso8601Timestamp } from "../../domain/validation";
import type { CustomerTimeZone } from "./customer-preferences";

export interface CustomerTimestampPresentation {
  readonly isoTimestamp: string;
  readonly timeZone: CustomerTimeZone;
  readonly label: string;
}

function partsFor(
  isoTimestamp: string,
  timeZone: CustomerTimeZone,
): Readonly<Record<string, string>> {
  const date = new Date(isoTimestamp);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const result: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") result[part.type] = part.value;
  }
  return result;
}

/**
 * Formats a trusted timestamp for customer-facing account presentation using
 * the already validated, user-controlled display timezone preference.
 *
 * This function is display-only. It must never change persistence timestamps,
 * market-data freshness calculations, trading-session policy or authorization.
 */
export function formatCustomerPreferenceTimestamp(
  rawTimestamp: string,
  timeZone: CustomerTimeZone,
): CustomerTimestampPresentation {
  const isoTimestamp = requireIso8601Timestamp(
    rawTimestamp,
    "customer timestamp",
  );
  const parts = partsFor(isoTimestamp, timeZone);
  if (
    parts.day === undefined ||
    parts.month === undefined ||
    parts.year === undefined ||
    parts.hour === undefined ||
    parts.minute === undefined
  ) {
    throw new TypeError("Customer timestamp could not be formatted.");
  }

  return Object.freeze({
    isoTimestamp,
    timeZone,
    label:
      `${parts.day} ${parts.month} ${parts.year} · ${parts.hour}:${parts.minute} · ${timeZone}`,
  });
}
