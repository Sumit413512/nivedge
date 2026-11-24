import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { publicationFields } from "@/modules/opportunities/development-opportunity";
import { parseComparisonIds } from "@/modules/opportunities/development-comparison";
import { summarizeVisibleAuthors } from "@/modules/evidence/development-publication-provenance";
import styles from "../development.module.css";
import comparison from "../opportunities/compare/comparison.module.css";

export const dynamic = "force-dynamic";
export const metadata = {title:"Development expert discovery",robots:{index:false,follow:false}};

export default async function DevelopmentExperts({searchParams}:{searchParams:Promise<{id?:string|string[]}>}) {
  const account = await getApprovedDevelopmentAccount();
  const {id} = await searchParams;
  const selection = id === undefined ? undefined : parseComparisonIds(id);
  const result = await account.client.from("development_opportunity_publications")
    .select(`${publicationFields},expert_application_id`).order("published_at",{ascending:false}).order("id",{ascending:false}).limit(101);
  let authors: ReturnType<typeof summarizeVisibleAuthors> | null = null;
  if (!result.error && result.data) {
    try { authors = summarizeVisibleAuthors(result.data.slice(0,100)); } catch { authors = null; }
  }
  const selected = selection && authors ? selection.map(value=>authors!.find(author=>author.authorId===value)) : null;
  const complete = selected && selected.every(author=>author!==undefined) ? selected.filter(author=>author!==undefined) : null;
  return <main id="main-content" className={styles.page+" "+comparison.page}>
    <Link href="/development/opportunities">Back to published opportunities</Link>
    <h1>Discover development authors</h1>
    <p>Authors represented in the latest 100 currently visible reviewed publications, ordered by latest publication. Counts describe this window only, not lifetime history, returns, rankings or verified registration.</p>
    {!authors && <p role="alert">Author discovery is temporarily unavailable.</p>}
    {authors?.length===0 && <p>No reviewed publications are visible.</p>}
    {(result.data?.length??0)>100 && <p role="status">Only the newest 100 visible publications are included.</p>}
    {authors && authors.length>0 && <form method="get" action="/development/experts">
      <fieldset><legend>Select two or three authors to compare</legend>
        {authors.map(author=><section key={author.authorId}>
          <label><input type="checkbox" name="id" value={author.authorId} defaultChecked={selection?.includes(author.authorId)??false}/> {author.name}</label>
          <p>{author.visiblePublicationCount} publication(s) in this window · {author.instruments.join(", ")}</p>
          <Link href={"/development/opportunities/"+author.latestPublicationId}>Latest visible publication</Link>
        </section>)}
      </fieldset><button type="submit">Compare selected authors</button>
    </form>}
    {id!==undefined&&!complete && <p role="alert">Comparison unavailable. Select two or three distinct authors who are currently visible.</p>}
    {complete && <div className={comparison.scroll} role="region" tabIndex={0} aria-label="Scrollable author comparison">
      <table className={comparison.table}>
        <caption>Publication activity only. No performance or suitability ranking.</caption>
        <thead><tr><th scope="col">Field</th>{complete.map(author=><th key={author.authorId} scope="col">{author.name}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Publications in window</th>{complete.map(author=><td key={author.authorId}>{author.visiblePublicationCount}</td>)}</tr>
          <tr><th scope="row">Instruments in window</th>{complete.map(author=><td key={author.authorId}>{author.instruments.join(", ")}</td>)}</tr>
          <tr><th scope="row">Latest publication (UTC)</th>{complete.map(author=><td key={author.authorId}><time dateTime={author.latestPublicationAt}>{new Date(author.latestPublicationAt).toISOString().slice(0,10)}</time></td>)}</tr>
          <tr><th scope="row">Broker performance</th>{complete.map(author=><td key={author.authorId}>Not available</td>)}</tr>
          <tr><th scope="row">Regulatory verification</th>{complete.map(author=><td key={author.authorId}>Not available</td>)}</tr>
        </tbody>
      </table>
    </div>}
  </main>;
}
