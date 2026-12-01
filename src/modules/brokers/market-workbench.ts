import {
  brokerQuoteHref,
  brokerWorkflowHref,
  readBrokerWorkflowInstrument,
  type BrokerWorkflowInstrument
} from "./workflow-context";
import { resolveTradingViewSymbol } from "../market-data/tradingview-symbol";

export interface BrokerMarketWorkbench {
  readonly instrument: BrokerWorkflowInstrument;
  readonly tradingViewSymbol: string | null;
  readonly traderHref: string;
  readonly researchHref: string;
  readonly paperTradesHref: string;
  readonly quoteHref: string;
  readonly chartBoundary: string;
}

export function buildBrokerMarketWorkbench(
  value: string | string[] | undefined
): BrokerMarketWorkbench | null {
  const instrument = readBrokerWorkflowInstrument(value);
  if (!instrument) return null;

  const tradingViewSymbol = resolveTradingViewSymbol({
    symbol: instrument.symbol,
    market: instrument.exchange
  });
  const quoteHref = brokerQuoteHref(instrument.exchange, instrument.symbol);
  if (!quoteHref) return null;

  return Object.freeze({
    instrument,
    tradingViewSymbol,
    traderHref: brokerWorkflowHref("/trader", instrument),
    researchHref: brokerWorkflowHref("/research", instrument),
    paperTradesHref: brokerWorkflowHref("/paper-trades", instrument),
    quoteHref,
    chartBoundary: tradingViewSymbol
      ? "External chart context is mapped only from the validated exchange and symbol. Zerodha remains the source of the broker snapshot and live stream."
      : instrument.exchange === "NSE" || instrument.exchange === "BSE"
        ? "This cash symbol has no reviewed external chart mapping. NIVEDGE will not guess a TradingView symbol."
        : "Derivative and commodity contracts remain broker-data only here until a reviewed external contract mapping is available."
  });
}
