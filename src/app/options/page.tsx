import type { Metadata } from "next";

import { readExpiry, readUnderlying } from "@/modules/options/instrument-context";
import { OptionsWorkspace } from "./options-workspace";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";

export const metadata: Metadata = {
  title: "Options",
  description:
    "NIVEDGE India-first options workspace for index and stock options with fail-closed market data and paper-first planning."
};

export default async function OptionsPage({ searchParams }: { searchParams: Promise<{ symbol?: string | string[]; expiry?: string | string[] }> }) {
  const [params, model] = await Promise.all([searchParams, readOptionsWorkspace()]);
  const symbol = readUnderlying(params.symbol) ?? model.snapshot.underlying;

  return (
    <main id="main-content">
      <OptionsWorkspace model={model} underlying={symbol} requestedExpiry={readExpiry(params.expiry)} />
    </main>
  );
}
