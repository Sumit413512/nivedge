import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { draftFields, findDevelopmentExpert } from "@/modules/opportunities/development-opportunity";
import { OpportunityBody, OpportunityFields, OpportunityStatus } from "../content";
import { saveDevelopmentOpportunity } from "../actions";
import styles from "../../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development opportunity drafts", robots: { index: false, follow: false } };

export default async function DevelopmentOpportunityDrafts({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const [expert, result, { message }] = await Promise.all([
    findDevelopmentExpert(account),
    account.client.from("development_opportunity_drafts").select(draftFields)
      .eq("author_id",account.userId).order("created_at",{ ascending:false }).limit(40),
    searchParams,
  ]);
  const canWrite = expert.status === "approved";
  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development/opportunities">Back to published opportunities</Link>
      <h1>Your opportunities</h1>
      <p>Save a draft, then submit it for independent review. Submitted content is locked.</p>
      <OpportunityStatus message={message} />
      {(result.error || expert.status === "unavailable") && <p role="alert">Expert or draft information is temporarily unavailable.</p>}
      {expert.status === "ineligible" && <p>An active expert approval is required to submit opportunities. <Link href="/development/expert">View your expert application</Link>.</p>}
      {canWrite && !result.error && (
        <section aria-label="New opportunity">
          <h2>New draft</h2>
          <form action={saveDevelopmentOpportunity}>
            <OpportunityFields />
            <button name="intent" value="save" type="submit">Save new draft</button>
          </form>
        </section>
      )}
      {result.data?.map((row) => (
        <section key={row.id} aria-labelledby={"draft-" + row.id}>
          <h2 id={"draft-" + row.id}>{row.title}</h2>
          <p>Status: {row.state === "submitted" ? "Awaiting review" : row.state}</p>
          {row.review_reason && <p>Review: {row.review_reason}</p>}
          {row.withdrawal_reason && <p>Withdrawal: {row.withdrawal_reason}</p>}
          {row.state === "draft" && canWrite ? (
            <form action={saveDevelopmentOpportunity}>
              <input type="hidden" name="id" value={row.id} />
              <input type="hidden" name="revision" value={row.revision} />
              <OpportunityFields content={row} />
              <button name="intent" value="save" type="submit">Save changes</button>{" "}
              <button name="intent" value="submit" type="submit">Submit for review</button>
            </form>
          ) : <OpportunityBody content={row} />}
        </section>
      ))}
    </main>
  );
}
