import Link from "next/link";
import { ZerodhaLiveStream } from "./zerodha-live-stream";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import {
  getZerodhaReadiness,
  invokeZerodhaEdge,
  verifiedDevelopmentAccessToken,
  type ZerodhaConnectionStatus,
  type ZerodhaMarketQuote,
  type ZerodhaPortfolio
} from "@/modules/brokers/zerodha-edge-server";
import styles from "./brokers.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development broker connections", robots: { index: false, follow: false } };

const notices: Readonly<Record<string, string>> = {
  connected: "Zerodha read-only account connection completed.",
  cancelled: "Zerodha login was cancelled.",
  "invalid-callback": "The broker callback was invalid and was rejected.",
  "state-expired": "The one-time broker login state expired. Start the connection again.",
  "token-exchange-failed": "Zerodha did not accept the one-time request token.",
  "account-mismatch": "The returned broker identity did not match the verified account.",
  "storage-failed": "The broker session could not be stored safely. Start the connection again.",
  "provider-verification-failed": "Zerodha account verification could not be completed.",
  "configuration-required": "Provider credentials and the broker encryption key must be configured before connection.",
  "verify-session": "Verify this browser with your authenticator before changing broker access.",
  "already-connected": "Zerodha is already connected. Disconnect it before starting a new broker login.",
  disconnected: "Zerodha API access was revoked and the local encrypted credential was removed.",
  "already-disconnected": "Zerodha is already disconnected.",
  "expired-cleaned": "The expired Zerodha session was removed locally. You can connect again.",
  "revocation-pending": "NIVEDGE read access is disabled. Zerodha revocation is still pending and can be retried safely.",
  "revocation-manual": "NIVEDGE read access is blocked, but the provider token could not be opened for automatic revocation. Revoke the app from Zerodha Connected Apps if needed.",
  "connection-changed": "The broker connection changed while the disconnect was being processed. Refresh and try again.",
  unavailable: "The broker control plane is temporarily unavailable."
};

function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}

