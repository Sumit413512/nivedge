import type { Metadata } from "next";
import Link from "next/link";
import { SessionDrafts } from "./session-drafts";
import { BrokerSessionDrafts } from "./broker-session-drafts";
import { BrokerDerivativeSessionDrafts } from "./broker-derivative-session-drafts";
import { BrokerDerivativeSessionPositions } from "./broker-derivative-session-positions";
import { BrokerDerivativeDurableJournal } from "./broker-derivative-durable-journal";

import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { BrokerInstrumentContextBar } from "@/components/broker-instrument-context-bar";
import { WorkflowNavigator } from "@/components/workflow-navigator";

import {
  PaperTradeAuthenticationRequiredState,
  PaperTradePortfolioRouteState
} from "@/components/paper-trading";
import { loadPaperTradesRoute } from "@/modules/paper-trading/route-controller";
import { createPaperTradeRouteRuntime } from "@/modules/paper-trading/route-runtime";
import { brokerContractHref, brokerWorkflowHref, readBrokerWorkflowInstrument } from "@/modules/brokers/workflow-context";
import { instrumentHref, readInstrumentContext } from "@/modules/options/instrument-context";
import styles from "./paper-trades-page.module.css";

// This route may render account-scoped trade history when persistence is enabled.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paper Trades",
  description:
    "Review NIVEDGE paper trades and simulated trade history without broker execution."
};

export default async function PaperTradesPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, result] = await Promise.all([
    searchParams,
    loadPaperTradesRoute(createPaperTradeRouteRuntime())
  ]);
  const brokerInstrument = readBrokerWorkflowInstrument(params.broker);
  const optionContext = brokerInstrument
    ? { symbol: undefined, expiry: undefined, strike: undefined, optionSide: undefined }
    : readInstrumentContext(params);
  const { symbol, expiry, strike, optionSide } = optionContext;
  const contextHref = (path: string) => brokerInstrument
    ? brokerWorkflowHref(path, brokerInstrument)
    : symbol
      ? instrumentHref(path, symbol, expiry, "", strike, optionSide)
      : path;
  const derivativeBrokerInstrument = brokerInstrument &&
    (brokerInstrument.exchange === "NFO" || brokerInstrument.exchange === "BFO")
      ? brokerInstrument
      : undefined;
  const brokerPlannerHref = derivativeBrokerInstrument
    ? brokerContractHref(derivativeBrokerInstrument.exchange, derivativeBrokerInstrument.symbol) ?? "/development/brokers"
    : brokerInstrument
      ? brokerWorkflowHref("/trader", brokerInstrument, "#paper-trade")
      : null;
  const accountHistorySelection = symbol
    ? {
        underlying: symbol,
        ...(expiry === undefined ? {} : { expiry }),
        ...(strike === undefined ? {} : { strike }),
        ...(optionSide === undefined ? {} : { optionSide })
      }
    : undefined;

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
            <Link
              className={styles.primaryAction}
              href={brokerPlannerHref ?? contextHref("/markets")}
            >
              {derivativeBrokerInstrument
                ? "Re-verify contract & open planner"
                : brokerInstrument
                  ? "Open selected paper planner"
                  : "Find an instrument"}
            </Link>
            <Link className={styles.secondaryAction} href={contextHref("/research")}>Open Research</Link>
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

      {brokerInstrument ? (
        <BrokerInstrumentContextBar instrument={brokerInstrument} current="paper-trades" />
      ) : symbol ? (
        <InstrumentContextBar
          symbol={symbol}
          expiry={expiry}
          strike={strike}
          optionSide={optionSide}
          current="paper-trades"
        />
      ) : (
        <WorkflowNavigator current="paper-trades" />
      )}

      <div className={styles.boundary} role="note">
        <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
        <span>Nothing on this page sends an order to a broker.</span>
      </div>

      {!brokerInstrument ? (
        <SessionDrafts symbol={symbol} expiry={expiry} strike={strike} optionSide={optionSide} />
      ) : null}
      {!brokerInstrument || brokerInstrument.exchange === "NSE" || brokerInstrument.exchange === "BSE" ? (
        <BrokerSessionDrafts instrument={brokerInstrument} />
      ) : null}
      <BrokerDerivativeSessionDrafts instrument={brokerInstrument} />
      <BrokerDerivativeSessionPositions instrument={brokerInstrument} />
      <BrokerDerivativeDurableJournal instrument={brokerInstrument} />

      <section className={styles.history} aria-labelledby="account-history-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Private account record</p>
            <h2 id="account-history-title">Paper Trades and journal</h2>
          </div>
          <p>
            Saved plans, simulated fills, closed outcomes and notes stay separate from session drafts.
            {symbol
              ? " The account view below filters only against durable stored option identity. Older or unclassified records are never inferred from a trading symbol just because this URL carries a selection."
              : brokerInstrument
                ? " Broker-linked manual drafts and the derivative browser review journal above remain separate from the published-opportunity account history. This URL does not use a Zerodha symbol to infer or filter durable paper-account history."
                : ""}
          </p>
        </div>
        {result.status === "authentication_required" ? (
          <PaperTradeAuthenticationRequiredState />
        ) : (
          <PaperTradePortfolioRouteState
            result={result}
            selection={accountHistorySelection}
          />
        )}
      </section>
    </main>
  );
}
