import {
  brokerWorkflowHref,
  readBrokerWorkflowInstrument,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  resolveTradingViewSymbol,
  type TradingViewInstrument
} from "@/modules/market-data/tradingview-symbol";
import type { TradingViewChartInterval } from "@/components/market/tradingview-advanced-chart";

export type EquityExchange = "NSE" | "BSE";
export type EquitySwingTimeframe = "daily" | "weekly";

export interface EquitySwingWorkspace {
  readonly instrument: BrokerWorkflowInstrument & { readonly exchange: EquityExchange };
  readonly tradingViewSymbol: string;
  readonly timeframe: EquitySwingTimeframe;
  readonly chartInterval: TradingViewChartInterval;
  readonly traderHref: string;
  readonly researchHref: string;
  readonly paperTradesHref: string;
}

export function readEquityExchange(value: unknown): EquityExchange | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return normalized === "NSE" || normalized === "BSE"
    ? normalized
    : null;
}

export function readEquitySwingTimeframe(
  value: unknown
): EquitySwingTimeframe {
  return value === "weekly" ? "weekly" : "daily";
}

export function buildEquitySwingWorkspace(
  exchangeValue: unknown,
  symbolValue: unknown,
  timeframeValue?: unknown
): EquitySwingWorkspace | null {
  const exchange = readEquityExchange(exchangeValue);
  if (!exchange || typeof symbolValue !== "string" || symbolValue.length > 80) {
    return null;
  }

  const instrument = readBrokerWorkflowInstrument(
    exchange + ":" + symbolValue
  );
  if (
    !instrument ||
    (instrument.exchange !== "NSE" && instrument.exchange !== "BSE")
  ) {
    return null;
  }

  const tradingViewInput: TradingViewInstrument = {
    symbol: instrument.symbol,
    market: instrument.exchange
  };
  const tradingViewSymbol = resolveTradingViewSymbol(tradingViewInput);
  if (!tradingViewSymbol) return null;

  const timeframe = readEquitySwingTimeframe(timeframeValue);
  const chartInterval: TradingViewChartInterval =
    timeframe === "weekly" ? "W" : "D";

  const cashInstrument = instrument as BrokerWorkflowInstrument & {
    readonly exchange: EquityExchange;
  };

  return Object.freeze({
    instrument: cashInstrument,
    tradingViewSymbol,
    timeframe,
    chartInterval,
    traderHref: brokerWorkflowHref("/trader", cashInstrument),
    researchHref: brokerWorkflowHref("/research", cashInstrument),
    paperTradesHref: brokerWorkflowHref("/paper-trades", cashInstrument)
  });
}

export function defaultEquitySwingWorkspace(): EquitySwingWorkspace {
  const workspace = buildEquitySwingWorkspace("NSE", "INFY", "daily");
  if (!workspace) throw new Error("Default equity workspace mapping is invalid.");
  return workspace;
}
