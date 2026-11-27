import type { Metadata } from "next";
import { SessionDrafts } from "./session-drafts";

import {
  PaperTradeAuthenticationRequiredState,
  PaperTradePortfolioRouteState
} from "@/components/paper-trading";
import { loadPaperTradesRoute } from "@/modules/paper-trading/route-controller";
import { createPaperTradeRouteRuntime } from "@/modules/paper-trading/route-runtime";

// This route may render account-scoped trade history when persistence is enabled.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paper Trades",
  description:
    "Review NIVEDGE paper trades and simulated trade history without broker execution."
};

export default async function PaperTradesPage() {
  const result = await loadPaperTradesRoute(
    createPaperTradeRouteRuntime()
  );

  return (
    <main id="main-content" className="page-frame content-page">
      <SessionDrafts />
      {result.status === "authentication_required" ? (
        <PaperTradeAuthenticationRequiredState />
      ) : (
        <PaperTradePortfolioRouteState result={result} />
      )}
    </main>
  );
}
