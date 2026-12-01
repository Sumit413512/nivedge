export interface BrokerPortfolioRow {
  readonly symbol: string;
  readonly exchange: string;
  readonly product: string;
  readonly quantity: number;
  readonly averagePrice: number;
  readonly lastPrice: number;
  readonly pnl: number;
}

export interface BrokerPortfolioInput {
  readonly holdings: readonly BrokerPortfolioRow[];
  readonly positions: readonly BrokerPortfolioRow[];
}

export interface BrokerExposureLeader {
  readonly source: "holding" | "position";
  readonly symbol: string;
  readonly exchange: string;
  readonly product: string;
  readonly quantity: number;
  readonly displayedExposure: number;
  readonly pnl: number;
}

export interface BrokerExchangeExposure {
  readonly exchange: string;
  readonly displayedExposure: number;
  readonly sharePercentage: number;
}

export interface BrokerPortfolioIntelligence {
  readonly holdingsCostValue: number;
  readonly holdingsMarketValue: number;
  readonly holdingsPnl: number;
  readonly positionsPnl: number;
  readonly totalPnl: number;
  readonly grossDisplayedExposure: number;
  readonly netDisplayedExposure: number;
  readonly winners: number;
  readonly losers: number;
  readonly flat: number;
  readonly largestExposure: BrokerExposureLeader | null;
  readonly largestExposureSharePercentage: number;
  readonly exchangeExposure: readonly BrokerExchangeExposure[];
}

const reviewedQuoteExchanges = new Set(["NSE", "BSE", "NFO", "BFO", "MCX", "CDS"]);

function finite(value: number): boolean {
  return Number.isFinite(value);
}

function validRow(row: BrokerPortfolioRow): boolean {
  return typeof row.symbol === "string" &&
    row.symbol.length > 0 &&
    row.symbol.length <= 80 &&
    /^[A-Za-z0-9][A-Za-z0-9._& -]{0,79}$/.test(row.symbol) &&
    typeof row.exchange === "string" &&
    row.exchange.length > 0 &&
    row.exchange.length <= 16 &&
    /^[A-Za-z0-9._& -]+$/.test(row.exchange) &&
    typeof row.product === "string" &&
    row.product.length > 0 &&
    row.product.length <= 16 &&
    /^[A-Za-z0-9._& -]+$/.test(row.product) &&
    finite(row.quantity) &&
    finite(row.averagePrice) &&
    finite(row.lastPrice) &&
    finite(row.pnl) &&
    row.averagePrice >= 0 &&
    row.lastPrice >= 0;
}

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-10 ? 0 : value;
}

function percentage(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 10_000) / 100;
}

export function summarizeBrokerPortfolio(input: BrokerPortfolioInput): BrokerPortfolioIntelligence | null {
  if (!input || !Array.isArray(input.holdings) || !Array.isArray(input.positions) ||
      input.holdings.length > 500 || input.positions.length > 500) {
    return null;
  }

  const exchangeTotals = new Map<string, number>();
  let holdingsCostValue = 0;
  let holdingsMarketValue = 0;
  let holdingsPnl = 0;
  let positionsPnl = 0;
  let grossDisplayedExposure = 0;
  let netDisplayedExposure = 0;
  let winners = 0;
  let losers = 0;
  let flat = 0;
  let largestExposure: BrokerExposureLeader | null = null;

  const consume = (row: BrokerPortfolioRow, source: "holding" | "position") => {
    if (!validRow(row)) return false;
    const signedExposure = row.quantity * row.lastPrice;
    const displayedExposure = Math.abs(signedExposure);
    if (!finite(signedExposure) || !finite(displayedExposure)) return false;

    grossDisplayedExposure += displayedExposure;
    netDisplayedExposure += signedExposure;
    exchangeTotals.set(row.exchange, (exchangeTotals.get(row.exchange) ?? 0) + displayedExposure);

    if (row.pnl > 0) winners += 1;
    else if (row.pnl < 0) losers += 1;
    else flat += 1;

    if (source === "holding") {
      const costValue = Math.abs(row.quantity) * row.averagePrice;
      const marketValue = row.quantity * row.lastPrice;
      if (!finite(costValue) || !finite(marketValue)) return false;
      holdingsCostValue += costValue;
      holdingsMarketValue += marketValue;
      holdingsPnl += row.pnl;
    } else {
      positionsPnl += row.pnl;
    }

    if (displayedExposure > 0 && (!largestExposure || displayedExposure > largestExposure.displayedExposure)) {
      largestExposure = Object.freeze({
        source,
        symbol: row.symbol,
        exchange: row.exchange,
        product: row.product,
        quantity: row.quantity,
        displayedExposure,
        pnl: row.pnl
      });
    }
    return true;
  };

  for (const row of input.holdings) if (!consume(row, "holding")) return null;
  for (const row of input.positions) if (!consume(row, "position")) return null;

  const totals = [
    holdingsCostValue, holdingsMarketValue, holdingsPnl, positionsPnl,
    grossDisplayedExposure, netDisplayedExposure
  ];
  if (totals.some(value => !finite(value))) return null;

  const exchangeExposure = [...exchangeTotals.entries()]
    .map(([exchange, displayedExposure]) => Object.freeze({
      exchange,
      displayedExposure: cleanZero(displayedExposure),
      sharePercentage: percentage(displayedExposure, grossDisplayedExposure)
    }))
    .sort((a, b) => b.displayedExposure - a.displayedExposure || a.exchange.localeCompare(b.exchange));

  const totalPnl = holdingsPnl + positionsPnl;
  if (!finite(totalPnl)) return null;
  const exposureLeader = largestExposure as BrokerExposureLeader | null;

  return Object.freeze({
    holdingsCostValue: cleanZero(holdingsCostValue),
    holdingsMarketValue: cleanZero(holdingsMarketValue),
    holdingsPnl: cleanZero(holdingsPnl),
    positionsPnl: cleanZero(positionsPnl),
    totalPnl: cleanZero(totalPnl),
    grossDisplayedExposure: cleanZero(grossDisplayedExposure),
    netDisplayedExposure: cleanZero(netDisplayedExposure),
    winners,
    losers,
    flat,
    largestExposure: exposureLeader,
    largestExposureSharePercentage: exposureLeader
      ? percentage(exposureLeader.displayedExposure, grossDisplayedExposure)
      : 0,
    exchangeExposure: Object.freeze(exchangeExposure)
  });
}

export function brokerQuoteHref(exchange: string, symbol: string): string | null {
  const normalizedExchange = exchange.trim().toUpperCase();
  const normalizedSymbol = symbol.trim().toUpperCase();
  if (!reviewedQuoteExchanges.has(normalizedExchange) ||
      !/^[A-Za-z0-9][A-Za-z0-9._& -]{0,79}$/.test(normalizedSymbol)) {
    return null;
  }

  const instrument = normalizedExchange + ":" + normalizedSymbol;
  const params = new URLSearchParams({
    sync: "1",
    quote: "1",
    instrument
  });
  return "/development/brokers?" + params.toString() + "#zerodha-market-depth";
}
