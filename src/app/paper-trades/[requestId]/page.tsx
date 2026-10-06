import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PaperTradeDetailView } from "@/components/paper-trading";
import { AuthenticationRequiredError } from "@/modules/identity/auth-context";
import { loadPaperTradeDetailRoute } from "@/modules/paper-trading/route-controller";
import { createPaperTradeRouteRuntime } from "@/modules/paper-trading/route-runtime";
import { PaperTradeRouteState } from "../paper-trade-route-state";
import styles from "../paper-trade-route-state.module.css";

export const metadata: Metadata = {
  title: "Paper Trade",
  description:
    "Review one NIVEDGE paper trade, its setup, simulated result and journal context."
};

type Props = {
  readonly params: Promise<{ requestId: string }>;
};

export default async function PaperTradeDetailPage({ params }: Props) {
  const { requestId } = await params;
  const runtime = createPaperTradeRouteRuntime();

  try {
    const result = await loadPaperTradeDetailRoute(
      runtime,
      requestId
    );

    if (result.status === "persistence_unavailable") {
      return <PaperTradeRouteState kind="persistence_unavailable" />;
    }

    if (result.status === "not_found") {
      notFound();
    }

    return (
      <main id="main-content" className={styles.detailShell}>
        <Link className={styles.backLink} href="/paper-trades">
          ← Paper Trades
        </Link>
        <PaperTradeDetailView trade={result.trade} />
      </main>
    );
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      return <PaperTradeRouteState kind="authentication_required" />;
    }
    throw error;
  }
}
