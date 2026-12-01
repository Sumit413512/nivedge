import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import {
  getZerodhaReadiness,
  invokeZerodhaEdge,
  verifiedDevelopmentAccessToken,
  type ZerodhaConnectionStatus,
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
  "verify-session": "Verify this browser with your authenticator before starting broker login.",
  unavailable: "The broker control plane is temporarily unavailable."
};

function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}

export default async function DevelopmentBrokersPage({
  searchParams
}: {
  searchParams: Promise<{ zerodha?: string; sync?: string }>;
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

  if (verified) {
    const statusResult = await invokeZerodhaEdge("status", verified.accessToken);
    const statusBody = statusResult.body as ZerodhaConnectionStatus | { error?: string } | null;
    if (statusResult.ok && statusBody && "connected" in statusBody) connection = statusBody;

    if (params.sync === "1" && connection?.connected) {
      const portfolioResult = await invokeZerodhaEdge("portfolio", verified.accessToken);
      if (portfolioResult.ok) {
        portfolio = portfolioResult.body as ZerodhaPortfolio;
      } else {
        const error = portfolioResult.body as { error?: string } | null;
        portfolioError = error?.error === "fresh_aal2_required"
          ? "Verify this browser with your authenticator before refreshing broker data."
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
          <strong>{aal2 ? "AAL2 verified" : "Step-up required"}</strong>
          <p>Broker connect and portfolio refresh require a recent authenticator verification.</p>
        </article>
        <article>
          <span>Zerodha account</span>
          <strong>{connection?.connected ? connection.account ?? "Connected" : "Not connected"}</strong>
          <p>{connection?.connected && connection.expiresAt ? "Session expires " + new Date(connection.expiresAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "No active read-only broker session."}</p>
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
          {!aal2 ? <Link className={styles.secondary} href="/development/security">Verify this session</Link> : null}
          <form method="post" action="/development/brokers/zerodha/connect">
            <button type="submit" disabled={!readiness.runtimeReady || !aal2}>Connect Zerodha</button>
          </form>
          {!readiness.runtimeReady ? (
            <p className={styles.missing}>
              Missing server configuration: {readiness.missingConfiguration.join(", ")}.
              Secret values must be added directly in Supabase project secrets, never pasted into NIVEDGE or chat.
            </p>
          ) : null}
        </div>
      </section>

      {connection?.connected ? (
        <section className={styles.portfolio} aria-labelledby="zerodha-portfolio">
          <div className={styles.portfolioHead}>
            <div>
              <p className={styles.eyebrow}>Read-only account sync</p>
              <h2 id="zerodha-portfolio">Holdings &amp; positions</h2>
              <p>Fetched on demand from Zerodha. This page does not persist the portfolio response.</p>
            </div>
            <Link className={styles.refresh} href="/development/brokers?sync=1">Refresh from Zerodha</Link>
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
