import type { IndianOptionsUnderlying } from "../../domain/options-market-data";

export const indexMarketNames: Readonly<Record<IndianOptionsUnderlying, string>> =
  Object.freeze({
    NIFTY: "Nifty 50",
    BANKNIFTY: "Nifty Bank",
    FINNIFTY: "Nifty Financial Services"
  });
