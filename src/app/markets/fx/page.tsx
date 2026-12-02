import type { Metadata } from "next";
import Link from "next/link";
import { MarketModeNav } from "@/components/market/market-mode-nav";
import { fxCurrencies, readFxReferences } from "@/modules/market-data/fx-reference";
import {
  deriveFxPairReference,
  deriveInrPerCurrency,
  fxPairCatalog,
  fxPairDefinition,
  readFxPairCode
} from "@/modules/market-data/fx-pair-reference";
import { FxRiskPlanner } from "./fx-risk-planner";
import styles from "./fx.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forex Pair Workspace",
  description:
    "Pair-centric ECB daily FX reference analysis with cross-rate, pip convention and paper risk planning. No executable quote or broker order."
};

const names = {
  INR: "Indian rupee",
  USD: "US dollar",
  GBP: "British pound",
  JPY: "Japanese yen",
  CHF: "Swiss franc",
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  SGD: "Singapore dollar"
} as const;

const referenceNumber = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 6
});

function pairRate(value: number | null, decimals: number): string {
  return value === null || !Number.isFinite(value)
    ? "Unavailable"
    : new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: Math.min(decimals, 2),
        maximumFractionDigits: decimals
      }).format(value);
}

export default async function FxMarketsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const pairCode = readFxPairCode(params.pair) ?? "USDINR";
  const pair = fxPairDefinition(pairCode);
  const snapshot = await readFxReferences();
  const reference = deriveFxPairReference(snapshot, pairCode);
  const inr = snapshot.rows.find((row) => row.currency === "INR");
  const inrPerQuote =
    pair.quote === "INR"
      ? 1
      : reference
        ? deriveInrPerCurrency(snapshot, pair.quote, reference.date)
        : null;

  const statusText =
    snapshot.status === "disabled"
      ? "External reference data is disabled in the isolated rehearsal."
      : snapshot.status === "unavailable"
        ? "Reference rates are unavailable. No substitute price has been generated."
        : snapshot.status === "partial"
          ? "Partial coverage: incomplete or mismatched-date pairs stay unavailable."
          : "ECB reference observations are available; publication dates remain visible.";

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.kicker}>Global markets · Forex research</p>
          <h1>Forex pair workspace</h1>
          <p>
            Inspect same-date ECB cross rates, understand the pair&apos;s pip
            convention, and plan paper risk without turning a daily reference
            observation into a fake live bid, ask, spread, or fill.
          </p>
        </div>
        <MarketModeNav current="fx" className={styles.nav} />
      </header>

      <nav className={styles.pairStrip} aria-label="Forex pair">
        {fxPairCatalog.map((item) => (
          <Link
            key={item.code}
            href={"/markets/fx?pair=" + item.code}
            aria-current={item.code === pairCode ? "page" : undefined}
          >
            <strong>{item.base}/{item.quote}</strong>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <section className={styles.pairPanel} aria-labelledby="fx-pair-title">
        <div className={styles.pairIdentity}>
          <div>
            <p className={styles.kicker}>Selected pair · ECB reference</p>
            <h2 id="fx-pair-title">{pair.base}/{pair.quote}</h2>
            <p>{pair.label}</p>
          </div>
          <div className={styles.referencePrice}>
            <span>Daily reference cross</span>
            <strong>{pairRate(reference?.rate ?? null, pair.priceDecimals)}</strong>
            <small>{reference?.date ?? "No reference date"}</small>
          </div>
        </div>

        <dl className={styles.pairFacts}>
          <div>
            <dt>Base currency</dt>
            <dd>{pair.base}</dd>
          </div>
          <div>
            <dt>Quote currency</dt>
            <dd>{pair.quote}</dd>
          </div>
          <div>
            <dt>Reference pip</dt>
            <dd>{pair.pipSize}</dd>
          </div>
          <div>
            <dt>Executable spread</dt>
            <dd>Unavailable</dd>
          </div>
          <div>
            <dt>Exchange / broker tick</dt>
            <dd>Not activated</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>ECB via Frankfurter</dd>
          </div>
        </dl>

        <p className={styles.status} role="status">{statusText}</p>
      </section>

      <section className={styles.sessionPanel} aria-labelledby="fx-session-title">
        <div>
          <p className={styles.kicker}>Session context</p>
          <h2 id="fx-session-title">Reference timing is not a trading-session clock.</h2>
          <p>
            The ECB reference methodology reflects a daily market observation and
            normally publishes around 16:00 CET on working days. NIVEDGE does not
            use that timestamp to claim your broker is open, that liquidity is
            available, or that a quoted spread can be executed.
          </p>
        </div>
        <dl>
          <div>
            <dt>Reference purpose</dt>
            <dd>Information / research</dd>
          </div>
          <div>
            <dt>Broker session</dt>
            <dd>Provider-specific · unavailable here</dd>
          </div>
          <div>
            <dt>Live bid / ask</dt>
            <dd>Not connected</dd>
          </div>
          <div>
            <dt>Economic events</dt>
            <dd>No reviewed calendar feed yet</dd>
          </div>
        </dl>
      </section>

      <FxRiskPlanner
        pair={pair}
        referenceRate={reference?.rate ?? null}
        inrPerQuote={inrPerQuote}
      />

      <section className={styles.panel} aria-labelledby="fx-snapshot-title">
        <p className={styles.kicker}>ECB via Frankfurter</p>
        <h2 id="fx-snapshot-title">EUR base · daily reference snapshot</h2>
        <p>
          This table remains the source view behind the pair cross. Crosses are
          derived only when the required ECB rows share the same publication date.
        </p>
        <div className={styles.tableWrap}>
          <table>
            <caption>Currency units per EUR and derived INR per currency unit</caption>
            <thead>
              <tr>
                <th scope="col">Currency</th>
                <th scope="col">Per EUR</th>
                <th scope="col">INR per unit</th>
                <th scope="col">Publication date (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {fxCurrencies.map((currency) => {
                const row = snapshot.rows.find((item) => item.currency === currency);
                const cross =
                  row && inr && row.date === inr.date
                    ? inr.rate / row.rate
                    : null;
                return (
                  <tr key={currency}>
                    <th scope="row">
                      {currency}
                      <small>{names[currency]}</small>
                    </th>
                    <td>{row ? referenceNumber.format(row.rate) : "Unavailable"}</td>
                    <td>
                      {cross !== null && Number.isFinite(cross)
                        ? referenceNumber.format(cross)
                        : "Unavailable"}
                    </td>
                    <td>{row?.date ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={styles.note}>
          Derived INR rates use only same-date EUR references. Weekends and
          holidays may carry the previous publication date. Observations older
          than seven days are excluded by the provider adapter.
        </p>
        <div className={styles.sourceLinks}>
          <a
            href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            ECB reference-rate source
          </a>
          <a
            href="https://frankfurter.dev/providers/ecb/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Frankfurter · ECB provider
          </a>
        </div>
      </section>

      <section className={styles.panel}>
        <p className={styles.kicker}>Execution boundary</p>
        <h2>Reference analysis is not an FX order ticket.</h2>
        <p>
          The selected cross is not a tradable quote, the spread planner uses
          your own assumption, and no position, margin, leverage, fill, or broker
          order is created. Contract-specific tick sizes and broker sessions
          remain unavailable until a reviewed provider supplies them.
        </p>
        <Link href="/research">Open Research</Link>
      </section>
    </main>
  );
}
