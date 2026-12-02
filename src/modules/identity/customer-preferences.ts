export const customerPreferencesMetadataKey = "nivedge_preferences";

export type CustomerTradingStyle =
  | "intraday"
  | "swing"
  | "positional"
  | "mixed";

export type CustomerSegment =
  | "indian_indices"
  | "equities"
  | "options"
  | "crypto_spot"
  | "crypto_perpetual"
  | "forex";

export type CustomerTimeZone =
  | "Asia/Kolkata"
  | "UTC"
  | "Asia/Singapore"
  | "Europe/London"
  | "America/New_York";

export type CustomerThemePreference = "system" | "light" | "dark";
export type CustomerAlertDirection = "above" | "below";

export interface CustomerPreferencesV1 {
  readonly version: 1;
  readonly tradingStyle: CustomerTradingStyle;
  readonly preferredSegments: readonly CustomerSegment[];
  readonly timeZone: CustomerTimeZone;
  readonly defaultQuantity: number;
  /**
   * Planning default in basis points. This never authorizes or sizes an order.
   */
  readonly riskPerTradeBps: number;
  readonly defaultAlertDirection: CustomerAlertDirection;
  /**
   * User intent only. Background alert delivery is not activated by this field.
   */
  readonly priceAlertNotificationIntent: boolean;
  /**
   * User intent only. No marketing/product message is sent by this field.
   */
  readonly productUpdateIntent: boolean;
  /**
   * Stored preference only until the global design system consumes it.
   */
  readonly theme: CustomerThemePreference;
}

export interface CustomerPreferenceInput {
  readonly tradingStyle: unknown;
  readonly preferredSegments: readonly unknown[];
  readonly timeZone: unknown;
  readonly defaultQuantity: unknown;
  readonly riskPerTradePercent: unknown;
  readonly defaultAlertDirection: unknown;
  readonly priceAlertNotificationIntent: unknown;
  readonly productUpdateIntent: unknown;
  readonly theme: unknown;
}

export type CustomerPreferenceParseResult =
  | { readonly ok: true; readonly value: CustomerPreferencesV1 }
  | {
      readonly ok: false;
      readonly field:
        | "tradingStyle"
        | "preferredSegments"
        | "timeZone"
        | "defaultQuantity"
        | "riskPerTradePercent"
        | "defaultAlertDirection"
        | "theme";
    };

export const customerTradingStyles: readonly CustomerTradingStyle[] =
  Object.freeze(["intraday", "swing", "positional", "mixed"]);

export const customerSegments: readonly CustomerSegment[] = Object.freeze([
  "indian_indices",
  "equities",
  "options",
  "crypto_spot",
  "crypto_perpetual",
  "forex"
]);

export const customerTimeZones: readonly CustomerTimeZone[] = Object.freeze([
  "Asia/Kolkata",
  "UTC",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York"
]);

export const customerThemePreferences: readonly CustomerThemePreference[] =
  Object.freeze(["system", "light", "dark"]);

export const customerAlertDirections: readonly CustomerAlertDirection[] =
  Object.freeze(["above", "below"]);

export const defaultCustomerPreferences: CustomerPreferencesV1 = Object.freeze({
  version: 1 as const,
  tradingStyle: "mixed" as const,
  preferredSegments: Object.freeze([
    "indian_indices" as const,
    "options" as const
  ]),
  timeZone: "Asia/Kolkata" as const,
  defaultQuantity: 1,
  riskPerTradeBps: 100,
  defaultAlertDirection: "above" as const,
  priceAlertNotificationIntent: false,
  productUpdateIntent: false,
  theme: "system" as const
});

const styleSet = new Set<CustomerTradingStyle>(customerTradingStyles);
const segmentSet = new Set<CustomerSegment>(customerSegments);
const timeZoneSet = new Set<CustomerTimeZone>(customerTimeZones);
const themeSet = new Set<CustomerThemePreference>(customerThemePreferences);
const alertDirectionSet = new Set<CustomerAlertDirection>(
  customerAlertDirections
);

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringChoice<T extends string>(
  value: unknown,
  choices: ReadonlySet<T>
): T | null {
  return typeof value === "string" && choices.has(value as T)
    ? (value as T)
    : null;
}

function booleanValue(value: unknown): boolean {
  return value === true || value === "on" || value === "true";
}

function positiveSafeInteger(value: unknown): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d{1,7}$/.test(value.trim())
        ? Number(value)
        : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 1_000_000
    ? parsed
    : null;
}

function riskBasisPoints(value: unknown): number | null {
  const text =
    typeof value === "number"
      ? String(value)
      : typeof value === "string"
        ? value.trim()
        : "";
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(text)) return null;
  const percent = Number(text);
  if (!Number.isFinite(percent) || percent < 0.1 || percent > 5) return null;
  const bps = Math.round(percent * 100);
  return bps >= 10 && bps <= 500 ? bps : null;
}

