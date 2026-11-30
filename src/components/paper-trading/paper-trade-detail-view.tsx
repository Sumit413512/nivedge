import Link from "next/link";
import type { PaperTradeDetailReadModel } from "@/modules/paper-trading/trade-detail-read-model";
import { createPaperTradeDetailPresentation } from "@/modules/paper-trading/trade-detail-presentation";
import { instrumentHref, readUnderlying } from "@/modules/options/instrument-context";
import styles from "./paper-trade-detail-view.module.css";

export interface PaperTradeDetailViewProps {
  readonly trade: PaperTradeDetailReadModel;
}

export function PaperTradeDetailView({ trade }: PaperTradeDetailViewProps) {
  const model = createPaperTradeDetailPresentation(trade);
  const workflowSymbol = model.optionContract
    ? readUnderlying(model.optionContract.underlying)
    : readUnderlying(model.symbol);
  const workflowHref = (path: string, fragment = "") =>
    workflowSymbol
      ? instrumentHref(
          path,
          workflowSymbol,
          model.optionContract?.expiry,
          fragment,
          model.optionContract?.strike,
          model.optionContract?.optionSide
        )
      : `${path}?symbol=${encodeURIComponent(model.symbol)}${fragment}`;

  return (
    <article className={styles.shell} aria-labelledby={`paper-trade-${model.requestId}`}>
      <nav className={styles.contextNav} aria-label="Paper trade context">
        <Link href={workflowSymbol ? workflowHref("/paper-trades") : "/paper-trades"}>← All Paper Trades</Link>
        <Link href={workflowHref("/markets")}>Open {model.optionContract?.underlying ?? model.symbol} in Markets</Link>
      </nav>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Paper Trade</p>
          <div className={styles.titleRow}>
            <h2 id={`paper-trade-${model.requestId}`}>{model.symbol}</h2>
            <span className={styles.side}>{model.side}</span>
            <span className={styles.status} data-tone={model.statusTone}>
              {model.statusLabel}
            </span>
          </div>
          <p className={styles.meta}>
            {model.market} · Qty {model.quantity}
            {model.contractLabel ? <> · {model.contractLabel}</> : null}
          </p>
        </div>

        <div className={styles.pnl} data-tone={model.pnlTone}>
          <span>{model.pnlLabel ?? "P&L"}</span>
          <strong>{model.pnlValue ?? "—"}</strong>
        </div>
      </header>

      {model.marketDataNote ? (
        <div className={styles.notice} role="status">
          {model.marketDataNote}
        </div>
      ) : null}

      <section className={styles.section} aria-labelledby={`trade-levels-${model.requestId}`}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>Trade Details</p>
            <h3 id={`trade-levels-${model.requestId}`}>Plan and result</h3>
          </div>
          <span>{model.positionState === "none" ? "No position" : model.positionState}</span>
        </div>

        {model.positionStats.length ? (
          <dl className={styles.stats}>
            {model.positionStats.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={styles.emptyText}>
            No simulated position has been created for this paper trade yet.
          </p>
        )}
      </section>

      <section className={styles.section} aria-labelledby={`setup-${model.requestId}`}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>Original Setup</p>
            <h3 id={`setup-${model.requestId}`}>{model.setupTitle}</h3>
          </div>
        </div>

        <dl className={styles.setupGrid}>
          <div>
            <dt>Source</dt>
            <dd>{model.setupSource}</dd>
          </div>
          <div>
            <dt>Captured</dt>
            <dd>{model.setupCapturedAt ?? "Unavailable"}</dd>
          </div>
          <div>
            <dt>Setup reference</dt>
            <dd>{model.setupVersion ?? "Unavailable"}</dd>
          </div>
        </dl>
        <div className={styles.setupActions}>
          <Link href={workflowHref("/research")}>Review supporting research</Link>
          <Link href={workflowHref("/trader", "#paper-trade")}>Build another paper plan</Link>
        </div>
      </section>

      <section className={styles.section} aria-labelledby={`journal-${model.requestId}`}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>Journal</p>
            <h3 id={`journal-${model.requestId}`}>{model.journalLabel}</h3>
          </div>
        </div>

        {model.journal.length ? (
          <ol className={styles.journal}>
            {model.journal.map((entry) => (
              <li key={entry.id}>
                <div className={styles.journalHead}>
                  <strong>{entry.label}</strong>
                  <time>{entry.time}</time>
                </div>
                <p>{entry.note}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.emptyText}>
            {trade.journal.status === "available" ? "No journal notes have been saved for this plan yet." : "Journal storage is not available for this plan."}
          </p>
        )}
      </section>

      <footer className={styles.footer}>
        <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
        <span>
          Paper results use simulated fills and configured assumptions. They are not live broker trades.
        </span>
      </footer>
    </article>
  );
}
