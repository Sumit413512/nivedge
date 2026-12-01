export interface BrokerWorkflowInstrument {
  readonly exchange: "NSE" | "BSE" | "NFO" | "BFO" | "MCX" | "CDS";
  readonly symbol: string;
  readonly instrument: string;
}

const reviewedBrokerExchanges = new Set<BrokerWorkflowInstrument["exchange"]>([
  "NSE", "BSE", "NFO", "BFO", "MCX", "CDS"
]);

function normalizedSymbol(value: string): string | null {
  const symbol = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._& -]{0,79}$/.test(symbol)) return null;
  return symbol;
}

export function readBrokerWorkflowInstrument(
  value: string | string[] | undefined
): BrokerWorkflowInstrument | undefined {
  if (typeof value !== "string" || value.length > 100) return undefined;
  const separator = value.indexOf(":");
  if (separator <= 0 || separator !== value.lastIndexOf(":")) return undefined;
  const exchange = value.slice(0, separator).trim().toUpperCase();
  const symbol = normalizedSymbol(value.slice(separator + 1));
  if (!reviewedBrokerExchanges.has(exchange as BrokerWorkflowInstrument["exchange"]) || !symbol) return undefined;
  const normalizedExchange = exchange as BrokerWorkflowInstrument["exchange"];
  return Object.freeze({
    exchange: normalizedExchange,
    symbol,
    instrument: normalizedExchange + ":" + symbol
  });
}

export function brokerWorkflowHref(
  path: string,
  instrument: BrokerWorkflowInstrument,
  fragment = ""
): string {
  const query = new URLSearchParams({ broker: instrument.instrument });
  return path + "?" + query.toString() + fragment;
}

export function brokerQuoteHref(
  exchange: string,
  symbol: string
): string | null {
  const instrument = readBrokerWorkflowInstrument(exchange + ":" + symbol);
  if (!instrument) return null;
  const query = new URLSearchParams({
    sync: "1",
    quote: "1",
    instrument: instrument.instrument
  });
  return "/development/brokers?" + query.toString() + "#zerodha-market-depth";
}

export function brokerContractHref(
  exchange: string,
  symbol: string
): string | null {
  const instrument = readBrokerWorkflowInstrument(exchange + ":" + symbol);
  if (!instrument) return null;
  const query = new URLSearchParams({
    sync: "1",
    quote: "1",
    contract: "1",
    instrument: instrument.instrument
  });
  return "/development/brokers?" + query.toString() + "#zerodha-contract-specification";
}

export function brokerChartSupported(
  instrument: BrokerWorkflowInstrument
): boolean {
  return instrument.exchange === "NSE" || instrument.exchange === "BSE";
}
