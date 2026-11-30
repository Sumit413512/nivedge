import type { Metadata } from "next";

import { readExpiry, readOptionSide, readUnderlying } from "@/modules/options/instrument-context";
import { OptionsWorkspace } from "./options-workspace";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";

export const metadata: Metadata = {
  title: "Options",
  description:
    "NIVEDGE India-first options workspace for index and stock options with fail-closed market data and paper-first planning."
};

export default async function OptionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, model] = await Promise.all([searchParams, readOptionsWorkspace()]);
  const symbol = readUnderlying(params.symbol) ?? model.snapshot.underlying;

  const expiry = readExpiry(params.expiry);
  const strikeValue = typeof params.strike === "string" && /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike) ? Number(params.strike) : 0;
  const strike = expiry && strikeValue > 0 ? strikeValue : undefined;
  const optionSide = strike ? readOptionSide(params.option) : undefined;
  return (
    <main id="main-content">
      <OptionsWorkspace model={model} underlying={symbol} requestedExpiry={expiry} requestedStrike={strike} requestedOptionSide={optionSide} />
    </main>
  );
}
