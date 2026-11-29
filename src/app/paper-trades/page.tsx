import type { Metadata } from "next";
import Link from "next/link";
import { SessionDrafts } from "./session-drafts";

import {
  PaperTradeAuthenticationRequiredState,
  PaperTradePortfolioRouteState
} from "@/components/paper-trading";
import { loadPaperTradesRoute } from "@/modules/paper-trading/route-controller";
import { createPaperTradeRouteRuntime } from "@/modules/paper-trading/route-runtime";
import styles from "./paper-trades-page.module.css";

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
    <main id="main-content" className={`page-frame content-page ${styles.page}`}>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Paper trading control room</p>
          <h1>Plan the trade. Record the decision. Review the outcome.</h1>
          <p>
            Keep hypothetical plans, simulated positions and journal records in
            their correct stage—without confusing a draft with a fill or a paper
            result with broker execution.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryAction} href="/markets">Find an instrument</Link>
            <Link className={styles.secondaryAction} href="/research">Open Research</Link>
          </div>
        </div>
        <aside className={styles.lifecycle} aria-label="Paper trade lifecycle">
          <p className={styles.eyebrow}>Lifecycle</p>
          <ol>
            <li><span>01</span><div><strong>Draft</strong><small>User-entered levels</small></div></li>
            <li><span>02</span><div><strong>Waiting</strong><small>No fill assumed</small></div></li>
            <li><span>03</span><div><strong>Simulated</strong><small>Paper position only</small></div></li>
            <li><span>04</span><div><strong>Reviewed</strong><small>Outcome and journal</small></div></li>
          </ol>
        </aside>
      </header>

      <div className={styles.boundary} role="note">
        <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
        <span>Nothing on this page sends an order to a broker.</span>
      </div>

      <SessionDrafts />

      <section className={styles.history} aria-labelledby="account-history-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Private account record</p>
            <h2 id="account-history-title">Paper Trades and journal</h2>
          </div>
          <p>Saved plans, simulated fills, closed outcomes and notes stay separate from session drafts.</p>
        </div>
        {result.status === "authentication_required" ? (
          <PaperTradeAuthenticationRequiredState />
        ) : (
          <PaperTradePortfolioRouteState result={result} />
        )}
      </section>
    </main>
  );
}
