import Link from "next/link";
import { notFound } from "next/navigation";

import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { StressScenarioTable } from "@/components/trust";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import { instrumentHref, readInstrumentContext, readUnderlying } from "@/modules/options/instrument-context";
import styles from "../opportunity-detail.module.css";

const readModel = createPublicMarketplaceReadModel();
type Props = {
  params: Promise<{ versionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function StressLabPage({ params, searchParams }: Props) {
  const [{ versionId }, query] = await Promise.all([params, searchParams]);
  const record = await readModel.findOpportunityVersion(versionId);
  if (!record) notFound();

  const requested = readInstrumentContext(query);
  const symbol = readUnderlying(record.opportunity.instrument.symbol);
  const keepContract = Boolean(symbol && requested.symbol === symbol);
  const expiry = keepContract ? requested.expiry : undefined;
  const strike = keepContract ? requested.strike : undefined;
  const optionSide = keepContract ? requested.optionSide : undefined;
  const contextHref = (path: string) => symbol
    ? instrumentHref(path, symbol, expiry, "", strike, optionSide)
    : path;

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">What-if Test · Paper only</p>
        <h1>{record.opportunity.instrument.symbol}</h1>
        <p>Try different conditions around this trade idea. These results are tests, not predictions, broker trades or live P&amp;L.</p>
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

      <div className={styles.stack}>
        <StressScenarioTable rows={[]} methodologyVersion={record.evidence?.methodologyVersion} />
        <section className={styles.executionBoundary} aria-label="What-if test status">
          <p className="mini-label">Current status</p>
          <p>
            No approved test inputs are available yet, so this page stays empty instead of showing made-up results.
            Calculations will be added only when the inputs and rules are clear.
          </p>
        </section>
      </div>

      <nav className={styles.footerLinks} aria-label="What-if test links">
        <Link href={contextHref(`/opportunities/${encodeURIComponent(record.opportunity.versionId)}`)}>← Trade Idea</Link>
        <Link href={contextHref("/methodology")}>How It Works</Link>
      </nav>
    </main>
  );
}
