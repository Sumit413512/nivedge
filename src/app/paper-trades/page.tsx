import type { Metadata } from "next";

import { PaperTradeListView } from "@/components/paper-trading";
import { AuthenticationRequiredError } from "@/modules/identity/auth-context";
import { loadPaperTradesRoute } from "@/modules/paper-trading/route-controller";
import { createPaperTradeRouteRuntime } from "@/modules/paper-trading/route-runtime";
import { PaperTradeRouteState } from "./paper-trade-route-state";
import styles from "./paper-trade-route-state.module.css";

export const metadata: Metadata = {
  title: "Paper Trades",
  description:
    "Track NIVEDGE paper trades, open simulated positions and paper-trade history without broker execution."
};

export default async function PaperTradesPage() {
  const runtime = createPaperTradeRouteRuntime();

  try {
    const result = await loadPaperTradesRoute(runtime);

    if (result.status === "persistence_unavailable") {
      return <PaperTradeRouteState kind="persistence_unavailable" />;
    }

    return (
      <main id="main-content" className={styles.detailShell}>
        <PaperTradeListView portfolio={result.portfolio} />
      </main>
    );
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      return <PaperTradeRouteState kind="authentication_required" />;
    }
    throw error;
  }
}
