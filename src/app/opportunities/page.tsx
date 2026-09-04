import type { Metadata } from "next";
import Link from "next/link";

import { InMemoryPublishedOpportunityRepository } from "@/modules/opportunities/in-memory-repository";
import styles from "./opportunities-page.module.css";

export const metadata: Metadata = {
  title: "Opportunities",
  description: "Controlled Nivedge opportunity directory built around immutable versions, evidence context, risk and explicit execution boundaries."
};

const repository = new InMemoryPublishedOpportunityRepository();

const opportunityContract = [
  {
    index: "01",
    title: "Immutable version",
    detail: "Every published opportunity is tied to one exact version, publication time and validity state so later edits cannot silently rewrite what a trader saw."
  },
  {
    index: "02",
    title: "Evidence context",
    detail: "Source provenance, coverage and verification layer must remain distinguishable from simulation, paper activity and regulatory performance verification."
  },
  {
    index: "03",
    title: "Risk before action",
    detail: "Instrument mapping, thesis context, invalidation or risk logic, freshness and material limitations must appear before any live-order review surface."
  },
  {
    index: "04",
    title: "User-directed execution",
    detail: "MVP live execution remains a separate review-and-confirm flow. Publishing an opportunity does not create, queue or submit a broker order."
  }
] as const;

export default async function OpportunitiesPage() {
  const published = await repository.listPublished();

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Opportunity marketplace</p>
        <h1>Research should arrive with context, not urgency.</h1>
        <p>
          Nivedge treats every opportunity as a versioned research object with evidence, timing and risk boundaries.
          A published idea and a broker order are deliberately different things.
        </p>
      </header>

      <section className={styles.contractSection} aria-labelledby="contract-title">
        <div className={styles.sectionIntro}>
          <p className="mini-label">Opportunity contract</p>
          <h2 id="contract-title">What a published opportunity must preserve.</h2>
          <p>These controls define publication integrity. They are not a promise of outcome and they do not make an opportunity suitable for any particular trader.</p>
        </div>
        <ol className={styles.contractList}>
          {opportunityContract.map((item) => (
            <li key={item.index}>
              <span className={styles.index}>{item.index}</span>
              <div><h3>{item.title}</h3><p>{item.detail}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.feedSection} aria-labelledby="feed-title">
        <div className={styles.feedHead}>
          <div>
            <p className="mini-label">Published feed</p>
            <h2 id="feed-title">Eligible opportunity records</h2>
          </div>
          <div className={styles.feedState} aria-label={`${published.length} published opportunity records`}>
            <strong>{published.length}</strong>
            <span>published</span>
          </div>
        </div>

        {published.length ? (
          <ol className={styles.opportunityList}>
            {published.map((opportunity) => (
              <li key={opportunity.versionId}>
                <div className={styles.opportunityTopline}>
                  <span>{opportunity.instrument.market}</span>
                  <span>Version {opportunity.versionNumber}</span>
                </div>
                <div className={styles.opportunityBody}>
                  <h3>{opportunity.instrument.symbol}</h3>
                  <dl>
                    <div><dt>Direction</dt><dd>{opportunity.direction}</dd></div>
                    <div><dt>Evidence mode</dt><dd>{opportunity.executionMode}</dd></div>
                    <div><dt>Published</dt><dd>{opportunity.publishedAt ?? "Timestamp unavailable"}</dd></div>
                    <div><dt>Valid until</dt><dd>{opportunity.validUntil ?? "No validity timestamp supplied"}</dd></div>
                  </dl>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <section className="empty-ledger" aria-labelledby="empty-opportunity-title">
            <div className="empty-ledger-head"><span>Feed state</span><span>Controlled empty state</span></div>
            <div className="empty-ledger-body">
              <span className="empty-index">00</span>
              <div>
                <h2 id="empty-opportunity-title">No published opportunities are available in the controlled read model.</h2>
                <p>
                  The feed will not be padded with sample calls, synthetic returns or pretend execution states. Records appear only after the publication, evidence and compliance pipeline can produce eligible versions.
                </p>
              </div>
            </div>
            <div className={styles.emptyFooter}>
              <Link href="/experts">Expert directory →</Link>
              <Link href="/verification">Verification architecture →</Link>
              <Link href="/methodology">Methodology →</Link>
            </div>
          </section>
        )}
      </section>

      <aside className={styles.executionBoundary} aria-label="Execution boundary">
        <p className="mini-label">Execution boundary</p>
        <p>
          Viewing or opening an opportunity never submits an order. Live execution remains a separate authenticated flow with capability authorization,
          exact-version validation, step-up authentication and explicit user confirmation before any broker submission.
        </p>
      </aside>
    </main>
  );
}
