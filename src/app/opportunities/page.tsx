import type { Metadata } from "next";
import Link from "next/link";

import { EvidenceTag } from "@/components/evidence";
import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { evidenceTagKindFor } from "@/modules/marketplace/evidence-presentation";
import { instrumentHref, readInstrumentContext } from "@/modules/options/instrument-context";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import styles from "./opportunities-page.module.css";

export const metadata: Metadata = {
  title: "Trade Ideas",
  description: "NIVEDGE trade ideas with clear source, risk and paper/live status."
};

const ideaRules = [
  { index: "01", title: "Saved version", detail: "Every published trade idea keeps the exact version and time it was shown so later edits do not silently change the original idea." },
  { index: "02", title: "Source details", detail: "The source, available records and basic checks stay attached to the idea." },
  { index: "03", title: "Risk first", detail: "Stop or exit condition, timing and important limits should be visible before any live-order screen." },
  { index: "04", title: "You confirm orders", detail: "Opening a trade idea never sends an order. Live trading stays in a separate review-and-confirm flow." }
] as const;

export default async function OpportunitiesPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const readModel = createPublicMarketplaceReadModel();
  const [params, published] = await Promise.all([searchParams, readModel.listOpportunities()]);
  const { symbol, expiry, strike, optionSide } = readInstrumentContext(params);
  const ideas = symbol
    ? published.filter(({ opportunity }) => opportunity.instrument.symbol.toUpperCase() === symbol)
    : published;
  const contextHref = (path: string) => symbol
    ? instrumentHref(path, symbol, expiry, "", strike, optionSide)
    : path;

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Trade Ideas</p>
        <h1>Check the trade. Check the risk. Then decide for yourself.</h1>
        <p>
          Each idea shows the market, direction, source, timing and available records.
          A trade idea is not the same as a broker order.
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

      <section className={styles.contractSection} aria-labelledby="contract-title">
        <div className={styles.sectionIntro}>
          <p className="mini-label">Before an idea is shown</p>
          <h2 id="contract-title">Four simple rules.</h2>
          <p>These checks help keep trade ideas clear. They do not promise profit.</p>
        </div>
        <ol className={styles.contractList}>
          {ideaRules.map((item) => (
            <li key={item.index}>
              <span className={styles.index}>{item.index}</span>
              <div><h3>{item.title}</h3><p>{item.detail}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.feedSection} aria-labelledby="feed-title">
        <div className={styles.feedHead}>
          <div><p className="mini-label">Trade Ideas</p><h2 id="feed-title">Available ideas</h2></div>
          <div className={styles.feedState} aria-label={`${ideas.length} published trade ideas`}>
            <strong>{ideas.length}</strong><span>available</span>
          </div>
        </div>

        {ideas.length ? (
          <ol className={styles.opportunityList}>
            {ideas.map(({ opportunity, evidence }) => (
              <li key={opportunity.versionId}>
                <div className={styles.opportunityTopline}>
                  <span>{opportunity.instrument.market}</span>
                  <span>Version {opportunity.versionNumber}</span>
                </div>
                <div className={styles.opportunityBody}>
                  <h3><Link href={contextHref(`/opportunities/${encodeURIComponent(opportunity.versionId)}`)}>{opportunity.instrument.symbol}</Link></h3>
                  <p><EvidenceTag kind={evidenceTagKindFor(evidence, opportunity.executionMode)} freshness={evidence?.calculatedAt} /></p>
                  <dl>
                    <div><dt>Direction</dt><dd>{opportunity.direction}</dd></div>
                    <div><dt>Mode</dt><dd>{opportunity.executionMode}</dd></div>
                    <div><dt>Published</dt><dd>{opportunity.publishedAt ?? "Time unavailable"}</dd></div>
                    <div><dt>Valid until</dt><dd>{opportunity.validUntil ?? "No end time supplied"}</dd></div>
                  </dl>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <section className="empty-ledger" aria-labelledby="empty-opportunity-title">
            <div className="empty-ledger-head"><span>Trade Ideas</span><span>Nothing available now</span></div>
            <div className="empty-ledger-body">
              <span className="empty-index">00</span>
              <div>
                <h2 id="empty-opportunity-title">{symbol ? `No eligible trade ideas currently match ${symbol}.` : "No trade ideas are available right now."}</h2>
                <p>{symbol ? `The selected instrument context is still active for ${symbol}. ` : ""}NIVEDGE will not fill this page with fake calls, sample returns or made-up trades just to make the feed look busy.</p>
              </div>
            </div>
            <div className={styles.emptyFooter}>
              <Link href={contextHref("/experts")}>Experts →</Link>
              <Link href={contextHref("/verification")}>How We Check →</Link>
              <Link href={contextHref("/methodology")}>How It Works →</Link>
            </div>
          </section>
        )}
      </section>

      <aside className={styles.executionBoundary} aria-label="Order safety">
        <p className="mini-label">Order safety</p>
        <p>
          Opening a trade idea never places an order. Live trading will require a supported broker,
          a fresh review and your confirmation before anything is sent.
        </p>
      </aside>
    </main>
  );
}
