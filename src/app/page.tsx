import Link from "next/link";

const workflow = [
  ["01", "Scan", "Start with your watchlist, market shortlist or option chain instead of digging through unrelated screens."],
  ["02", "Open", "See the chart, contract details, source, key levels and risks in one place."],
  ["03", "Plan", "Set your own entry, stop, target and quantity before doing anything with real money."],
  ["04", "Paper trade", "Test the plan without sending an order to a broker."],
  ["05", "Track", "Follow positions, alerts and journal notes from the same workspace."]
] as const;

const markets = [
  ["Options", "Primary", "NIFTY, BANK NIFTY, stock options, expiries, strikes, Greeks, OI and strategy workflows."],
  ["Equity swing", "India + global", "Watchlists, charts, alerts, setup tracking and a cleaner trade journal for longer holds."],
  ["Crypto", "Next", "Spot and perpetual workflows with 24×7 market context and exchange-specific risk controls."],
  ["Forex", "Next", "Pairs, sessions, pip-aware planning and broker-specific margin context."]
] as const;

export default function HomePage() {
  return (
    <main id="main-content">
      <section className="home-hero page-frame" aria-labelledby="page-title">
        <div className="hero-copy">
          <p className="kicker">Trading workspace for active markets</p>
          <h1 id="page-title">Options first. Everything else where you expect it.</h1>
          <p className="hero-lede">
            NIVEDGE is being built around the way traders actually work:
            watchlists, option chains, charts, paper trades, positions,
            alerts, journals and broker connections — without turning the
            screen into a noisy terminal.
          </p>
          <div className="hero-actions">
            <Link className="primary-link" href="/trader">
              Open workspace <span aria-hidden="true">→</span>
            </Link>
            <Link className="text-link" href="/options">Options</Link>
            <Link className="text-link" href="/brokers">Brokers</Link>
          </div>
          <p className="hero-guardrail">
            Paper and live activity are always kept separate. Live orders
            will require an explicit user confirmation through a supported
            broker connection.
          </p>
        </div>

        <aside className="evidence-console" aria-label="NIVEDGE workspace overview">
          <div className="console-topline">
            <span>Workspace</span>
            <span>India-first</span>
          </div>
          <div className="console-title">
            Built around the screens traders already know.
          </div>
          <ol className="console-steps">
            <li>
              <span className="step-index">A</span>
              <div>
                <strong>Option Chain</strong>
                <small>Expiry, strikes, OI, IV and Greeks when market data is connected</small>
              </div>
              <span className="state-tag">Primary</span>
            </li>
            <li>
              <span className="step-index">B</span>
              <div>
                <strong>Watchlist & Charts</strong>
                <small>Keep the instruments you care about close to the chart and setup</small>
              </div>
              <span className="state-tag">Core</span>
            </li>
            <li>
              <span className="step-index">C</span>
              <div>
                <strong>Paper Trades</strong>
                <small>Plan and practise without sending a broker order</small>
              </div>
              <span className="state-tag">Safe</span>
            </li>
            <li>
              <span className="step-index">D</span>
              <div>
                <strong>Broker Connections</strong>
                <small>Zerodha, Upstox and Dhan are the first connection targets</small>
              </div>
              <span className="state-tag">Planned</span>
            </li>
          </ol>
          <div className="console-foot">
            NIVEDGE does not show made-up live prices while a real market-data source is not connected.
          </div>
        </aside>
      </section>

      <section className="principles-band">
        <div className="page-frame principles-grid">
          <article>
            <span className="mini-label">01 / Options first</span>
            <h2>Made for the Indian trading day.</h2>
            <p>
              Expiry, strikes, lots, OI, IV, Greeks, NIFTY, BANK NIFTY and
              India VIX belong near the trade — not buried behind generic dashboards.
            </p>
          </article>
          <article>
            <span className="mini-label">02 / One workspace</span>
            <h2>Fewer page switches.</h2>
            <p>
              Search, chart, setup details, paper planning, positions and
              journal context should stay close enough to scan quickly.
            </p>
          </article>
          <article>
            <span className="mini-label">03 / Plain language</span>
            <h2>Trading terms, not product jargon.</h2>
            <p>
              Familiar labels such as Watchlist, Option Chain, Positions,
              Orders, Alerts and Brokers are used wherever traders already know them.
            </p>
          </article>
        </div>
      </section>

      <section className="section-block page-frame" aria-labelledby="flow-title">
        <div className="section-heading">
          <p className="kicker">How the workspace should feel</p>
          <h2 id="flow-title">From finding a trade to tracking it, without losing your place.</h2>
        </div>
        <ol className="flow-list">
          {workflow.map(([number, title, description]) => (
            <li key={number}>
              <span className="flow-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="verification-section page-frame" aria-labelledby="markets-title">
        <div className="verification-intro">
          <p className="kicker">Markets</p>
          <h2 id="markets-title">One familiar shell, adapted to each market.</h2>
          <p>
            Options come first. Equity swing, crypto and forex will use the
            same account and workspace patterns without forcing Indian-market
            assumptions onto every asset class.
          </p>
          <Link className="text-link" href="/trader">
            Enter trader workspace →
          </Link>
        </div>
        <div className="layer-stack" role="list" aria-label="NIVEDGE market priorities">
          {markets.map(([name, status, description], index) => (
            <div role="listitem" key={name}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{name} · {status}</strong>
              <small>{description}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="compliance-strip">
        <div className="page-frame compliance-inner">
          <p className="kicker">Built in India, usable anywhere</p>
          <p className="compliance-copy">
            Indian traders are the first design priority, while the product
            keeps symbols, timestamps, account connections and market-specific
            rules structured so crypto, forex and global equities can fit
            without making the interface unfamiliar.
          </p>
        </div>
      </section>
    </main>
  );
}
