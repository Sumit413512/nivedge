import Link from "next/link";
import { notFound } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { opportunityId, publicationFields } from "@/modules/opportunities/development-opportunity";
import { OpportunityBody } from "../content";
import { PublicationPaperPlan } from "./paper-plan";
import { DevelopmentStressLab } from "./stress-lab";
import styles from "../../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development opportunity version", robots: { index: false, follow: false } };

export default async function DevelopmentOpportunityDetail({ params }: { params: Promise<{ id: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const { id } = await params;
  if (!opportunityId.test(id)) notFound();
  const { data, error } = await account.client.from("development_opportunity_publications")
    .select(publicationFields).eq("id",id).maybeSingle();
  if (!data && !error) notFound();

  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development/opportunities">Back to published opportunities</Link>
      {error && <p role="alert">The published version is temporarily unavailable.</p>}
      {data && (
        <article>
          <h1>{data.title}</h1>
          <p>Published by {data.author_name} on <time dateTime={data.published_at}>{data.published_at.slice(0,10)}</time>.</p>
          <OpportunityBody content={data} />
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
