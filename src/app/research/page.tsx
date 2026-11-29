import type { Metadata } from "next";
import Link from "next/link";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import { researchPaperPlanHref } from "@/modules/marketplace/research-navigation";
import styles from "./research-page.module.css";

export const metadata: Metadata = {
  title: "Research",
  description: "Inspect published trade ideas, eligible experts, evidence coverage, methodology and limitations before building a Nivedge paper plan."
};

const formatTime = (value?: string) => value
  ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value))
  : "Unavailable";

export default async function ResearchPage({ searchParams }: {
  searchParams: Promise<{ left?: string | string[]; right?: string | string[] }>;
}) {
  const readModel = createPublicMarketplaceReadModel();
  const [params, published, approvedExperts] = await Promise.all([
    searchParams,
    readModel.listOpportunities(),
    readModel.listExperts()
  ]);
  const ideas = published.slice(0, 8);
  const leftId = typeof params.left === "string" ? params.left : undefined;
  const rightId = typeof params.right === "string" ? params.right : undefined;
  const left = ideas.find(item => item.opportunity.versionId === leftId);
  const right = ideas.find(item => item.opportunity.versionId === rightId);
  const compare = left && right && left !== right ? [left, right] : [];
  const rows = [
    ["Market", (item: typeof ideas[number]) => item.opportunity.instrument.market],
    ["Direction", (item: typeof ideas[number]) => item.opportunity.direction],
    ["Published", (item: typeof ideas[number]) => formatTime(item.opportunity.publishedAt)],
    ["Evidence as of", (item: typeof ideas[number]) => formatTime(item.evidence?.calculatedAt)],
    ["Method version", (item: typeof ideas[number]) => item.evidence?.methodologyVersion ?? "Unavailable"],
    ["Evidence coverage", (item: typeof ideas[number]) => item.evidence ? `${item.evidence.coverage.evidencedRecords} of ${item.evidence.coverage.eligibleRecords} eligible records` : "Unavailable"],
    ["Source reference", (item: typeof ideas[number]) => item.evidence?.externalVerificationReference ?? "Unavailable"],
    ["Known limitation", (item: typeof ideas[number]) => item.evidence ? "Evidence coverage does not establish future returns." : "No eligible supporting record is available."]
  ] as const;

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Nivedge Research</p>
          <h1>Evidence before conviction.</h1>
          <p>Inspect the saved idea, who published it, what records support it, and what is still missing before you build a paper plan.</p>
        </div>
        <div className={styles.heroStatus} aria-label="Research publication status">
          <span>Published ideas<strong>{ideas.length}</strong></span>
          <span>Eligible experts<strong>{approvedExperts.length}</strong></span>
          <span>Execution boundary<strong>Paper first</strong></span>
        </div>
      </header>

      <nav className={styles.toolRail} aria-label="Research tools">
        <Link href="/opportunities"><strong>Trade Ideas</strong><span>Saved, published versions</span></Link>
        <Link href="/experts"><strong>Experts</strong><span>Identity and eligibility</span></Link>
        <Link href="/verification"><strong>Evidence</strong><span>Coverage and checking limits</span></Link>
        <Link href="/methodology"><strong>Methodology</strong><span>Inputs and assumptions</span></Link>
      </nav>

      <section className={styles.ledger} aria-labelledby="published-ideas">
        <div className={styles.sectionHead}>
          <div><p className={styles.eyebrow}>Published ledger</p><h2 id="published-ideas">Published trade ideas</h2></div>
          <p>Only records returned by the eligible public read model appear here. Missing evidence stays missing.</p>
        </div>

        {ideas.length ? (
          <ol className={styles.ideaGrid}>
            {ideas.map(({ opportunity, evidence }) => {
              const paperHref = researchPaperPlanHref(opportunity);
              return (
                <li key={opportunity.versionId}>
                  <div className={styles.ideaTopline}><span>{opportunity.instrument.market}</span><span>Version {opportunity.versionNumber}</span></div>
                  <div className={styles.ideaTitle}><h3><Link href={`/opportunities/${encodeURIComponent(opportunity.versionId)}`}>{opportunity.instrument.symbol}</Link></h3><span className={styles.direction}>{opportunity.direction}</span></div>
                  <dl className={styles.evidenceFacts}>
                    <div><dt>Evidence as of</dt><dd>{formatTime(evidence?.calculatedAt)}</dd></div>
                    <div><dt>Method</dt><dd>{evidence?.methodologyVersion ?? "Unavailable"}</dd></div>
                    <div><dt>Coverage</dt><dd>{evidence ? `${evidence.coverage.evidencedRecords} / ${evidence.coverage.eligibleRecords}` : "Unavailable"}</dd></div>
                    <div><dt>Source reference</dt><dd>{evidence?.externalVerificationReference ?? "Unavailable"}</dd></div>
                  </dl>
                  <p className={styles.limitation}>{evidence ? "Limitation: evidence coverage does not establish future returns." : "Limitation: no eligible supporting record is available for this version."}</p>
                  <div className={styles.ideaActions}>
                    <Link href={`/opportunities/${encodeURIComponent(opportunity.versionId)}`}>Inspect evidence</Link>
                    {paperHref && <Link className={styles.primaryAction} href={paperHref}>Build paper plan</Link>}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className={styles.emptyState} role="status">
            <span>NO ELIGIBLE RECORDS</span>
            <div>
              <h3>No published trade ideas are available right now.</h3>
              <p>Nivedge will not insert sample calls, invented performance, or synthetic expert records to make this workspace look active.</p>
            </div>
            <Link href="/verification">Review the evidence standard</Link>
          </div>
        )}
      </section>

      <section className={styles.trustGrid} aria-label="Research trust details">
        <article>
          <p className={styles.eyebrow}>Evidence standard</p>
          <h2>One place for the questions that matter.</h2>
          <dl className={styles.standardList}>
            <div><dt>Source</dt><dd>Where the supporting record came from, when the approved projection provides it.</dd></div>
            <div><dt>As-of time</dt><dd>The recorded calculation time, shown next to the evidence rather than hidden in a footer.</dd></div>
            <div><dt>Method</dt><dd>The versioned methodology used for the eligible record set.</dd></div>
            <div><dt>Limitations</dt><dd>Missing fields and coverage gaps remain explicit and never become implied proof.</dd></div>
          </dl>
        </article>
        <aside>
          <p className={styles.eyebrow}>Boundary</p>
          <h2>Research is not execution.</h2>
          <p>Opening a record or building a plan does not place a broker order. Paper drafts, simulated fills, and live execution remain separate states.</p>
          <Link href="/methodology">Read the methodology</Link>
        </aside>
      </section>

      <section className={styles.comparePanel} aria-labelledby="compare-title">
        <div className={styles.sectionHead}>
          <div><p className={styles.eyebrow}>Side-by-side review</p><h2 id="compare-title">Compare two saved versions</h2></div>
          <p>Fields stay aligned so an unavailable source or method cannot disappear inside a narrative.</p>
        </div>
        {ideas.length >= 2 ? (
          <>
            <form action="/research" className={styles.compareForm}>
              <label>First idea<select name="left" defaultValue={left?.opportunity.versionId ?? ""} required><option value="">Choose an idea</option>{ideas.map(({ opportunity }) => <option key={opportunity.versionId} value={opportunity.versionId}>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</option>)}</select></label>
              <label>Second idea<select name="right" defaultValue={right?.opportunity.versionId ?? ""} required><option value="">Choose an idea</option>{ideas.map(({ opportunity }) => <option key={opportunity.versionId} value={opportunity.versionId}>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</option>)}</select></label>
              <button type="submit">Compare ideas</button>
            </form>
            {compare.length === 2 ? (
              <div className={styles.tableViewport} tabIndex={0} role="region" aria-label="Trade idea comparison">
                <table><thead><tr><th scope="col">Field</th>{compare.map(({ opportunity }) => <th scope="col" key={opportunity.versionId}>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</th>)}</tr></thead>
                  <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{compare.map(item => <td key={item.opportunity.versionId}>{value(item)}</td>)}</tr>)}</tbody></table>
              </div>
            ) : (leftId || rightId) && <p className={styles.formStatus} role="status">Choose two different published ideas to compare.</p>}
          </>
        ) : <p className={styles.compareEmpty}>Comparison becomes available when at least two eligible published ideas exist.</p>}
      </section>

      <section className={styles.expertStrip} aria-labelledby="expert-title">
        <div><p className={styles.eyebrow}>Eligible directory</p><h2 id="expert-title">Experts behind published research</h2></div>
        {approvedExperts.length ? <ul>{approvedExperts.slice(0, 4).map(({ expert, evidence }) => <li key={expert.id}><Link href={`/experts/${expert.publicSlug}`}><strong>{expert.displayName}</strong><span>{expert.organizationName}</span><small>{expert.sourceLabel ?? "Source label unavailable"} · {evidence.length} eligible record set{evidence.length === 1 ? "" : "s"}</small></Link></li>)}</ul>
          : <p>No expert profiles meet the public eligibility boundary right now.</p>}
        <Link className={styles.directoryLink} href="/experts">Open expert directory</Link>
      </section>
    </main>
  );
}
