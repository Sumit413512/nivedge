import type { Metadata } from "next";
import Link from "next/link";
import { fxCurrencies, readFxReferences } from "@/modules/market-data/fx-reference";
import styles from "./fx.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "FX Reference Rates",
  description: "Official-source daily currency reference rates for research, not execution."
};

const names = { INR: "Indian rupee", USD: "US dollar", GBP: "British pound", JPY: "Japanese yen", CHF: "Swiss franc", AUD: "Australian dollar", CAD: "Canadian dollar", SGD: "Singapore dollar" };
const format = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 });

export default async function FxMarketsPage() {
  const snapshot = await readFxReferences();
  const inr = snapshot.rows.find(row => row.currency === "INR");
  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div><p className={styles.kicker}>Global markets · Macro research</p><h1>Currency reference desk</h1>
          <p>Compare daily European Central Bank reference rates, including the Indian rupee. These are published reference observations, not live bid or ask prices.</p></div>
        <nav aria-label="Market type" className={styles.nav}><Link href="/markets">Indian markets</Link><Link href="/markets/crypto">Crypto</Link><Link href="/markets/fx" aria-current="page">FX reference</Link><Link href="/brokers">Broker connections</Link></nav>
      </header>
      <section className={styles.panel} aria-labelledby="fx-snapshot-title">
        <p className={styles.kicker}>ECB via Frankfurter</p>
        <h2 id="fx-snapshot-title">EUR base · daily reference snapshot</h2>
        <p role="status">{snapshot.status === "disabled" ? "External data is disabled in the isolated rehearsal." : snapshot.status === "unavailable" ? "Reference rates are unavailable. No substitute price has been generated." : snapshot.status === "partial" ? "Partial coverage: missing or stale rates are not displayed." : "Reference rates received; publication dates are shown individually."}</p>
        <div className={styles.tableWrap}>
          <table><caption>Currency units per EUR and derived INR per currency unit</caption>
            <thead><tr><th scope="col">Currency</th><th scope="col">Per EUR</th><th scope="col">INR per unit</th><th scope="col">Publication date (UTC)</th></tr></thead>
            <tbody>{fxCurrencies.map(currency => {
              const row = snapshot.rows.find(item => item.currency === currency);
              const cross = row && inr && row.date === inr.date ? inr.rate / row.rate : null;
              return <tr key={currency}><th scope="row">{currency}<small>{names[currency]}</small></th><td>{row ? format.format(row.rate) : "Unavailable"}</td><td>{cross !== null && Number.isFinite(cross) ? format.format(cross) : "Unavailable"}</td><td>{row?.date ?? "—"}</td></tr>;
            })}</tbody>
          </table>
        </div>
        <p className={styles.note}>Derived INR rates use only same-date EUR references. Weekends and holidays may carry the previous publication date. Observations older than seven days are excluded.</p>
        <a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Exchange rates: Frankfurter · provider ECB</a>
      </section>
      <section className={styles.panel}><h2>Research boundary</h2><p>Reference data is not a tradable quote, a live stream, a broker feed, or a paper-fill input. No account credentials are required, and live order submission remains disabled.</p><Link href="/research">Open Research</Link></section>
    </main>
  );
}
