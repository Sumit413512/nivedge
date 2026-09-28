import type { CanonicalOrderDraft } from "./execution";

export type PaperFollowStatus =
  | "draft"
  | "awaiting_market_data"
  | "active"
  | "completed"
  | "cancelled"
  | "expired";

/** One user-selected paper follow of one immutable published opportunity version. */
export interface PaperFollowRequest {
  id: string;
  userId: string;
  opportunityVersionId: string;
  status: PaperFollowStatus;
  orderDraft: CanonicalOrderDraft;
  createdAt: string;
  expiresAt: string;
}

/**
 * A paper fill is a simulation artifact. It is invalid without an explicit
 * market-data source reference and versioned methodology. It is never broker evidence.
 */
export interface PaperFillEvidence {
  paperFollowRequestId: string;
  executionMode: "paper";
  methodologyVersion: string;
  marketDataSourceReference: string;
  referenceTimestamp: string;
  simulatedFillTimestamp: string;
  simulatedFillPrice: number;
  quantity: number;
  assumptions: readonly string[];
}

const ISO_8601_TIMESTAMP_WITH_TIMEZONE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-](\d{2}):(\d{2}))$/;

function requireText(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new TypeError(`${name} is required.`);
  return normalized;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function requireIso8601Timestamp(value: string, name: string): string {
  const normalized = requireText(value, name);
  const match = ISO_8601_TIMESTAMP_WITH_TIMEZONE.exec(normalized);

  if (!match) {
    throw new TypeError(
      `${name} must be a valid ISO 8601 timestamp with an explicit timezone.`
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const offsetHour = match[9] === undefined ? 0 : Number(match[9]);
  const offsetMinute = match[10] === undefined ? 0 : Number(match[10]);

  const validCalendarDate =
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month);

  const validClockTime =
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59 &&
    second >= 0 &&
    second <= 59;

  const validTimezoneOffset =
    offsetHour >= 0 &&
    offsetHour <= 23 &&
    offsetMinute >= 0 &&
    offsetMinute <= 59;

  if (!validCalendarDate || !validClockTime || !validTimezoneOffset) {
    throw new TypeError(
      `${name} must be a valid ISO 8601 timestamp with an explicit timezone.`
    );
  }

  return normalized;
}

export function createPaperFillEvidence(input: PaperFillEvidence): PaperFillEvidence {
  if (input.executionMode !== "paper") {
    throw new TypeError("Paper fill evidence must use executionMode=paper.");
  }

  if (!Number.isFinite(input.simulatedFillPrice) || input.simulatedFillPrice <= 0) {
    throw new TypeError("simulatedFillPrice must be a finite number greater than zero.");
  }

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new TypeError("quantity must be a finite number greater than zero.");
  }

  return {
    ...input,
    methodologyVersion: requireText(input.methodologyVersion, "methodologyVersion"),
    marketDataSourceReference: requireText(
      input.marketDataSourceReference,
      "marketDataSourceReference"
    ),
    referenceTimestamp: requireIso8601Timestamp(
      input.referenceTimestamp,
      "referenceTimestamp"
    ),
    simulatedFillTimestamp: requireIso8601Timestamp(
      input.simulatedFillTimestamp,
      "simulatedFillTimestamp"
    )
  };
}
