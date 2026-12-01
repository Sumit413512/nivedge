import Link from "next/link";
import { ZerodhaLiveStream } from "./zerodha-live-stream";
import { BrokerDerivativePaperPlan } from "../../trader/broker-derivative-paper-plan";
import { BrokerDerivativePaperMonitor } from "./broker-derivative-paper-monitor";
import { BrokerDerivativePaperPositionLifecycle } from "./broker-derivative-paper-position-lifecycle";
import { TradingViewAdvancedChart } from "@/components/market/tradingview-advanced-chart";
import { buildBrokerMarketWorkbench } from "@/modules/brokers/market-workbench";
import { brokerQuoteHref, summarizeBrokerPortfolio } from "@/modules/brokers/portfolio-intelligence";
import { brokerContractHref, brokerWorkflowHref, readBrokerWorkflowInstrument } from "@/modules/brokers/workflow-context";
import { readBrokerDerivativeContract } from "@/modules/paper-trading/broker-derivative-paper-drafts";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import {
  getZerodhaReadiness,
  invokeZerodhaEdge,
  verifiedDevelopmentAccessToken,
  type ZerodhaConnectionStatus,
  type ZerodhaInstrumentMetadata,
  parseZerodhaOptionChainSnapshot,
  type ZerodhaMarketQuote,
  type ZerodhaOptionChainSnapshot,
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

function quoteMoney(value: number | null) {
  return value === null ? "—" : money(value);
}

export default async function DevelopmentBrokersPage({
  searchParams
}: {
  searchParams: Promise<{ zerodha?: string; sync?: string; quote?: string; contract?: string; instrument?: string; chain?: string; underlying?: string; expiry?: string }>;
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
  let instrumentMetadata: ZerodhaInstrumentMetadata | null = null;
  let instrumentMetadataError: string | null = null;
  let optionChain: ZerodhaOptionChainSnapshot | null = null;
  let optionChainError: string | null = null;
  const requestedUnderlying = typeof params.underlying === "string" &&
    ["NIFTY", "BANKNIFTY", "FINNIFTY"].includes(params.underlying.trim().toUpperCase())
    ? params.underlying.trim().toUpperCase()
    : "NIFTY";
  const requestedExpiry = typeof params.expiry === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.expiry)
    ? params.expiry
    : "";
  const requestedInstrument = typeof params.instrument === "string" && params.instrument.length <= 96
    ? params.instrument.trim().toUpperCase()
    : "NSE:INFY";

  if (verified) {
    const statusResult = await invokeZerodhaEdge("status", verified.accessToken);
    const statusBody = statusResult.body as ZerodhaConnectionStatus | { error?: string } | null;
    if (statusResult.ok && statusBody && "connected" in statusBody) connection = statusBody;

    if (params.chain === "1" && connection?.connected) {
      if (!verified.freshTotp) {
        optionChainError = "Refresh authenticator verification before requesting the broker Option Chain snapshot.";
      } else {
        const chainResult = await invokeZerodhaEdge(
          "option-chain",
          verified.accessToken,
          {
            underlying: requestedUnderlying,
            ...(requestedExpiry ? { expiry: requestedExpiry } : {})
          }
        );
        if (chainResult.ok) {
          optionChain = parseZerodhaOptionChainSnapshot(chainResult.body);
          if (!optionChain) optionChainError = "The broker Option Chain response failed NIVEDGE validation.";
        } else {
          const error = chainResult.body as { error?: string } | null;
          optionChainError = error?.error === "invalid_option_chain_request"
            ? "Choose NIFTY, BANKNIFTY or FINNIFTY and use a valid YYYY-MM-DD expiry when provided."
            : error?.error === "option_chain_contracts_unavailable"
              ? "No paired CE/PE contracts were available for that underlying and expiry in the current Kite instrument master."
              : error?.error === "fresh_aal2_required"
                ? "Refresh authenticator verification before requesting the broker Option Chain snapshot."
                : error?.error === "reauthorization_required"
                  ? "The Zerodha session is no longer valid. Connect Zerodha again."
                  : error?.error === "rate_limited"
                    ? "Zerodha rate-limited the Option Chain snapshot. Refresh later rather than polling."
                    : "The broker Option Chain snapshot could not be refreshed.";
        }
      }
    }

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

    if (params.contract === "1" && params.quote === "1" && connection?.connected) {
      if (!verified.freshTotp) {
        instrumentMetadataError = "Refresh authenticator verification before inspecting Kite contract metadata.";
      } else {
        const metadataResult = await invokeZerodhaEdge(
          "instrument-metadata",
          verified.accessToken,
          { instrument: requestedInstrument }
        );
        if (metadataResult.ok) {
          instrumentMetadata = metadataResult.body as ZerodhaInstrumentMetadata;
        } else {
          const error = metadataResult.body as { error?: string } | null;
          instrumentMetadataError = error?.error === "invalid_instrument"
            ? "Use a reviewed Kite exchange:symbol pair before requesting contract metadata."
            : error?.error === "instrument_not_found"
              ? "The current Kite instrument master did not contain this exact exchange:symbol contract."
              : error?.error === "fresh_aal2_required"
                ? "Refresh authenticator verification before inspecting contract metadata."
                : error?.error === "reauthorization_required"
                  ? "The Zerodha session is no longer valid. Connect Zerodha again."
                  : error?.error === "rate_limited"
                    ? "Zerodha rate-limited the instrument-master request. Try again later."
                    : "Kite contract metadata could not be verified.";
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
  if (instrumentMetadata && marketQuote &&
      (instrumentMetadata.metadata.instrument !== marketQuote.quote.instrument ||
       instrumentMetadata.metadata.instrumentToken !== marketQuote.quote.instrumentToken)) {
    instrumentMetadata = null;
    instrumentMetadataError = "Kite quote and instrument-master identity did not match, so contract metadata was rejected.";
  }
  const portfolioIntelligence = portfolio ? summarizeBrokerPortfolio(portfolio) : null;
  const marketWorkbench = marketQuote ? buildBrokerMarketWorkbench(marketQuote.quote.instrument) : null;
  const derivativeContract = instrumentMetadata
    ? readBrokerDerivativeContract(instrumentMetadata.metadata)
    : null;
  const contractHref = marketWorkbench
    ? brokerContractHref(marketWorkbench.instrument.exchange, marketWorkbench.instrument.symbol)
    : null;
  const optionsPreviewHref =
    "/development/options?symbol=" + encodeURIComponent(requestedUnderlying) +
    (requestedExpiry ? "&expiry=" + encodeURIComponent(requestedExpiry) : "");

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
          <div className={styles.backLinks}>
            <Link href={optionsPreviewHref}>Open full Options workspace preview</Link>
            {!freshTotp ? (
              <Link className={styles.refresh} href="/development/security?reauth=broker">Refresh authenticator first</Link>
            ) : null}
          </div>
          {marketQuoteError ? <p role="alert" className={styles.notice}>{marketQuoteError}</p> : null}
          {marketQuote ? (
            <>
              <p className={styles.asOf}>
                {marketQuote.quote.instrument} · broker account {marketQuote.account} · exchange timestamp {marketQuote.quote.exchangeTimestamp}
              </p>
              {marketWorkbench ? (
                <section className={styles.workbench} aria-labelledby="broker-market-workbench-title">
                  <header className={styles.workbenchHead}>
                    <div>
                      <p className={styles.eyebrow}>Broker market workbench</p>
                      <h3 id="broker-market-workbench-title">{marketWorkbench.instrument.symbol} chart + broker snapshot</h3>
                      <p>
                        Zerodha provides the authenticated quote, depth and live stream. The chart is a separate
                        reviewed external context and is never presented as broker execution data.
                      </p>
                    </div>
                    <div className={styles.workbenchActions} aria-label={marketWorkbench.instrument.instrument + " analysis shortcuts"}>
                      <Link href={marketWorkbench.traderHref}>Open Trader</Link>
                      <Link href={marketWorkbench.researchHref}>Research</Link>
                      <Link href={marketWorkbench.paperTradesHref}>Paper Trades</Link>
                      {contractHref ? <Link href={contractHref}>Contract specs</Link> : null}
                    </div>
                  </header>
                  <div className={styles.workbenchGrid}>
                    <article className={styles.chartCard}>
                      <div className={styles.cardHeading}>
                        <div>
                          <span>External chart context</span>
                          <strong>{marketWorkbench.tradingViewSymbol ?? "Mapping unavailable"}</strong>
                        </div>
                        <small>TradingView · separate from Zerodha snapshot</small>
                      </div>
                      {marketWorkbench.tradingViewSymbol ? (
                        <TradingViewAdvancedChart
                          symbol={marketWorkbench.tradingViewSymbol}
                          label={marketWorkbench.instrument.instrument}
                        />
                      ) : (
                        <div className={styles.chartUnavailable} role="note">
                          <strong>No reviewed external chart mapping for this instrument.</strong>
                          <p>{marketWorkbench.chartBoundary}</p>
                        </div>
                      )}
                    </article>
                    <article className={styles.snapshotCard}>
                      <div className={styles.cardHeading}>
                        <div>
                          <span>Zerodha full quote snapshot</span>
                          <strong>{marketWorkbench.instrument.instrument}</strong>
                        </div>
                        <small>On demand · not persisted</small>
                      </div>
                      <dl className={styles.quoteFacts}>
                        <div><dt>Last</dt><dd>{money(marketQuote.quote.lastPrice)}</dd></div>
                        <div><dt>Open</dt><dd>{money(marketQuote.quote.open)}</dd></div>
                        <div><dt>High</dt><dd>{money(marketQuote.quote.high)}</dd></div>
                        <div><dt>Low</dt><dd>{money(marketQuote.quote.low)}</dd></div>
                        <div><dt>Previous close</dt><dd>{money(marketQuote.quote.close)}</dd></div>
                        <div><dt>Volume</dt><dd>{marketQuote.quote.volume.toLocaleString("en-IN")}</dd></div>
                      </dl>
                      <p className={styles.workbenchBoundary}>{marketWorkbench.chartBoundary}</p>
                    </article>
                  </div>
                </section>
              ) : (
                <p className={styles.notice} role="alert">
                  The broker returned an instrument identity that NIVEDGE could not validate for workflow continuity.
                  Quote data is shown below, but chart and analysis handoffs stay disabled.
                </p>
              )}
              {instrumentMetadata ? (
                <section className={styles.contractSpec} id="zerodha-contract-specification" aria-labelledby="zerodha-contract-specification-title">
                  <header className={styles.contractSpecHead}>
                    <div>
                      <p className={styles.eyebrow}>Verified Kite instrument master</p>
                      <h3 id="zerodha-contract-specification-title">Contract specification</h3>
                      <p>
                        Exact metadata from Zerodha&apos;s daily instruments master for {instrumentMetadata.metadata.instrument}.
                        The real-time quote and live stream above remain separate market-data sources.
                      </p>
                    </div>
                    {contractHref ? <Link className={styles.rowInspect} href={contractHref}>Refresh specification</Link> : null}
                  </header>
                  <dl className={styles.contractFacts}>
                    <div><dt>Trading symbol</dt><dd>{instrumentMetadata.metadata.symbol}</dd><small>{instrumentMetadata.metadata.name ?? "No company/underlying label"}</small></div>
                    <div><dt>Exchange / segment</dt><dd>{instrumentMetadata.metadata.exchange}</dd><small>{instrumentMetadata.metadata.segment}</small></div>
                    <div><dt>Instrument type</dt><dd>{instrumentMetadata.metadata.instrumentType}</dd><small>Provider classification</small></div>
                    <div><dt>Expiry</dt><dd>{instrumentMetadata.metadata.expiry ?? "Not applicable"}</dd><small>Daily instrument master</small></div>
                    <div><dt>Strike</dt><dd>{instrumentMetadata.metadata.strike === null ? "Not applicable" : instrumentMetadata.metadata.strike.toLocaleString("en-IN")}</dd><small>Provider contract value</small></div>
                    <div><dt>Lot size</dt><dd>{instrumentMetadata.metadata.lotSize.toLocaleString("en-IN")}</dd><small>Units per provider lot</small></div>
                    <div><dt>Tick size</dt><dd>{instrumentMetadata.metadata.tickSize.toLocaleString("en-IN", { maximumFractionDigits: 8 })}</dd><small>Minimum quoted price increment</small></div>
                    <div><dt>Instrument token</dt><dd>{instrumentMetadata.metadata.instrumentToken.toLocaleString("en-IN")}</dd><small>Matched to the current quote snapshot</small></div>
                  </dl>
                  <p className={styles.contractProvenance}>
                    Retrieved {new Date(instrumentMetadata.retrievedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} ·
                    next provider-master refresh boundary {new Date(instrumentMetadata.refreshAfter).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} ·
                    {instrumentMetadata.masterCache === "edge-memory-hit" ? " reused bounded edge-memory master" : " fetched provider master"}.
                    This metadata is not margin, underlying notional, delta exposure, a fill, or permission to place an order.
                  </p>
                </section>
              ) : instrumentMetadataError ? (
                <p id="zerodha-contract-specification" role="alert" className={styles.notice}>{instrumentMetadataError}</p>
              ) : null}
              {derivativeContract && instrumentMetadata && marketQuote ? (
                <>
                  <BrokerDerivativePaperPlan
                    contract={derivativeContract}
                    metadataRetrievedAt={instrumentMetadata.retrievedAt}
                    referencePrice={marketQuote.quote.lastPrice}
                  />
                  <BrokerDerivativePaperMonitor
                    contract={derivativeContract}
                    initialQuote={{
                      instrument: marketQuote.quote.instrument,
                      instrumentToken: marketQuote.quote.instrumentToken,
                      lastPrice: marketQuote.quote.lastPrice,
                      observedAt: marketQuote.asOf
                    }}
                  />
                  <BrokerDerivativePaperPositionLifecycle
                    contract={derivativeContract}
                    initialQuote={{
                      instrument: marketQuote.quote.instrument,
                      instrumentToken: marketQuote.quote.instrumentToken,
                      lastPrice: marketQuote.quote.lastPrice,
                      observedAt: marketQuote.asOf
                    }}
                  />
                </>
              ) : null}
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
        <section className={styles.marketDepth} aria-labelledby="zerodha-option-chain-title">
          <div className={styles.portfolioHead}>
            <div>
              <p className={styles.eyebrow}>Connection-gated derivatives snapshot</p>
              <h2 id="zerodha-option-chain-title">Zerodha index Option Chain</h2>
              <p>
                One on-demand, user-scoped Kite snapshot for the nearest 31 paired CE/PE strikes.
                It uses the current daily NFO instrument master plus full quotes and never polls or submits orders.
              </p>
            </div>
          </div>
          <form className={styles.quoteForm} method="get" action="/development/brokers">
            <input type="hidden" name="chain" value="1" />
            <label>
              Underlying
              <select name="underlying" defaultValue={requestedUnderlying}>
                <option value="NIFTY">NIFTY</option>
                <option value="BANKNIFTY">BANKNIFTY</option>
                <option value="FINNIFTY">FINNIFTY</option>
              </select>
            </label>
            <label>
              Expiry (optional)
              <input
                name="expiry"
                type="date"
                defaultValue={requestedExpiry}
                autoComplete="off"
              />
            </label>
            <button type="submit" disabled={!freshTotp || !readiness.runtimeReady}>Refresh Option Chain</button>
          </form>
          {!freshTotp ? (
            <Link className={styles.refresh} href="/development/security?reauth=broker">Refresh authenticator first</Link>
          ) : null}
          {optionChainError ? <p role="alert" className={styles.notice}>{optionChainError}</p> : null}
          {optionChain ? (
            <>
              <p className={styles.asOf}>
                {optionChain.chain.underlying} · expiry {optionChain.chain.expiry} · spot {money(optionChain.chain.underlyingPrice)} ·
                broker account {optionChain.account} · observed {new Date(optionChain.chain.observedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              </p>
              <dl className={styles.quoteFacts}>
                <div><dt>Selected strikes</dt><dd>{optionChain.selection.strikeCount}</dd></div>
                <div><dt>Coverage</dt><dd>Partial / bounded</dd></div>
                <div><dt>Master cache</dt><dd>{optionChain.instrumentMasterCache === "edge-memory-hit" ? "Daily cache" : "Provider fetch"}</dd></div>
                <div><dt>Order mode</dt><dd>Disabled</dd></div>
              </dl>
              <div className={styles.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>Call OI</th><th>Call bid</th><th>Call LTP</th><th>Call ask</th>
                      <th>Strike</th>
                      <th>Put bid</th><th>Put LTP</th><th>Put ask</th><th>Put OI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {optionChain.chain.strikes.map(row => (
                      <tr key={row.strike}>
                        <td>{row.call.openInterest?.toLocaleString("en-IN") ?? "—"}</td>
                        <td>{quoteMoney(row.call.bid)}</td>
                        <td>{quoteMoney(row.call.ltp)}</td>
                        <td>{quoteMoney(row.call.ask)}</td>
                        <td><strong>{row.strike.toLocaleString("en-IN")}</strong></td>
                        <td>{quoteMoney(row.put.bid)}</td>
                        <td>{quoteMoney(row.put.ltp)}</td>
                        <td>{quoteMoney(row.put.ask)}</td>
                        <td>{row.put.openInterest?.toLocaleString("en-IN") ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={styles.boundary}>
                This is a bounded user-scoped broker snapshot, not a platform-wide licensed feed and not a complete-chain claim.
                NIVEDGE does not calculate PCR or Max Pain from this partial window. Kite full quotes do not provide IV or Greeks here,
                so those fields remain unavailable instead of being estimated. Live order submission remains disabled.
              </p>
            </>
          ) : (
            <p className={styles.empty}>Choose an underlying to request one authenticated snapshot. No background Option Chain polling is enabled.</p>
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
              {portfolioIntelligence ? (
                <section className={styles.intelligence} aria-labelledby="portfolio-intelligence-title">
                  <header className={styles.intelligenceHead}>
                    <div>
                      <p className={styles.eyebrow}>Derived from this read-only sync</p>
                      <h3 id="portfolio-intelligence-title">Portfolio intelligence</h3>
                    </div>
                    <span>Session response only · no portfolio persistence</span>
                  </header>
                  <dl className={styles.intelligenceFacts}>
                    <div>
                      <dt>Holdings market value</dt>
                      <dd>{money(portfolioIntelligence.holdingsMarketValue)}</dd>
                      <small>Cost value {money(portfolioIntelligence.holdingsCostValue)}</small>
                    </div>
                    <div>
                      <dt>Total broker P&amp;L</dt>
                      <dd>{money(portfolioIntelligence.totalPnl)}</dd>
                      <small>Holdings {money(portfolioIntelligence.holdingsPnl)} · positions {money(portfolioIntelligence.positionsPnl)}</small>
                    </div>
                    <div>
                      <dt>Gross displayed exposure</dt>
                      <dd>{money(portfolioIntelligence.grossDisplayedExposure)}</dd>
                      <small>Absolute price × quantity across returned rows</small>
                    </div>
                    <div>
                      <dt>Net displayed value</dt>
                      <dd>{money(portfolioIntelligence.netDisplayedExposure)}</dd>
                      <small>Signed price × quantity; shorts reduce the value</small>
                    </div>
                  </dl>
                  <div className={styles.intelligenceGrid}>
                    <article className={styles.exposureMix}>
                      <h4>Exposure by exchange</h4>
                      <p>Share of the gross displayed exposure in this broker response.</p>
                      {portfolioIntelligence.exchangeExposure.length ? (
                        <ul>
                          {portfolioIntelligence.exchangeExposure.map(row => (
                            <li key={row.exchange}>
                              <div><strong>{row.exchange}</strong><span>{row.sharePercentage.toLocaleString("en-IN", { maximumFractionDigits: 2 })}% · {money(row.displayedExposure)}</span></div>
                              <meter min={0} max={100} value={row.sharePercentage}>{row.sharePercentage}%</meter>
                            </li>
                          ))}
                        </ul>
                      ) : <p className={styles.emptyExposure}>No non-zero displayed exposure in the returned portfolio.</p>}
                    </article>
                    <article className={styles.exposureLeader}>
                      <div>
                        <p className={styles.eyebrow}>Largest displayed exposure</p>
                        {portfolioIntelligence.largestExposure ? (
                          <>
                            <strong className={styles.leaderSymbol}>{portfolioIntelligence.largestExposure.symbol}</strong>
                            <span>{portfolioIntelligence.largestExposure.exchange} · {portfolioIntelligence.largestExposure.product} · {portfolioIntelligence.largestExposure.source}</span>
                            <dl>
                              <div><dt>Displayed exposure</dt><dd>{money(portfolioIntelligence.largestExposure.displayedExposure)}</dd></div>
                              <div><dt>Portfolio share</dt><dd>{portfolioIntelligence.largestExposureSharePercentage.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%</dd></div>
                              <div><dt>Broker P&amp;L</dt><dd>{money(portfolioIntelligence.largestExposure.pnl)}</dd></div>
                            </dl>
                            {(() => {
                              const workflowInstrument = readBrokerWorkflowInstrument(
                                portfolioIntelligence.largestExposure.exchange + ":" + portfolioIntelligence.largestExposure.symbol
                              );
                              const quoteHref = brokerQuoteHref(
                                portfolioIntelligence.largestExposure.exchange,
                                portfolioIntelligence.largestExposure.symbol
                              );
                              return workflowInstrument ? (
                                <div className={styles.leaderActions}>
                                  {quoteHref ? <Link className={styles.inspectLink} href={quoteHref}>Quote, depth &amp; live</Link> : null}
                                  <Link className={styles.inspectLink} href={brokerWorkflowHref("/trader", workflowInstrument)}>Open chart</Link>
                                  <Link className={styles.inspectLink} href={brokerWorkflowHref("/research", workflowInstrument)}>Research</Link>
                                  <Link className={styles.inspectLink} href={brokerWorkflowHref("/trader", workflowInstrument, "#paper-trade")}>Paper plan</Link>
                                </div>
                              ) : null;
                            })()}
                          </>
                        ) : <p>No non-zero exposure returned.</p>}
                      </div>
                      <div className={styles.outcomeCounts} aria-label="Portfolio P and L row counts">
                        <span><strong>{portfolioIntelligence.winners}</strong> positive</span>
                        <span><strong>{portfolioIntelligence.losers}</strong> negative</span>
                        <span><strong>{portfolioIntelligence.flat}</strong> flat</span>
                      </div>
                    </article>
                  </div>
                  <p className={styles.intelligenceBoundary}>
                    Displayed exposure is a simple price × quantity view for orientation. It is not broker margin, futures contract notional,
                    option delta exposure, VaR or a recommendation. NIVEDGE does not use this summary to submit an order.
                  </p>
                </section>
              ) : null}
              <div className={styles.tables}>
                <div>
                  <h3>Holdings <span>{portfolio.holdings.length}</span></h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead><tr><th>Instrument</th><th>Qty</th><th>Avg</th><th>Last</th><th>P&amp;L</th><th>Inspect</th></tr></thead>
                      <tbody>
                        {portfolio.holdings.length ? portfolio.holdings.map(row => {
                          const inspectHref = brokerQuoteHref(row.exchange, row.symbol);
                          const contractSpecHref = brokerContractHref(row.exchange, row.symbol);
                          const workflowInstrument = readBrokerWorkflowInstrument(row.exchange + ":" + row.symbol);
                          return (
                            <tr key={row.exchange + ":" + row.symbol}>
                              <td><strong>{row.symbol}</strong><small>{row.exchange} · {row.product}</small></td>
                              <td>{row.quantity}</td><td>{money(row.averagePrice)}</td><td>{money(row.lastPrice)}</td><td>{money(row.pnl)}</td>
                              <td>
                                {workflowInstrument ? (
                                  <nav className={styles.rowWorkflows} aria-label={row.exchange + ":" + row.symbol + " workflow"}>
                                    {inspectHref ? <Link className={styles.rowInspect} href={inspectHref}>Quote</Link> : null}
                                    {contractSpecHref ? <Link className={styles.rowInspect} href={contractSpecHref}>Contract</Link> : null}
                                    <Link className={styles.rowInspect} href={brokerWorkflowHref("/trader", workflowInstrument)}>Chart</Link>
                                    <Link className={styles.rowInspect} href={brokerWorkflowHref("/research", workflowInstrument)}>Research</Link>
                                    <Link className={styles.rowInspect} href={brokerWorkflowHref("/trader", workflowInstrument, "#paper-trade")}>Paper plan</Link>
                                  </nav>
                                ) : <span className={styles.unavailable}>Unavailable</span>}
                              </td>
                            </tr>
                          );
                        }) : <tr><td colSpan={6}>No holdings returned by Zerodha.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <h3>Open/net positions <span>{portfolio.positions.length}</span></h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead><tr><th>Instrument</th><th>Qty</th><th>Avg</th><th>Last</th><th>P&amp;L</th><th>Inspect</th></tr></thead>
                      <tbody>
                        {portfolio.positions.length ? portfolio.positions.map(row => {
                          const inspectHref = brokerQuoteHref(row.exchange, row.symbol);
                          const contractSpecHref = brokerContractHref(row.exchange, row.symbol);
                          const workflowInstrument = readBrokerWorkflowInstrument(row.exchange + ":" + row.symbol);
                          return (
                            <tr key={row.exchange + ":" + row.symbol + ":" + row.product}>
                              <td><strong>{row.symbol}</strong><small>{row.exchange} · {row.product}</small></td>
                              <td>{row.quantity}</td><td>{money(row.averagePrice)}</td><td>{money(row.lastPrice)}</td><td>{money(row.pnl)}</td>
                              <td>
                                {workflowInstrument ? (
                                  <nav className={styles.rowWorkflows} aria-label={row.exchange + ":" + row.symbol + " workflow"}>
                                    {inspectHref ? <Link className={styles.rowInspect} href={inspectHref}>Quote</Link> : null}
                                    {contractSpecHref ? <Link className={styles.rowInspect} href={contractSpecHref}>Contract</Link> : null}
                                    <Link className={styles.rowInspect} href={brokerWorkflowHref("/trader", workflowInstrument)}>Chart</Link>
                                    <Link className={styles.rowInspect} href={brokerWorkflowHref("/research", workflowInstrument)}>Research</Link>
                                    <Link className={styles.rowInspect} href={brokerWorkflowHref("/trader", workflowInstrument, "#paper-trade")}>Paper plan</Link>
                                  </nav>
                                ) : <span className={styles.unavailable}>Unavailable</span>}
                              </td>
                            </tr>
                          );
                        }) : <tr><td colSpan={6}>No open/net positions returned by Zerodha.</td></tr>}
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
