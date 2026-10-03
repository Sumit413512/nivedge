import Link from "next/link";

const workflow = [
  ["01", "Pick a market", "Open your watchlist, option chain or trade ideas and focus only on what you want to trade."],
  ["02", "Check the trade", "See the chart, price levels, source, risk and basic details in one place."],
  ["03", "Set your plan", "Enter your own entry, stop loss, target and quantity before taking any action."],
  ["04", "Paper trade first", "Practise the trade without sending an order to your broker."],
  ["05", "Track it", "Follow positions, alerts and notes from the same screen."]
] as const;

const markets = [
  ["Options", "Main focus", "NIFTY, BANK NIFTY, stock options, expiry, strikes, OI, IV, Greeks and strategies."],
  ["Equity swing", "India + global", "Watchlists, charts, alerts and trade tracking for multi-day and multi-week trades."],
  ["Crypto", "Coming next", "Spot and futures-style crypto workflows with 24×7 market tracking."],
  ["Forex", "Coming next", "Currency pairs, sessions, spreads and simple trade planning."]
] as const;

export default function HomePage() {
  return (
    <main id="main-content">
      <section className="home-hero page-frame" aria-labelledby="page-title">
        <div className="hero-copy">
          <p className="kicker">Built for Indian traders</p>
          <h1 id="page-title">Trade options with a cleaner, simpler screen.</h1>
          <p className="hero-lede">
            NIVEDGE brings the screens traders use every day into one place:
            Option Chain, Charts, Watchlist, Paper Trades, Positions, Alerts,
            Trade Ideas and Broker Connections.
          </p>
          <div className="hero-actions">
            <Link className="primary-link" href="/trader">
              Start Trading View <span aria-hidden="true">→</span>
            </Link>
            <Link className="text-link" href="/options">Open Option Chain</Link>
            <Link className="text-link" href="/brokers">Connect Broker</Link>
          </div>
          <p className="hero-guardrail">
            Paper trading stays separate from live trading. No live order is sent
            unless you review and confirm it through a supported broker.
          </p>
        </div>

        <aside className="evidence-console" aria-label="NIVEDGE trading overview">
          <div className="console-topline">
            <span>Trading View</span>
            <span>India First</span>
          </div>
          <div className="console-title">
            Everything you need, without unnecessary clutter.
          </div>
          <ol className="console-steps">
            <li>
              <span className="step-index">A</span>
              <div>
                <strong>Option Chain</strong>
                <small>Expiry, strikes, OI, IV and Greeks when live market data is connected</small>
              </div>
              <span className="state-tag">Main</span>
            </li>
            <li>
              <span className="step-index">B</span>
              <div>
                <strong>Charts & Watchlist</strong>
                <small>Keep the stocks and contracts you follow close to the chart</small>
              </div>
              <span className="state-tag">Daily</span>
            </li>
            <li>
              <span className="step-index">C</span>
              <div>
                <strong>Paper Trading</strong>
                <small>Practise entry, stop loss and target before using real money</small>
              </div>
              <span className="state-tag">Ready</span>
            </li>
            <li>
              <span className="step-index">D</span>
              <div>
                <strong>Broker Connection</strong>
                <small>Zerodha, Upstox and Dhan are the first broker targets</small>
              </div>
              <span className="state-tag">Next</span>
            </li>
          </ol>
          <div className="console-foot">
            If a real market feed is not connected, NIVEDGE shows “Unavailable” instead of made-up prices.
          </div>
        </aside>
      </section>

      <section className="principles-band">
        <div className="page-frame principles-grid">
          <article>
            <span className="mini-label">01 / Options first</span>
            <h2>Made for the Indian market.</h2>
            <p>
              NIFTY, BANK NIFTY, expiry, strikes, lots, OI, IV, Greeks and India VIX
              stay close to the trade.
            </p>
          </article>
          <article>
            <span className="mini-label">02 / One screen</span>
            <h2>Less switching. Faster checking.</h2>
            <p>
              Chart, trade details, paper plan, positions and notes stay close so
              you can move through the trade without hunting across pages.
            </p>
          </article>
          <article>
            <span className="mini-label">03 / Simple words</span>
            <h2>Trading language you already know.</h2>
            <p>
              Watchlist, Option Chain, Buy, Sell, Positions, Orders, Stop Loss,
              Target, Alerts and Brokers stay exactly where traders expect them.
            </p>
          </article>
        </div>
      </section>

      <section className="section-block page-frame" aria-labelledby="flow-title">
        <div className="section-heading">
          <p className="kicker">Simple flow</p>
          <h2 id="flow-title">From finding a trade to tracking it in five clear steps.</h2>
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
          <h2 id="markets-title">Options first. More markets on the same account.</h2>
          <p>
            NIVEDGE starts with Indian options traders. Equity swing, crypto and
            forex will use the same simple layout with market-specific tools where needed.
          </p>
          <Link className="text-link" href="/trader">
            Open Trade View →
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
          <p className="kicker">India first</p>
          <p className="compliance-copy">
            Designed first for Indian options traders, while keeping the same
            simple experience ready for equity swing, crypto, forex and global markets.
          </p>
        </div>
      </section>
    </main>
  );
}
