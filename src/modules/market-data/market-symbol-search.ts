import { indianOptionsUnderlyings } from "../../domain/options-market-data";
import { cryptoMarketAssets } from "./crypto-market-catalog";
import { fxPairCatalog } from "./fx-pair-catalog";
import { indexMarketNames } from "./index-market-catalog";

export type MarketSymbolSearchKind = "index" | "crypto" | "fx";
export type MarketSymbolSearchGroup = "Index" | "Crypto" | "FX";

export interface MarketSymbolSearchResult {
  readonly id: string;
  readonly kind: MarketSymbolSearchKind;
  readonly symbol: string;
  readonly label: string;
  readonly detail: string;
  readonly group: MarketSymbolSearchGroup;
  readonly href: string;
}

interface MarketSymbolSearchEntry extends MarketSymbolSearchResult {
  readonly aliases: readonly string[];
}

function compact(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

const entries: MarketSymbolSearchEntry[] = [
  ...indianOptionsUnderlyings.map((symbol) => ({
    id: `index:${symbol}`,
    kind: "index" as const,
    symbol,
    label: symbol,
    detail: `${indexMarketNames[symbol]} · Indian index`,
    group: "Index" as const,
    href: `/markets?symbol=${encodeURIComponent(symbol)}`,
    aliases: [indexMarketNames[symbol], "Indian index", "NSE index"]
  })),
  ...cryptoMarketAssets.map((asset) => ({
    id: `crypto:${asset.symbol}`,
    kind: "crypto" as const,
    symbol: asset.symbol,
    label: asset.symbol,
    detail: `${asset.name} · Kraken spot`,
    group: "Crypto" as const,
    href: `/markets/crypto?symbol=${encodeURIComponent(asset.symbol)}`,
    aliases: [
      asset.name,
      asset.base,
      `${asset.base}/${asset.quote}`,
      "Kraken",
      "crypto"
    ]
  })),
  ...fxPairCatalog.map((pair) => ({
    id: `fx:${pair.code}`,
    kind: "fx" as const,
    symbol: pair.code,
    label: `${pair.base}/${pair.quote}`,
    detail: `${pair.label} · ECB reference`,
    group: "FX" as const,
    href: `/markets/fx?pair=${encodeURIComponent(pair.code)}`,
    aliases: [
      pair.code,
      pair.label,
      pair.base,
      pair.quote,
      "forex",
      "ECB reference"
    ]
  }))
];

export const marketSymbolSearchCatalog: readonly MarketSymbolSearchEntry[] =
  Object.freeze(entries.map((entry) => Object.freeze(entry)));

function matchScore(entry: MarketSymbolSearchEntry, query: string): number | null {
  const symbol = compact(entry.symbol);
  const label = compact(entry.label);
  const aliases = entry.aliases.map(compact);

  if (symbol === query) return 0;
  if (symbol.startsWith(query)) return 1;
  if (label === query || aliases.some((alias) => alias === query)) return 2;
  if (label.startsWith(query) || aliases.some((alias) => alias.startsWith(query))) return 3;
  if (
    symbol.includes(query) ||
    label.includes(query) ||
    aliases.some((alias) => alias.includes(query))
  ) {
    return 4;
  }
  return null;
}

export function searchMarketSymbols(
  queryInput: string,
  limitInput = 6
): readonly MarketSymbolSearchResult[] {
  if (typeof queryInput !== "string" || queryInput.length > 64) return [];
  const query = compact(queryInput);
  if (!query) return [];

  const limit = Number.isSafeInteger(limitInput)
    ? Math.min(8, Math.max(1, limitInput))
    : 6;

  return marketSymbolSearchCatalog
    .map((entry, order) => ({
      entry,
      order,
      score: matchScore(entry, query)
    }))
    .filter(
      (candidate): candidate is {
        entry: MarketSymbolSearchEntry;
        order: number;
        score: number;
      } => candidate.score !== null
    )
    .sort((left, right) =>
      left.score - right.score ||
      left.order - right.order ||
      left.entry.symbol.localeCompare(right.entry.symbol)
    )
    .slice(0, limit)
    .map(({ entry }) => ({
      id: entry.id,
      kind: entry.kind,
      symbol: entry.symbol,
      label: entry.label,
      detail: entry.detail,
      group: entry.group,
      href: entry.href
    }));
}
