import Link from "next/link";

import type { PaperPortfolioReadModel } from "@/modules/paper-trading/portfolio-read-model";
import {
  createPaperTradePortfolioPresentation,
  type PaperTradeListItemPresentation
} from "@/modules/paper-trading/portfolio-presentation";
import styles from "./paper-trade-list-view.module.css";
import {formatPaperIst} from "@/modules/paper-trading/presentation-format";

export interface PaperTradeListViewProps {
  readonly portfolio: PaperPortfolioReadModel;
  readonly detailBasePath?: "/paper-trades/" | "/development/paper?requestId=";
  readonly snapshotEvaluatedAt?: string;
  readonly currentSnapshot?: boolean;
}

function TradeRow({ trade, detailBasePath }: { readonly trade: PaperTradeListItemPresentation; readonly detailBasePath: NonNullable<PaperTradeListViewProps["detailBasePath"]> }) {
  return (
    <article className={styles.tradeRow} aria-label={`${trade.symbol} ${trade.statusLabel}`}>
      <div className={styles.tradeIdentity}>
        <div className={styles.titleRow}>
          <h3>{trade.symbol}</h3>
          {trade.side ? <span className={styles.side}>{trade.side}</span> : null}
          <span className={styles.status} data-tone={trade.statusTone}>
            {trade.statusLabel}
          </span>
        </div>
        <p>{trade.market} · Qty {trade.quantity}</p>
        {trade.contractLabel ? <p>{trade.contractLabel}</p> : null}
        <Link
          className={styles.detailsLink}
          href={`${detailBasePath}${encodeURIComponent(trade.requestId)}`}
        >
          View details →
        </Link>
      </div>

      <dl className={styles.metrics}>
        {trade.metrics.map((metric) => (
          <div key={metric.label}>
            <dt>{metric.label}</dt>
            <dd>{metric.value}</dd>
          </div>
        ))}
      </dl>

      <div className={styles.tradeResult} data-tone={trade.pnlTone}>
        {trade.pnlLabel ? <span>{trade.pnlLabel}</span> : null}
        <strong>{trade.pnlValue ?? "—"}</strong>
        <small>{trade.timeLabel}: {trade.timeValue}</small>
      </div>

      {trade.note ? <p className={styles.note}>{trade.note}</p> : null}
    </article>
  );
}

function TradeSection({
  title,
  eyebrow,
  trades,
  emptyText,
  detailBasePath
}: {
  readonly title: string;
  readonly eyebrow: string;
  readonly trades: readonly PaperTradeListItemPresentation[];
  readonly emptyText: string;
  readonly detailBasePath: NonNullable<PaperTradeListViewProps["detailBasePath"]>;
}) {
  return (
    <section className={styles.section} aria-labelledby={`paper-${eyebrow.replaceAll(" ", "-").toLowerCase()}`}>
      <div className={styles.sectionHead}>
        <div>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h2 id={`paper-${eyebrow.replaceAll(" ", "-").toLowerCase()}`}>{title}</h2>
        </div>
        <span>{trades.length}</span>
      </div>

      {trades.length ? (
        <div className={styles.tradeList}>
          {trades.map((trade) => (
            <TradeRow key={trade.requestId} trade={trade} detailBasePath={detailBasePath} />
          ))}
        </div>
      ) : (
        <p className={styles.empty}>{emptyText}</p>
      )}
    </section>
  );
}

export function PaperTradeListView({ portfolio, detailBasePath = "/paper-trades/", snapshotEvaluatedAt, currentSnapshot = true }: PaperTradeListViewProps) {
  const model = createPaperTradePortfolioPresentation(portfolio);

  return (
    <section className={styles.shell} aria-labelledby="paper-trades-title">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Paper Trading</p>
          <h1 id="paper-trades-title">Paper Trades</h1>
          <p className={styles.lede}>
            Follow open paper trades, waiting plans and closed results in one place.
          </p>
        </div>
        <div className={styles.updated}>
          <span>Updated</span>
          <strong>{snapshotEvaluatedAt ? formatPaperIst(snapshotEvaluatedAt) : model.evaluatedAt}</strong>
        </div>
      </header>

      <div className={styles.boundary} role="status">
        <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
        <span>Paper results use simulated fills and configured assumptions.</span>
      </div>

      <section className={styles.summary} aria-label="Paper trading summary">
        <div>
          <span>Open</span>
          <strong>{model.summary.openTrades}</strong>
        </div>
        <div>
          <span>Waiting</span>
          <strong>{model.summary.waitingTrades}</strong>
        </div>
        <div>
          <span>Closed</span>
          <strong>{model.summary.closedTrades}</strong>
        </div>
        <div>
          <span>Closed Net P&amp;L</span>
          <strong>{model.summary.closedNetPnl}</strong>
        </div>
        <div>
          <span>Current Net P&amp;L</span>
          <strong>{currentSnapshot ? model.summary.currentNetPnl ?? "—" : "—"}</strong>
          {!currentSnapshot ? <small>Refresh unavailable. Current total is unknown.</small> : model.summary.currentPnlNote ? <small>{model.summary.currentPnlNote}</small> : null}
        </div>
        <div>
          <span>Charges to date</span>
          <strong>{model.summary.chargesToDate}</strong>
        </div>
      </section>

      {model.totalRows === 0 ? (
        <section className={styles.emptyState} aria-labelledby="paper-empty-title">
          <p className={styles.eyebrow}>No paper trades yet</p>
          <h2 id="paper-empty-title">Your paper trades will appear here.</h2>
          <p>
            NIVEDGE does not create sample positions or made-up P&amp;L to fill this screen.
          </p>
        </section>
      ) : (
        <div className={styles.sections}>
          <TradeSection
            detailBasePath={detailBasePath}
            eyebrow="Open Trades"
            title="Open paper trades"
            trades={model.openTrades}
            emptyText="No open paper trades."
          />
          <TradeSection
            detailBasePath={detailBasePath}
            eyebrow="Waiting"
            title="Plans waiting to start"
            trades={model.waitingTrades}
            emptyText="No paper plans are waiting for market data."
          />
          <TradeSection
            detailBasePath={detailBasePath}
            eyebrow="Trade History"
            title="Closed paper trades"
            trades={model.closedTrades}
            emptyText="No closed paper trades yet."
          />
          <TradeSection
            detailBasePath={detailBasePath}
            eyebrow="Other History"
            title="Cancelled and expired plans"
            trades={model.otherHistory}
            emptyText="No cancelled or expired paper plans."
          />
        </div>
      )}
    </section>
  );
}
