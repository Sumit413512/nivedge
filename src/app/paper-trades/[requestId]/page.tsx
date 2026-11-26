import type { Metadata } from "next";
import Link from "next/link";

import {
  PaperTradeAuthenticationRequiredState,
  PaperTradeDetailRouteState
} from "@/components/paper-trading";
import { loadPaperTradeDetailRoute } from "@/modules/paper-trading/route-controller";
import { createPaperTradeRouteRuntime } from "@/modules/paper-trading/route-runtime";

// This route may render account-scoped trade history when persistence is enabled.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paper Trade",
  description:
    "Review one NIVEDGE paper trade, its simulated result and saved trading context."
};

type Props = {
  readonly params: Promise<{ requestId: string }>;
};

export default async function PaperTradeDetailPage({ params }: Props) {
  const { requestId } = await params;
  const result = await loadPaperTradeDetailRoute(
    createPaperTradeRouteRuntime(),
    requestId
  );

  return (
    <main id="main-content" className="page-frame content-page">
      <Link className="text-link" href="/paper-trades">
        ← Paper Trades
      </Link>
      {result.status === "authentication_required" ? (
        <PaperTradeAuthenticationRequiredState />
      ) : (
        <PaperTradeDetailRouteState result={result} />
      )}
    </main>
  );
}
