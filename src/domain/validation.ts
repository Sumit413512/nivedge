const ISO_8601_DATE = /^(\\d{4})-(\\d{2})-(\\d{2})$/;
const ISO_8601_TIMESTAMP_WITH_TIMEZONE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-](\d{2}):(\d{2}))$/;

export function requireNonEmptyText(value: string, name: string): string {
  if (typeof value !== "string") {
    throw new TypeError(`${name} must be a non-empty string.`);
  }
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

export function requireIsoDate(value: string, name: string): string {
  const normalized = requireNonEmptyText(value, name);
  const match = ISO_8601_DATE.exec(normalized);
  if (!match) {
    throw new TypeError(`${name} must be a valid YYYY-MM-DD date.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    throw new TypeError(`${name} must be a valid YYYY-MM-DD date.`);
  }

  return normalized;
}

export function requireIso8601Timestamp(value: string, name: string): string {
  const normalized = requireNonEmptyText(value, name);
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

  if (!Number.isFinite(Date.parse(normalized))) {
    throw new TypeError(
      `${name} must be a valid ISO 8601 timestamp with an explicit timezone.`
    );
  }

  return normalized;
}

export function iso8601TimestampMs(value: string, name: string): number {
  const normalized = requireIso8601Timestamp(value, name);
  const parsed = Date.parse(normalized);

  if (!Number.isFinite(parsed)) {
    throw new TypeError(
      `${name} must be a valid ISO 8601 timestamp with an explicit timezone.`
    );
  }

  return parsed;
}
