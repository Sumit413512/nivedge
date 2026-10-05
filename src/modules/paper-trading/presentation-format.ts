export type PaperTradePresentationTone =
  | "neutral"
  | "pending"
  | "active"
  | "positive"
  | "negative";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short"
});

export function formatPaperMoney(value: number): string {
  return currencyFormatter.format(value);
}

export function formatPaperNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatPaperPercent(value: number): string {
  return `${numberFormatter.format(value)}%`;
}

export function formatPaperIst(timestamp: string): string {
  return `${dateTimeFormatter.format(new Date(timestamp))} IST`;
}

export function paperPnlTone(value: number): PaperTradePresentationTone {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "neutral";
}
