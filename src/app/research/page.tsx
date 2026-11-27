import type { Metadata } from "next";
import Link from "next/link";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";

export const metadata: Metadata = { title: "Research" };

export default async function ResearchPage({ searchParams }: { searchParams: Promise<{ left?: string | string[]; right?: string | string[] }> }) {
  const [params, published] = await Promise.all([searchParams, createPublicMarketplaceReadModel().listOpportunities()]);
  const ideas = published.slice(0, 8);
  const left = ideas.find(item => item.opportunity.versionId === params.left);
  const right = ideas.find(item => item.opportunity.versionId === params.right);
  const compare = left && right && left !== right ? [left, right] : [];
  const rows = [
    ["Market", (item: typeof ideas[number]) => item.opportunity.instrument.market],
    ["Direction", (item: typeof ideas[number]) => item.opportunity.direction],
    ["Published", (item: typeof ideas[number]) => item.opportunity.publishedAt ?? "Unavailable"],
    ["Evidence as of", (item: typeof ideas[number]) => item.evidence?.calculatedAt ?? "Unavailable"],
    ["Method version", (item: typeof ideas[number]) => item.evidence?.methodologyVersion ?? "Unavailable"]
  ] as const;
  return (
    <main id="main-content" className="page-frame terminal-page">
      <header className="terminal-heading">
        <p className="kicker">Research</p>
        <h1>Check the idea and its evidence</h1>
        <p>Review eligible trade ideas, the people behind them, and how their supporting records were assessed.</p>
      </header>
      <div className="terminal-grid">
        <section className="terminal-panel" aria-labelledby="research-tools">
          <h2 id="research-tools">Research tools</h2>
          <ul className="terminal-instruments">
            <li><Link href="/opportunities"><strong>Trade Ideas</strong><span>Published setups and their saved versions</span></Link></li>
            <li><Link href="/experts"><strong>Experts</strong><span>Expert profiles and registration details</span></Link></li>
            <li><Link href="/verification"><strong>How We Check</strong><span>Source coverage and verification limits</span></Link></li>
            <li><Link href="/methodology"><strong>Methods and what-if tests</strong><span>Calculation inputs and assumptions</span></Link></li>
          </ul>
        </section>
        <section className="terminal-panel terminal-instrument" aria-labelledby="published-ideas">
          <h2 id="published-ideas">Published trade ideas</h2>
          {ideas.length ? (
            <ul className="terminal-instruments">
              {ideas.map(({ opportunity, evidence }) => (
                <li key={opportunity.versionId}>
                  <Link href={`/opportunities/${encodeURIComponent(opportunity.versionId)}`}>
                    <strong>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</strong>
                    <span>{evidence ? "Supporting record available" : "Supporting record unavailable"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p>No trade ideas are available right now.</p>}
          <div className="terminal-actions">
            <Link className="text-link" href="/opportunities">Browse Trade Ideas</Link>
          </div>
          {ideas.length >= 2 ? (
            <>
              <form action="/research" className="terminal-actions">
                <label>First idea <select name="left" defaultValue={left?.opportunity.versionId ?? ""} required>
                  <option value="">Choose an idea</option>
                  {ideas.map(({opportunity}) => <option key={opportunity.versionId} value={opportunity.versionId}>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</option>)}
                </select></label>
                <label>Second idea <select name="right" defaultValue={right?.opportunity.versionId ?? ""} required>
                  <option value="">Choose an idea</option>
                  {ideas.map(({opportunity}) => <option key={opportunity.versionId} value={opportunity.versionId}>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</option>)}
                </select></label>
                <button type="submit">Compare ideas</button>
              </form>
              {compare.length === 2 ? (
                <div className="terminal-table" tabIndex={0} role="region" aria-label="Trade idea comparison">
                  <table>
                    <thead><tr><th scope="col">Field</th>{compare.map(({opportunity}) => <th scope="col" key={opportunity.versionId}>{opportunity.instrument.symbol} · v{opportunity.versionNumber}</th>)}</tr></thead>
                    <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{compare.map(item => <td key={item.opportunity.versionId}>{value(item)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              ) : (params.left || params.right) && <p role="status">Choose two different published ideas to compare.</p>}
            </>
          ) : <p className="terminal-note">Comparison needs two eligible published ideas.</p>}
        </section>
      </div>
    </main>
  );
}
