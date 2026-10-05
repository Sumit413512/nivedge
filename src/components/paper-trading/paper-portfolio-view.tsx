import type { PaperPortfolioReadModel } from "@/modules/paper-trading/portfolio-read-model";
import { createPaperPortfolioPresentation } from "@/modules/paper-trading/portfolio-presentation";
import styles from "./paper-portfolio-view.module.css";

export interface PaperPortfolioViewProps {
  readonly portfolio: PaperPortfolioReadModel;
}

export function PaperPortfolioView({ portfolio }: PaperPortfolioViewProps) {
  const model = createPaperPortfolioPresentation(portfolio);

  return (
    <section className={styles.shell} aria-labelledby="paper-portfolio-title">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Paper Trading</p>
          <h2 id="paper-portfolio-title">Positions & History</h2>
          <p className={styles.meta}>Checked {model.evaluatedAt}</p>
        </div>
        <span className={styles.paperBoundary}>
          PAPER / SIMULATED — NO BROKER EXECUTION
        </span>
      </header>

      <section className={styles.summary} aria-label="Paper trading summary">
        {model.summary.map((item) => (
          <article key={item.label} data-tone={item.tone}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            {item.note ? <small>{item.note}</small> : null}
          </article>
        ))}
      </section>

      {model.openDataNote ? (
        <div className={styles.dataNotice} role="status">
          <strong>Current P&L is incomplete.</strong>
          <span>{model.openDataNote}</span>
        </div>
      ) : null}

      <section className={styles.panel} aria-labelledby="open-paper-title">
        <div className={styles.panelHead}>
          <div>
            <p className={styles.eyebrow}>Open Trades</p>
            <h3 id="open-paper-title">Current paper positions</h3>
          </div>
          <span>{model.openTrades.length}</span>
        </div>

        {model.openTrades.length ? (
          <div className={styles.openList}>
            {model.openTrades.map((trade) => (
              <article className={styles.openTrade} key={trade.positionId}>
                <div className={styles.tradeHead}>
                  <div>
                    <div className={styles.symbolLine}>
                      <strong>{trade.symbol}</strong>
                      <span>{trade.side}</span>
                    </div>
                    <small>{trade.market} · Qty {trade.quantity}</small>
                  </div>
                  <div className={styles.tradePnl} data-tone={trade.pnlTone}>
                    <span>{trade.pnlLabel}</span>
                    <strong>{trade.pnlValue ?? "—"}</strong>
                  </div>
                </div>

                <dl className={styles.tradeGrid}>
                  <div><dt>Entry</dt><dd>{trade.entry}</dd></div>
                  <div><dt>Current Price</dt><dd>{trade.markPrice ?? "—"}</dd></div>
                  <div><dt>Stop Loss</dt><dd>{trade.stopLoss}</dd></div>
                  <div><dt>Target</dt><dd>{trade.target}</dd></div>
                  <div><dt>Price Status</dt><dd>{trade.markLabel}</dd></div>
                  <div><dt>Trade Status</dt><dd>{trade.exitSignal}</dd></div>
                </dl>

                {trade.updatedAt || trade.dataNote ? (
                  <div className={styles.tradeFoot}>
                    {trade.updatedAt ? <span>Price time: {trade.updatedAt}</span> : <span>Price time unavailable</span>}
                    {trade.dataNote ? <strong>{trade.dataNote}</strong> : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.empty}>No open paper positions.</p>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="waiting-paper-title">
        <div className={styles.panelHead}>
          <div>
            <p className={styles.eyebrow}>Waiting</p>
            <h3 id="waiting-paper-title">Paper trades not opened yet</h3>
          </div>
          <span>{model.pendingRequests.length}</span>
        </div>

        {model.pendingRequests.length ? (
          <div className={styles.simpleList}>
            {model.pendingRequests.map((request) => (
              <article key={request.requestId}>
                <div>
                  <strong>{request.symbol}</strong>
                  <span>{request.market} · Qty {request.quantity}</span>
                </div>
                <div>
                  <strong>{request.statusLabel}</strong>
                  <span>Expires {request.expiresAt}</span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.empty}>No paper trades are waiting.</p>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="closed-paper-title">
        <div className={styles.panelHead}>
          <div>
            <p className={styles.eyebrow}>Closed Trades</p>
            <h3 id="closed-paper-title">Paper trade history</h3>
          </div>
          <span>{model.closedTrades.length}</span>
        </div>

        {model.closedTrades.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Trade</th>
                  <th>Entry</th>
                  <th>Exit</th>
                  <th>Net P&L</th>
                  <th>Return</th>
                  <th>Charges</th>
                  <th>Exit</th>
                  <th>Closed</th>
                </tr>
              </thead>
              <tbody>
                {model.closedTrades.map((trade) => (
                  <tr key={trade.positionId}>
                    <td>
                      <strong>{trade.symbol}</strong>
                      <span>{trade.side} · {trade.market} · Qty {trade.quantity}</span>
                    </td>
                    <td>{trade.entry}</td>
                    <td>{trade.exit}</td>
                    <td data-tone={trade.netPnlTone}><strong>{trade.netPnl}</strong></td>
                    <td>{trade.netReturn}</td>
                    <td>{trade.charges}</td>
                    <td>{trade.exitReason}</td>
                    <td>{trade.closedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.empty}>No closed paper trades yet.</p>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="ended-paper-title">
        <div className={styles.panelHead}>
          <div>
            <p className={styles.eyebrow}>Not Opened</p>
            <h3 id="ended-paper-title">Cancelled & expired plans</h3>
          </div>
          <span>{model.terminalRequests.length}</span>
        </div>

        {model.terminalRequests.length ? (
          <div className={styles.simpleList}>
            {model.terminalRequests.map((request) => (
              <article key={request.requestId}>
                <div>
                  <strong>{request.symbol}</strong>
                  <span>{request.market} · Qty {request.quantity}</span>
                </div>
                <div>
                  <strong>{request.statusLabel}</strong>
                  <span>{request.terminalAt}</span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.empty}>No cancelled or expired paper plans.</p>
        )}
      </section>

      <footer className={styles.footer}>
        Paper P&L is based on simulated fills and configured assumptions. Open P&L is shown only when every required market price is fresh.
      </footer>
    </section>
  );
}
