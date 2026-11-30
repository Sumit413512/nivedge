import type { Metadata } from "next";

import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { readInstrumentContext } from "@/modules/options/instrument-context";

export const metadata: Metadata = { title: "How We Check" };

const layers = [
  ["01", "Where the data came from", "We show the source and the time period covered.", "This may be broker data, market data, research data or another named source."],
  ["02", "Broker trade", "When broker orders or fills are available, we match them to the broker data.", "A broker trade shows what was executed. It does not promise future profit."],
  ["03", "Numbers calculated by NIVEDGE", "When NIVEDGE calculates a number, we keep the rules and time period with it.", "This helps you understand how the number was worked out."],
  ["04", "Independent check", "If an outside or regulatory check applies, we show it separately.", "An independent check is not mixed with broker trades or NIVEDGE calculations."]
] as const;

export default async function VerificationPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { symbol, expiry, strike, optionSide } = readInstrumentContext(await searchParams);

  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">How We Check</p>
        <h1>Know where every important number comes from.</h1>
        <p>
          NIVEDGE keeps the data source, broker trades, calculated numbers and
          independent checks clear so you can understand what you are looking at.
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

      <section className="definition-callout" aria-label="Checking rule">
        <span>Simple rule</span>
        <p>We show a stronger status only when the required records are actually available.</p>
      </section>

      <div className="detail-list">
        {layers.map(([number, title, description, boundary]) => (
          <article key={number}>
            <span className="detail-number">{number}</span>
            <div><h2>{title}</h2><p>{description}</p></div>
            <div className="boundary-note"><span>Important</span><p>{boundary}</p></div>
          </article>
        ))}
      </div>

      <section className="content-section">
        <p className="kicker">Missing data stays missing</p>
        <h2>A small sample is not shown as a full track record.</h2>
        <p className="body-copy">
          NIVEDGE shows how many records are available and which time period they cover.
          If history starts late or has gaps, those gaps stay visible instead of being hidden.
        </p>
      </section>
    </main>
  );
}