export default async function DevelopmentBrokersPage({
  searchParams
}: {
  searchParams: Promise<{ zerodha?: string; sync?: string; quote?: string; instrument?: string }>;
}) {
  const { client, userId } = await getApprovedDevelopmentAccount();
  const params = await searchParams;
  const [readiness, verified] = await Promise.all([
    getZerodhaReadiness(),
    verifiedDevelopmentAccessToken(client, userId)
  ]);

  let connection: ZerodhaConnectionStatus | null = null;
  let portfolio: ZerodhaPortfolio | null = null;
  let portfolioError: string | null = null;
  let marketQuote: ZerodhaMarketQuote | null = null;
  let marketQuoteError: string | null = null;
  const requestedInstrument = typeof params.instrument === "string" && params.instrument.length <= 96
    ? params.instrument.trim().toUpperCase()
    : "NSE:INFY";

  if (verified) {
    const statusResult = await invokeZerodhaEdge("status", verified.accessToken);
    const statusBody = statusResult.body as ZerodhaConnectionStatus | { error?: string } | null;
    if (statusResult.ok && statusBody && "connected" in statusBody) connection = statusBody;

    if (params.quote === "1" && connection?.connected) {
      if (!verified.freshTotp) {
        marketQuoteError = "Refresh authenticator verification before requesting broker market depth.";
      } else {
        const quoteResult = await invokeZerodhaEdge(
          "market-quote",
          verified.accessToken,
          { instrument: requestedInstrument }
        );
        if (quoteResult.ok) {
          marketQuote = quoteResult.body as ZerodhaMarketQuote;
        } else {
          const error = quoteResult.body as { error?: string } | null;
          marketQuoteError = error?.error === "invalid_instrument"
            ? "Use a reviewed Kite instrument such as NSE:INFY, NSE:NIFTY 50 or a valid exchange:symbol pair."
            : error?.error === "fresh_aal2_required"
              ? "Refresh authenticator verification before requesting broker market depth."
              : error?.error === "reauthorization_required"
                ? "The Zerodha session is no longer valid. Connect Zerodha again."
                : error?.error === "rate_limited"
                  ? "Zerodha rate-limited this quote request. Try again later."
                  : "Broker market depth could not be refreshed.";
        }
      }
    }

    if (params.sync === "1" && connection?.connected) {
      const portfolioResult = await invokeZerodhaEdge("portfolio", verified.accessToken);
      if (portfolioResult.ok) {
        portfolio = portfolioResult.body as ZerodhaPortfolio;
      } else {
        const error = portfolioResult.body as { error?: string } | null;
        portfolioError = error?.error === "fresh_aal2_required"
          ? "Verify this browser with your authenticator before refreshing broker data."
          : error?.error === "provider_revocation_pending"
            ? "Broker reads stay blocked until the pending Zerodha revocation is resolved."
            : error?.error === "reauthorization_required"
              ? "The Zerodha session is no longer valid. Connect Zerodha again."
              : error?.error === "rate_limited"
                ? "Zerodha rate-limited this refresh. Try again later."
                : "Read-only broker data could not be refreshed.";
      }
    }
  }

  const notice = params.zerodha && notices[params.zerodha] ? notices[params.zerodha] : null;
  const aal2 = verified?.assurance === "aal2";
  const freshTotp = verified?.freshTotp === true;
  const connectionState = connection?.state ?? "not_connected";
  const accountStateLabel = connectionState === "connected"
    ? connection?.account ?? "Connected"
    : connectionState === "expired"
      ? "Session expired"
      : connectionState === "revocation_pending"
        ? "Revocation pending"
        : "Not connected";
  const accountStateDetail = connectionState === "connected" && connection?.expiresAt
    ? "Session expires " + new Date(connection.expiresAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : connectionState === "expired"
      ? "The stored API session is no longer usable. Reconnect through Zerodha."
      : connectionState === "revocation_pending"
        ? "NIVEDGE reads are blocked while provider revocation is retried."
        : "No active read-only broker session.";

  return (
    <main id="main-content" className={styles.page}>
      <nav className={styles.backLinks} aria-label="Broker workspace navigation">
        <Link href="/development">Development account</Link>
        <Link href="/brokers">Public broker readiness</Link>
      </nav>

      <section className={styles.hero} aria-labelledby="development-broker-title">
        <div>
          <p className={styles.eyebrow}>Read-only broker connection</p>
          <h1 id="development-broker-title">Connect Zerodha without enabling order submission.</h1>
          <p>
            NIVEDGE uses Zerodha&apos;s broker-hosted login. Passwords and TOTP codes stay with Zerodha.
            The returned access token is encrypted server-side and is used only for your profile,
            holdings and positions in this workspace.
          </p>
        </div>
        <aside>
          <span>Execution boundary</span>
          <strong>Live orders disabled</strong>
          <p>Portfolio reads never grant NIVEDGE permission to place, modify or cancel an order.</p>
        </aside>
      </section>

      {notice ? <p className={styles.notice} role={params.zerodha === "connected" ? "status" : "alert"}>{notice}</p> : null}

      <section className={styles.statusGrid} aria-label="Zerodha integration status">
        <article>
          <span>Control plane</span>
          <strong>{readiness.runtimeReady ? "Configured" : "Configuration required"}</strong>
          <p>{readiness.runtimeReady ? "Provider + encryption prerequisites are available." : "No fake connection is exposed while required secrets are absent."}</p>
        </article>
        <article>
          <span>Session security</span>
          <strong>{freshTotp ? "Recent TOTP verified" : aal2 ? "Refresh required" : "Step-up required"}</strong>
          <p>Connect, disconnect, revocation retry and portfolio refresh require a TOTP proof from the last 10 minutes.</p>
        </article>
        <article>
          <span>Zerodha account</span>
          <strong>{accountStateLabel}</strong>
          <p>{accountStateDetail}</p>
        </article>
      </section>

      <section className={styles.connectPanel} aria-labelledby="connect-zerodha">
        <div>
          <p className={styles.eyebrow}>Official Kite Connect v3 flow</p>
          <h2 id="connect-zerodha">Zerodha Kite Connect</h2>
          <p>
            Login starts on <strong>kite.zerodha.com</strong>. NIVEDGE exchanges the one-time
            request token only on the server, validates the returned Zerodha account, and stores
            only an AES-GCM encrypted access token.
          </p>
          {readiness.callbackUrl ? (
            <p className={styles.callback}><span>Registered callback URL</span><code>{readiness.callbackUrl}</code></p>
          ) : null}
        </div>
        <div className={styles.connectActions}>
          {!freshTotp ? (
            <Link className={styles.secondary} href="/development/security?reauth=broker">
              {aal2 ? "Refresh broker verification" : "Verify this session"}
            </Link>
          ) : null}
          <form method="post" action="/development/brokers/zerodha/connect">
            <button
              type="submit"
              disabled={!readiness.runtimeReady || !freshTotp || connectionState === "connected" || connectionState === "revocation_pending"}
            >
              {connectionState === "connected"
                ? "Zerodha connected"
                : connectionState === "revocation_pending"
                  ? "Resolve revocation first"
                  : connectionState === "expired"
                    ? "Reconnect Zerodha"
                    : "Connect Zerodha"}
            </button>
          </form>
          {!readiness.runtimeReady ? (
            <p className={styles.missing}>
              Missing server configuration: {readiness.missingConfiguration.join(", ")}.
              Secret values must be added directly in Supabase project secrets, never pasted into NIVEDGE or chat.
            </p>
          ) : null}
        </div>
      </section>

      {(connectionState === "connected" || connectionState === "revocation_pending") ? (
        <section className={styles.connectionControl} aria-labelledby="zerodha-connection-control">
          <div>
            <p className={styles.eyebrow}>Connection control</p>
            <h2 id="zerodha-connection-control">{connectionState === "revocation_pending" ? "Finish provider revocation" : "Disconnect Zerodha safely"}</h2>
            <p>
              {connectionState === "revocation_pending"
                ? "NIVEDGE has already disabled local broker reads. Retry the provider logout so the remaining encrypted revocation credential can be erased."
                : "Disconnect first disables NIVEDGE read access, then invalidates the Zerodha API session. If Zerodha is temporarily unreachable, the encrypted token stays non-readable only for a later revocation retry."}
            </p>
          </div>
          <form method="post" action="/development/brokers/zerodha/disconnect">
            <button className={styles.danger} type="submit" disabled={!freshTotp || !readiness.runtimeReady}>
              {connectionState === "revocation_pending" ? "Retry Zerodha revocation" : "Disconnect Zerodha"}
            </button>
          </form>
        </section>
      ) : null}

      {connectionState === "connected" ? (
        <section className={styles.marketDepth} aria-labelledby="zerodha-market-depth">
          <div className={styles.portfolioHead}>
            <div>
              <p className={styles.eyebrow}>Broker-connected market data</p>
              <h2 id="zerodha-market-depth">Quote &amp; 5-level market depth</h2>
              <p>
                Fetched on demand from Zerodha Kite Connect&apos;s full quote endpoint. The snapshot is not persisted
                and does not enable order placement.
              </p>
            </div>
          </div>
          <form className={styles.quoteForm} method="get" action="/development/brokers">
            <input type="hidden" name="quote" value="1" />
            <label>
              Kite instrument
              <input
                name="instrument"
                defaultValue={requestedInstrument}
                maxLength={96}
                placeholder="NSE:INFY"
                autoComplete="off"
              />
            </label>
            <button type="submit" disabled={!freshTotp || !readiness.runtimeReady}>Refresh quote &amp; depth</button>
          </form>
          {!freshTotp ? (
            <Link className={styles.refresh} href="/development/security?reauth=broker">Refresh authenticator first</Link>
          ) : null}
          {marketQuoteError ? <p role="alert" className={styles.notice}>{marketQuoteError}</p> : null}
          {marketQuote ? (
            <>
              <p className={styles.asOf}>
                {marketQuote.quote.instrument} · broker account {marketQuote.account} · exchange timestamp {marketQuote.quote.exchangeTimestamp}
              </p>
              <dl className={styles.quoteFacts}>
                <div><dt>Last</dt><dd>{money(marketQuote.quote.lastPrice)}</dd></div>
                <div><dt>Open</dt><dd>{money(marketQuote.quote.open)}</dd></div>
                <div><dt>High</dt><dd>{money(marketQuote.quote.high)}</dd></div>
                <div><dt>Low</dt><dd>{money(marketQuote.quote.low)}</dd></div>
                <div><dt>Previous close</dt><dd>{money(marketQuote.quote.close)}</dd></div>
                <div><dt>Volume</dt><dd>{marketQuote.quote.volume.toLocaleString("en-IN")}</dd></div>
              </dl>
              <div className={styles.depthGrid}>
                <div>
                  <h3>Buy depth</h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead><tr><th>Price</th><th>Qty</th><th>Orders</th></tr></thead>
                      <tbody>
                        {marketQuote.quote.buyDepth.length ? marketQuote.quote.buyDepth.map((level,index) => (
                          <tr key={"buy:" + index + ":" + level.price}>
                            <td>{money(level.price)}</td><td>{level.quantity.toLocaleString("en-IN")}</td><td>{level.orders}</td>
                          </tr>
                        )) : <tr><td colSpan={3}>No buy depth returned.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <h3>Sell depth</h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead><tr><th>Price</th><th>Qty</th><th>Orders</th></tr></thead>
                      <tbody>
                        {marketQuote.quote.sellDepth.length ? marketQuote.quote.sellDepth.map((level,index) => (
                          <tr key={"sell:" + index + ":" + level.price}>
                            <td>{money(level.price)}</td><td>{level.quantity.toLocaleString("en-IN")}</td><td>{level.orders}</td>
                          </tr>
                        )) : <tr><td colSpan={3}>No sell depth returned.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <ZerodhaLiveStream
                instrument={marketQuote.quote.instrument}
                enabled={freshTotp && readiness.runtimeReady}
              />
              <p className={styles.boundary}>
                The live relay authenticates through the current Nivedge session, decrypts the broker token only inside the Supabase Edge Function,
                subscribes to one verified instrument in Kite full mode, and never relays Zerodha order postbacks.
                Live order submission stays disabled.
              </p>
            </>
          ) : (
            <p className={styles.empty}>Enter an exchange:symbol instrument to request a current broker snapshot. No background polling is enabled.</p>
          )}
        </section>
      ) : null}

      {connectionState === "connected" ? (
        <section className={styles.portfolio} aria-labelledby="zerodha-portfolio">
          <div className={styles.portfolioHead}>
            <div>
              <p className={styles.eyebrow}>Read-only account sync</p>
              <h2 id="zerodha-portfolio">Holdings &amp; positions</h2>
              <p>Fetched on demand from Zerodha. This page does not persist the portfolio response.</p>
            </div>
            {freshTotp ? (
              <Link className={styles.refresh} href="/development/brokers?sync=1">Refresh from Zerodha</Link>
            ) : (
              <Link className={styles.refresh} href="/development/security?reauth=broker">Refresh authenticator first</Link>
            )}
          </div>
          {portfolioError ? <p role="alert" className={styles.notice}>{portfolioError}</p> : null}
          {portfolio ? (
            <>
              <p className={styles.asOf}>Broker account {portfolio.account} · refreshed {new Date(portfolio.asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              <div className={styles.tables}>
                <div>
                  <h3>Holdings <span>{portfolio.holdings.length}</span></h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead><tr><th>Instrument</th><th>Qty</th><th>Avg</th><th>Last</th><th>P&amp;L</th></tr></thead>
                      <tbody>
                        {portfolio.holdings.length ? portfolio.holdings.map(row => (
                          <tr key={row.exchange + ":" + row.symbol}>
                            <td><strong>{row.symbol}</strong><small>{row.exchange} · {row.product}</small></td>
                            <td>{row.quantity}</td><td>{money(row.averagePrice)}</td><td>{money(row.lastPrice)}</td><td>{money(row.pnl)}</td>
                          </tr>
                        )) : <tr><td colSpan={5}>No holdings returned by Zerodha.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <h3>Open/net positions <span>{portfolio.positions.length}</span></h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead><tr><th>Instrument</th><th>Qty</th><th>Avg</th><th>Last</th><th>P&amp;L</th></tr></thead>
                      <tbody>
                        {portfolio.positions.length ? portfolio.positions.map(row => (
                          <tr key={row.exchange + ":" + row.symbol + ":" + row.product}>
                            <td><strong>{row.symbol}</strong><small>{row.exchange} · {row.product}</small></td>
                            <td>{row.quantity}</td><td>{money(row.averagePrice)}</td><td>{money(row.lastPrice)}</td><td>{money(row.pnl)}</td>
                          </tr>
                        )) : <tr><td colSpan={5}>No open/net positions returned by Zerodha.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <p className={styles.boundary}>Live order submission stays disabled. Broker portfolio data is not written into NIVEDGE paper-trading records.</p>
            </>
          ) : (
            <p className={styles.empty}>Refresh only when you want a current read-only view. No background portfolio polling is enabled.</p>
          )}
        </section>
      ) : null}
    </main>
  );
}
