import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { publicationFields } from "@/modules/opportunities/development-opportunity";
import { bindComparisonPublications, parseComparisonIds } from "@/modules/opportunities/development-comparison";
import styles from "../../development.module.css";
import comparison from "./comparison.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare development opportunities", robots: { index: false, follow: false } };

export default async function DevelopmentOpportunityCompare({searchParams}: {searchParams:Promise<{id?:string|string[]}>}) {
  const account = await getApprovedDevelopmentAccount();
  const {id} = await searchParams;
  const ids = parseComparisonIds(id);
  const result = ids ? await account.client.from("development_opportunity_publications").select(publicationFields).in("id", [...ids]) : null;
  const rows = ids && result && !result.error && result.data ? bindComparisonPublications(ids,result.data) : null;
  return <main id="main-content" className={styles.page+" "+comparison.page}>
    <Link href="/development/opportunities">Back to published opportunities</Link>
    <h1>Compare opportunities</h1>
    <p>Compare reviewed development publications side by side. The order reflects your selection, not a ranking. No expert ratings, returns or investment recommendations are inferred.</p>
    {!ids && <p role="alert">Select two or three distinct opportunities from the published list.</p>}
    {ids && !rows && <p role="alert">This comparison is unavailable. A selected opportunity may no longer be visible, or the service may be temporarily unavailable. Return to the published list to select again.</p>}
    {rows && <div className={comparison.scroll} role="region" tabIndex={0} aria-label="Scrollable opportunity comparison">
      <table className={comparison.table}>
        <caption>Reviewed publication details only. Broker-derived performance and evidence coverage are not available in this comparison.</caption>
        <thead><tr><th scope="col">Field</th>{rows.map(row=><th scope="col" key={row.id}><Link href={"/development/opportunities/"+row.id}>{row.title}</Link></th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Symbol</th>{rows.map(row=><td key={row.id}>{row.symbol}</td>)}</tr>
          <tr><th scope="row">Published by</th>{rows.map(row=><td key={row.id}>{row.author_name}</td>)}</tr>
          <tr><th scope="row">Published date (UTC)</th>{rows.map(row=><td key={row.id}><time dateTime={row.published_at}>{new Date(row.published_at).toISOString().slice(0,10)}</time></td>)}</tr>
          <tr><th scope="row">Paper setup</th>{rows.map(row=><td key={row.id}>{row.paper_market&&row.paper_direction?row.paper_market+" · "+(row.paper_direction==="long"?"Long":"Short"):"Not supplied"}</td>)}</tr>
          <tr><th scope="row">Thesis</th>{rows.map(row=><td key={row.id}>{row.thesis}</td>)}</tr>
          <tr><th scope="row">Disclosed risks</th>{rows.map(row=><td key={row.id}>{row.risks}</td>)}</tr>
          <tr><th scope="row">Broker performance</th>{rows.map(row=><td key={row.id}>Not available</td>)}</tr>
          <tr><th scope="row">Evidence coverage</th>{rows.map(row=><td key={row.id}>Not available</td>)}</tr>
        </tbody>
      </table>
    </div>}
  </main>;
}
