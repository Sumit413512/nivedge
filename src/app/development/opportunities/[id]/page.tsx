import Link from "next/link";
import { notFound } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { opportunityId, publicationFields } from "@/modules/opportunities/development-opportunity";
import { OpportunityBody } from "../content";
import { PublicationPaperPlan } from "./paper-plan";
import { DevelopmentStressLab } from "./stress-lab";
import { createPublicationProvenance } from "@/modules/evidence/development-publication-provenance";
import { reviewDevelopmentPublication } from "@/modules/evidence/development-thesis-review-server";
import styles from "../../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development opportunity version", robots: { index: false, follow: false } };

export default async function DevelopmentOpportunityDetail({ params }: { params: Promise<{ id: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const { id } = await params;
  if (!opportunityId.test(id)) notFound();
  const { data, error } = await account.client.from("development_opportunity_publications")
    .select(`${publicationFields},expert_application_id`).eq("id",id).maybeSingle();
  if (!data && !error) notFound();
  const provenance = data && !error ? await createPublicationProvenance(data).catch(() => null) : null;

  let review: ReturnType<typeof reviewDevelopmentPublication> | null = null;
  if (provenance) {
    try { review = reviewDevelopmentPublication(provenance, new Date().toISOString()); }
    catch { /* An invalid review must remain unavailable. */ }
  }

  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development/opportunities">Back to published opportunities</Link>
      {error && <p role="alert">The published version is temporarily unavailable.</p>}
      {data && (
        <article>
          <h1>{data.title}</h1>
          <p>Published by {data.author_name} on <time dateTime={data.published_at}>{data.published_at.slice(0,10)}</time>.</p>
          <OpportunityBody content={data} />
          <section aria-labelledby="publication-evidence">
            <h2 id="publication-evidence">Evidence Passport</h2>
            <p>Reviewed development publication only. This is not a verified regulatory identity or broker track record.</p>
            {provenance ? <dl>
              <dt>Source</dt><dd>Reviewed publication snapshot</dd>
              <dt>Publication reference</dt><dd>{provenance.publicationId}</dd>
              <dt>Published at</dt><dd><time dateTime={provenance.publishedAt}>{provenance.publishedAt}</time></dd>
              <dt>Fingerprint methodology</dt><dd>{provenance.methodologyVersion}</dd>
              <dt>Content SHA-256</dt><dd><code>{provenance.contentSha256}</code></dd>
              <dt>Broker execution evidence</dt><dd>Not available</dd>
              <dt>Regulatory performance verification</dt><dd>Not available</dd>
              <dt>Performance coverage</dt><dd>Not available (eligible history unknown)</dd>
            </dl> : <p role="alert">Publication provenance is temporarily unavailable.</p>}
            {provenance && <p><a href={"/api/development/publication-evidence?id="+encodeURIComponent(data.id)}>Download reviewed snapshot audit (JSON)</a>. The download rechecks current access and contains the reviewed snapshot and its reproducible fingerprint.</p>}
            <p>The content fingerprint identifies this snapshot using the stated methodology. It does not authenticate a source independently or establish returns.</p>
          </section>
          <section aria-labelledby="thesis-review">
            <h2 id="thesis-review">Thesis evidence review</h2>
            {review ? <>
              <p>Not assessed — structured assumptions and approved evidence sources are not available.</p>
              <p>Publication age: {Math.floor(review.publicationAgeMs / 86_400_000)} completed days. Age alone does not establish that a thesis is valid or invalid.</p>
              <p>Review time: <time dateTime={review.asOf}>{review.asOf}</time>.</p>
            </> : <p>Review unavailable.</p>}
            <p>This research review is not a trading signal or authorization to execute.</p>
          </section>
          {data.paper_market && (data.paper_direction === "long" || data.paper_direction === "short") && (
            <div key={account.userId + ":" + data.id}>
              <DevelopmentStressLab symbol={data.symbol} direction={data.paper_direction} />
              <PublicationPaperPlan publicationId={data.id} side={data.paper_direction === "long" ? "buy" : "sell"} />
            </div>
          )}
        </article>
      )}
    </main>
  );
}
