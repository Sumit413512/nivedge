import type { Metadata } from "next";
import { WorkspaceToolNav } from "@/components/workspace-tool-nav";
import { readExpiry, readUnderlying } from "@/modules/options/instrument-context";
import { StrategyLab } from "./strategy-lab";

export const metadata: Metadata = {
  title: "Options Strategy Lab",
  description:
    "Build manual multi-leg Indian option strategies and inspect paper-only expiry payoff, break-even and bounded-risk structure without broker execution."
};

export default async function StrategiesPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const underlying = readUnderlying(params.symbol) ?? "NIFTY";
  const expiry = readExpiry(params.expiry);
  const strikeRaw =
    typeof params.strike === "string" && /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike)
      ? Number(params.strike)
      : 0;
  const centerStrike = Number.isFinite(strikeRaw) && strikeRaw > 0 ? strikeRaw : undefined;

  return (
    <main id="main-content">
      <WorkspaceToolNav current="strategies" />
      <StrategyLab
        underlying={underlying}
        expiry={expiry}
        centerStrike={centerStrike}
      />
    </main>
  );
}
