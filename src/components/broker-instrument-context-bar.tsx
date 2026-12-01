import Link from "next/link";
import {
  brokerChartSupported,
  brokerContractHref,
  brokerQuoteHref,
  brokerWorkflowHref,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import styles from "./broker-instrument-context-bar.module.css";

export type BrokerWorkflowTool = "trader" | "research" | "paper-trades";

export function BrokerInstrumentContextBar({
  instrument,
  current
}: {
  readonly instrument: BrokerWorkflowInstrument;
  readonly current: BrokerWorkflowTool;
}) {
  const quoteHref = brokerQuoteHref(instrument.exchange, instrument.symbol);
  const chartAvailable = brokerChartSupported(instrument);
  const derivativeContract = instrument.exchange === "NFO" || instrument.exchange === "BFO";
  const planHref = derivativeContract
    ? brokerContractHref(instrument.exchange, instrument.symbol) ?? brokerWorkflowHref("/trader", instrument, "#paper-trade")
    : brokerWorkflowHref("/trader", instrument, "#paper-trade");

  return (
    <section className={styles.bar} aria-label="Selected broker instrument context">
      <div className={styles.identity}>
        <span>Broker-linked instrument</span>
        <strong>{instrument.symbol}</strong>
        <small>{instrument.exchange} · read-only context</small>
      </div>
      <nav className={styles.tools} aria-label={instrument.instrument + " workflow"}>
        {quoteHref ? (
          <Link href={quoteHref}>
            <span>Quote &amp; Depth</span>
            <small>Zerodha read</small>
          </Link>
        ) : null}
        <Link
          href={planHref}
          aria-current={current === "trader" ? "page" : undefined}
        >
          <span>{derivativeContract ? "Contract &amp; Plan" : "Chart &amp; Plan"}</span>
          <small>{derivativeContract ? "Verified lot/tick planner" : chartAvailable ? "Reviewed cash chart" : "Setup + plan"}</small>
        </Link>
        <Link
          href={brokerWorkflowHref("/research", instrument)}
          aria-current={current === "research" ? "page" : undefined}
        >
          <span>Research</span>
          <small>Eligible records only</small>
        </Link>
        <Link
          href={brokerWorkflowHref("/paper-trades", instrument)}
          aria-current={current === "paper-trades" ? "page" : undefined}
        >
          <span>Paper Trades</span>
          <small>Session drafts + account history</small>
        </Link>
      </nav>
      <div className={styles.boundary}>
        <span>Mode</span>
        <strong>Read + paper</strong>
        <small>No broker order sent</small>
      </div>
    </section>
  );
}
