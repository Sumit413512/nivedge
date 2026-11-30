import Link from "next/link";
import {
  filterPaperPortfolioByOptionSelection,
  type PaperPortfolioOptionSelection
} from "@/modules/paper-trading/portfolio-filter";
import type {
  PaperTradeDetailLoadResult,
  PaperTradePortfolioLoadResult,
  PaperTradeReadUnavailableResult
} from "@/modules/paper-trading/read-loader";
import { PaperTradeDetailView } from "./paper-trade-detail-view";
import { PaperTradeListView } from "./paper-trade-list-view";
import styles from "./paper-trade-route-state.module.css";

export interface PaperTradePortfolioRouteStateProps {
  readonly result: PaperTradePortfolioLoadResult;
  readonly selection?: PaperPortfolioOptionSelection;
}

export interface PaperTradeDetailRouteStateProps {
  readonly result: PaperTradeDetailLoadResult;
}

function PersistenceUnavailableState({
  result
}: {
  readonly result: PaperTradeReadUnavailableResult;
}) {
  const environmentUnverified =
    result.reason === "environment_unverified";

  return (
    <section
      className={styles.stateCard}
      data-state="persistence-unavailable"
      role="status"
      aria-labelledby="paper-storage-title"
    >
      <p className={styles.eyebrow}>Paper Trading</p>
      <h1 id="paper-storage-title">
        {environmentUnverified
          ? "Paper Trades are not available yet."
          : "Paper Trade storage is not connected yet."}
      </h1>
      <p className={styles.copy}>
        {environmentUnverified
          ? "NIVEDGE is waiting for its own verified trade-storage environment. Your paper-trade history will not be loaded from an unverified source."
          : "NIVEDGE has not connected durable Paper Trade storage for this environment yet. No sample trades or made-up P&L are shown instead."}
      </p>
      <div className={styles.statusGrid} aria-label="Paper storage status">
        <div><span>Session drafts</span><strong>Available in this tab</strong></div>
        <div><span>Account history</span><strong>{environmentUnverified ? "Awaiting verified storage" : "Not connected"}</strong></div>
        <div><span>Broker orders</span><strong>Not enabled</strong></div>
      </div>
      <div className={styles.actions}>
        <Link className={styles.primaryAction} href="/markets">Create another paper plan</Link>
        <Link href="/security">Review account safety</Link>
      </div>
      <div className={styles.boundary}>
        <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
        <span>No live broker order is created by this screen.</span>
      </div>
    </section>
  );
}

function optionSelectionLabel(
  selection: PaperPortfolioOptionSelection
): string {
  const parts = [selection.underlying];
  if (selection.expiry) parts.push(selection.expiry);
  if (selection.strike !== undefined) {
    parts.push(
      new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 4
      }).format(selection.strike)
    );
  }
  if (selection.optionSide) {
    parts.push(selection.optionSide.toUpperCase());
  }
  return parts.join(" · ");
}

function AccountHistoryFilterNotice({
  selection,
  matchedRows,
  excludedUnclassifiedRows
}: {
  readonly selection: PaperPortfolioOptionSelection;
  readonly matchedRows: number;
  readonly excludedUnclassifiedRows: number;
}) {
  return (
    <aside
      className={styles.notice}
      data-state="account-history-filter"
      role="status"
    >
      <div>
        <strong>
          Account history filtered by stored contract identity.
        </strong>
        <p>
          {optionSelectionLabel(selection)} · {matchedRows} stored record
          {matchedRows === 1 ? "" : "s"} matched.
          {excludedUnclassifiedRows > 0
            ? ` ${excludedUnclassifiedRows} older or unclassified record${excludedUnclassifiedRows === 1 ? "" : "s"} stayed outside this view because exact option identity is unavailable.`
            : ""}
        </p>
      </div>
      <Link className={styles.noticeAction} href="/paper-trades">
        Show all history
      </Link>
    </aside>
  );
}

function MarketDataUnavailableNotice() {
  return (
    <aside
      className={styles.notice}
      data-state="market-data-unavailable"
      role="status"
    >
      <div>
        <strong>Current market price is unavailable.</strong>
        <p>
          Open-trade current P&amp;L stays hidden until a fresh market price is
          available. Closed results and existing paper history remain unchanged.
        </p>
      </div>
      <span>History still available</span>
    </aside>
  );
}

export function PaperTradeAuthenticationRequiredState() {
  return (
    <section
      className={styles.stateCard}
      data-state="authentication-required"
      role="status"
      aria-labelledby="paper-auth-title"
    >
      <p className={styles.eyebrow}>Paper Trades</p>
      <h1 id="paper-auth-title">Sign in to view your Paper Trades.</h1>
      <p className={styles.copy}>
        Paper Trades are private to your NIVEDGE account. Once verified Paper
        Trade storage is available, sign in to view your own simulated trades
        and history.
      </p>
      <div className={styles.actions}>
        <Link className={styles.primaryAction} href="/sign-in">Sign in</Link>
        <Link href="/register">Create an account</Link>
      </div>
      <div className={styles.boundary}>
        <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
        <span>Signing in does not place a broker order.</span>
      </div>
    </section>
  );
}

export function PaperTradePortfolioRouteState({
  result,
  selection
}: PaperTradePortfolioRouteStateProps) {
  if (result.status === "persistence_unavailable") {
    return <PersistenceUnavailableState result={result} />;
  }

  const filtered =
    selection === undefined
      ? null
      : filterPaperPortfolioByOptionSelection(
          result.portfolio,
          selection
        );
  const portfolio = filtered?.portfolio ?? result.portfolio;

  return (
    <div className={styles.stack} data-state="portfolio-ready">
      {filtered ? (
        <AccountHistoryFilterNotice
          selection={filtered.selection}
          matchedRows={filtered.counts.matchedRows}
          excludedUnclassifiedRows={
            filtered.counts.excludedUnclassifiedRows
          }
        />
      ) : null}
      {result.marketDataStatus === "unavailable" ? (
        <MarketDataUnavailableNotice />
      ) : null}
      <PaperTradeListView portfolio={portfolio} />
    </div>
  );
}

export function PaperTradeDetailRouteState({
  result
}: PaperTradeDetailRouteStateProps) {
  if (result.status === "persistence_unavailable") {
    return <PersistenceUnavailableState result={result} />;
  }

  if (result.status === "not_found") {
    return (
      <section
        className={styles.stateCard}
        data-state="not-found"
        aria-labelledby="paper-trade-not-found-title"
      >
        <p className={styles.eyebrow}>Paper Trade</p>
        <h1 id="paper-trade-not-found-title">Paper trade not found.</h1>
        <p className={styles.copy}>
          We could not find this paper trade. Check the link or return to your
          Paper Trades list when the feature is available.
        </p>
        <div className={styles.actions}>
          <Link className={styles.primaryAction} href="/paper-trades">Return to Paper Trades</Link>
          <Link href="/markets">Open Markets</Link>
        </div>
        <div className={styles.boundary}>
          <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
          <span>No account or trade details are revealed by this state.</span>
        </div>
      </section>
    );
  }

  return (
    <div className={styles.stack} data-state="detail-ready">
      <PaperTradeDetailView trade={result.trade} />
    </div>
  );
}