function readStoredRiskBasisPoints(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 10 &&
    value <= 500
    ? value
    : null;
}

function readStoredSegments(value: unknown): readonly CustomerSegment[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) {
    return null;
  }
  const segments = [
    ...new Set(
      value
        .map((item) => stringChoice(item, segmentSet))
        .filter((item): item is CustomerSegment => item !== null)
    )
  ];
  return segments.length >= 1 && segments.length <= customerSegments.length
    ? Object.freeze(segments)
    : null;
}

function readSubmittedSegments(
  value: readonly unknown[]
): readonly CustomerSegment[] | null {
  if (value.length < 1 || value.length > customerSegments.length) return null;
  const parsed = value.map((item) => stringChoice(item, segmentSet));
  if (parsed.some((item) => item === null)) return null;
  const segments = [...new Set(parsed as CustomerSegment[])];
  return segments.length >= 1 && segments.length <= customerSegments.length
    ? Object.freeze(segments)
    : null;
}

export function hasCustomerPreferencesMetadata(metadata: unknown): boolean {
  const root = record(metadata);
  const stored = record(root?.[customerPreferencesMetadataKey]);
  return stored?.version === 1;
}

export function readCustomerPreferences(
  metadata: unknown
): CustomerPreferencesV1 {
  const root = record(metadata);
  const stored = record(root?.[customerPreferencesMetadataKey]);
  if (!stored || stored.version !== 1) return defaultCustomerPreferences;

  const tradingStyle =
    stringChoice(stored.tradingStyle, styleSet) ??
    defaultCustomerPreferences.tradingStyle;
  const preferredSegments =
    readStoredSegments(stored.preferredSegments) ??
    defaultCustomerPreferences.preferredSegments;
  const timeZone =
    stringChoice(stored.timeZone, timeZoneSet) ??
    defaultCustomerPreferences.timeZone;
  const defaultQuantity =
    positiveSafeInteger(stored.defaultQuantity) ??
    defaultCustomerPreferences.defaultQuantity;
  const riskPerTradeBps =
    readStoredRiskBasisPoints(stored.riskPerTradeBps) ??
    defaultCustomerPreferences.riskPerTradeBps;
  const defaultAlertDirection =
    stringChoice(stored.defaultAlertDirection, alertDirectionSet) ??
    defaultCustomerPreferences.defaultAlertDirection;
  const theme =
    stringChoice(stored.theme, themeSet) ??
    defaultCustomerPreferences.theme;

  return Object.freeze({
    version: 1 as const,
    tradingStyle,
    preferredSegments,
    timeZone,
    defaultQuantity,
    riskPerTradeBps,
    defaultAlertDirection,
    priceAlertNotificationIntent:
      stored.priceAlertNotificationIntent === true,
    productUpdateIntent: stored.productUpdateIntent === true,
    theme
  });
}

export function parseCustomerPreferenceInput(
  input: CustomerPreferenceInput
): CustomerPreferenceParseResult {
  const tradingStyle = stringChoice(input.tradingStyle, styleSet);
  if (!tradingStyle) return { ok: false, field: "tradingStyle" };

  const preferredSegments = readSubmittedSegments(input.preferredSegments);
  if (!preferredSegments) {
    return { ok: false, field: "preferredSegments" };
  }

  const timeZone = stringChoice(input.timeZone, timeZoneSet);
  if (!timeZone) return { ok: false, field: "timeZone" };

  const defaultQuantity = positiveSafeInteger(input.defaultQuantity);
  if (defaultQuantity === null) {
    return { ok: false, field: "defaultQuantity" };
  }

  const riskPerTradeBps = riskBasisPoints(input.riskPerTradePercent);
  if (riskPerTradeBps === null) {
    return { ok: false, field: "riskPerTradePercent" };
  }

  const defaultAlertDirection = stringChoice(
    input.defaultAlertDirection,
    alertDirectionSet
  );
  if (!defaultAlertDirection) {
    return { ok: false, field: "defaultAlertDirection" };
  }

  const theme = stringChoice(input.theme, themeSet);
  if (!theme) return { ok: false, field: "theme" };

  return {
    ok: true,
    value: Object.freeze({
      version: 1 as const,
      tradingStyle,
      preferredSegments,
      timeZone,
      defaultQuantity,
      riskPerTradeBps,
      defaultAlertDirection,
      priceAlertNotificationIntent: booleanValue(
        input.priceAlertNotificationIntent
      ),
      productUpdateIntent: booleanValue(input.productUpdateIntent),
      theme
    })
  };
}

export function riskPercentLabel(preferences: CustomerPreferencesV1): string {
  return (preferences.riskPerTradeBps / 100).toFixed(
    preferences.riskPerTradeBps % 100 === 0 ? 0 : 2
  );
}
