import type { Metadata } from "next";

import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { readInstrumentContext } from "@/modules/options/instrument-context";

export const metadata: Metadata = { title: "How It Works" };

const stressors = [
  ["Late entry", "See how the trade changes if entry happens later than planned."],
  ["Slippage", "Check what happens if the actual price is worse than the planned price."],
  ["Charges", "Include brokerage and other trading costs instead of assuming zero cost."],
  ["Position size", "Change quantity to understand how much money is at risk."],
  ["Worse exit", "Test what happens if the stop is crossed and the exit happens at a worse price."],
  ["Losing streak", "See how repeated losing trades can affect capital."]
] as const;

export default async function MethodologyPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { symbol, expiry, strike, optionSide } = readInstrumentContext(await searchParams);

  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">How It Works</p>
        <h1>Simple calculations. Clear inputs. Clear limits.</h1>
        <p>
          When NIVEDGE shows a calculated number, the data used and the calculation
          rules should be clear. Paper and what-if results are always labelled separately.
        </p>
      </header>

      {symbol ? (
        <InstrumentContextBar
          symbol={symbol}
          expiry={expiry}
          strike={strike}
          optionSide={optionSide}
          current="research"
        />
      ) : null}

      <section className="method-grid" aria-label="How calculations work">
        <article><span className="mini-label">Data</span><h2>What was used</h2><p>Which broker records, trade ideas and market inputs were included, and what was missing.</p></article>
        <article><span className="mini-label">Rules</span><h2>How it was calculated</h2><p>The calculation rules are saved so the same result can be checked again later.</p></article>
        <article><span className="mini-label">Display</span><h2>What can be shown</h2><p>Not every calculated number is suitable for a public performance claim.</p></article>
      </section>

      <section className="content-section">
        <p className="kicker">What-if Test</p>
        <h2>Check what can go wrong before using real money.</h2>
        <div className="stressor-grid">
          {stressors.map(([title, description]) => <article key={title}><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>

      <section className="definition-callout">
        <span>Before we show results</span>
        <p>Returns, drawdown, win rate or probability are shown publicly only when the required records and checks are available.</p>
      </section>
    </main>
  );
}
