import type { Metadata } from "next";
import Link from "next/link";
import { TradingViewAdvancedChart } from "@/components/market/tradingview-advanced-chart";
import { MarketModeNav } from "@/components/market/market-mode-nav";
import {
  buildEquitySwingWorkspace,
  defaultEquitySwingWorkspace
} from "@/modules/market-data/equity-swing-workspace";
import styles from "./equities.module.css";

export const metadata: Metadata = {
  title: "Equity Swing Workspace",
  description:
    "Daily and weekly NSE/BSE chart context with research and paper-trade handoff. Public Indian cash quotes remain provider-gated."
};

export default async function EquitySwingPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested = buildEquitySwingWorkspace(
    params.exchange,
    params.symbol,
    params.timeframe
  );
  const workspace = requested ?? defaultEquitySwingWorkspace();
  const hadExplicitRequest =
    typeof params.exchange === "string" ||
    typeof params.symbol === "string" ||
    typeof params.timeframe === "string";
  const invalidRequest = hadExplicitRequest && requested === null;

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Indian markets · Cash equities</p>
          <h1>Equity swing workspace</h1>
          <p>
            Use a reviewed NSE/BSE chart mapping for daily or weekly context,
            then carry the exact exchange and symbol into Research, Trader and
            Paper Trades. Public LTP, bid/ask and market depth remain unavailable
            until a licensed feed or user-scoped broker snapshot supplies them.
          </p>
        </div>
        <MarketModeNav current="equities" className={styles.marketNav} />
      </header>

      <section className={styles.selector} aria-labelledby="equity-selector-title">
        <div>
          <p className={styles.eyebrow}>Instrument</p>
          <h2 id="equity-selector-title">Choose a cash equity</h2>
          <p>
            NIVEDGE validates the exchange/symbol pair before constructing an
            external chart identity. It does not guess unsupported contracts.
          </p>
        </div>
        <form action="/markets/equities" method="get">
          <label>
            <span>Exchange</span>
            <select name="exchange" defaultValue={workspace.instrument.exchange}>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
          </label>
          <label>
            <span>Cash symbol</span>
            <input
              name="symbol"
              defaultValue={workspace.instrument.symbol}
              maxLength={40}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="equity-symbol-help"
            />
            <small id="equity-symbol-help">Exact exchange symbol only.</small>
          </label>
          <label>
            <span>Chart timeframe</span>
            <select name="timeframe" defaultValue={workspace.timeframe}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          <button type="submit">Open equity</button>
        </form>
        {invalidRequest ? (
          <p className={styles.invalid} role="alert">
            That exchange/symbol could not be mapped safely. Showing the default
            NSE:INFY daily workspace instead.
          </p>
        ) : null}
      </section>

      <section className={styles.instrumentPanel} aria-labelledby="equity-title">
        <div className={styles.instrumentHead}>
          <div>
            <p className={styles.eyebrow}>
              {workspace.instrument.exchange} · Cash equity
            </p>
            <h2 id="equity-title">{workspace.instrument.symbol}</h2>
            <span>{workspace.timeframe === "weekly" ? "Weekly" : "Daily"} swing context</span>
          </div>
          <div className={styles.dataState}>
            <span>Public quote</span>
            <strong>Unavailable</strong>
            <small>Chart context ≠ executable price</small>
          </div>
        </div>

        <dl className={styles.facts}>
          <div>
            <dt>Last traded price</dt>
            <dd>Unavailable</dd>
          </div>
          <div>
            <dt>Bid / ask</dt>
            <dd>Unavailable</dd>
          </div>
          <div>
            <dt>Market depth</dt>
            <dd>Broker-scoped only</dd>
          </div>
          <div>
            <dt>Chart mapping</dt>
            <dd>{workspace.tradingViewSymbol}</dd>
          </div>
          <div>
            <dt>Corporate events</dt>
            <dd>No reviewed feed</dd>
          </div>
          <div>
            <dt>Execution</dt>
            <dd>Disabled</dd>
          </div>
        </dl>
      </section>

      <section className={styles.chartPanel} aria-labelledby="equity-chart-title">
        <header>
          <div>
            <p className={styles.eyebrow}>External chart context</p>
            <h2 id="equity-chart-title">
              {workspace.instrument.symbol} · {workspace.timeframe}
            </h2>
          </div>
          <span>
            TradingView · {workspace.instrument.exchange} mapping ·{" "}
            {workspace.chartInterval === "W" ? "weekly" : "daily"} interval
          </span>
        </header>
        <TradingViewAdvancedChart
          symbol={workspace.tradingViewSymbol}
          label={workspace.instrument.instrument}
          interval={workspace.chartInterval}
        />
      </section>

      <section className={styles.workflow} aria-labelledby="equity-workflow-title">
        <div>
          <p className={styles.eyebrow}>Swing workflow</p>
          <h2 id="equity-workflow-title">
            Chart first. Thesis second. Paper plan before execution.
          </h2>
          <p>
            These links preserve the exact exchange and symbol. Research records,
            page-session ideas, paper drafts and broker-confirmed positions remain
            separate states.
          </p>
        </div>
        <div className={styles.workflowLinks}>
          <Link href={workspace.researchHref}>
            <strong>Research</strong>
            <span>Check eligible published records and limitations.</span>
          </Link>
          <Link href={workspace.traderHref}>
            <strong>Trader</strong>
            <span>Open the validated cash symbol with chart + paper planning.</span>
          </Link>
          <Link href={workspace.paperTradesHref}>
            <strong>Paper Trades</strong>
            <span>Review drafts and simulated records without a broker order.</span>
          </Link>
        </div>
      </section>

      <section className={styles.boundary} aria-labelledby="equity-boundary-title">
        <div>
          <p className={styles.eyebrow}>Data boundary</p>
          <h2 id="equity-boundary-title">An external chart is not a NIVEDGE quote feed.</h2>
        </div>
        <p>
          The chart can provide market context for a validated NSE/BSE cash symbol.
          NIVEDGE does not copy the chart into its own LTP, bid/ask, market-depth,
          P&amp;L or fill fields. Those values require a licensed public feed or a
          user-scoped broker response with its own freshness and authorization.
        </p>
        <Link href="/brokers">Review broker availability →</Link>
      </section>
    </main>
  );
}
