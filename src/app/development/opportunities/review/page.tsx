import Link from "next/link";
import { notFound } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { getReviewerAccess } from "@/modules/experts/development-expert";
import { draftFields } from "@/modules/opportunities/development-opportunity";
import { OpportunityBody, OpportunityStatus } from "../content";
import { reviewDevelopmentOpportunity } from "../actions";
import styles from "../../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development opportunity review", robots: { index: false, follow: false } };

export default async function DevelopmentOpportunityReview({ searchParams }: { searchParams: Promise<{ message?: string; view?: string; offset?: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const access = await getReviewerAccess(account);
  if (access === "denied") notFound();
  const { message, view, offset: raw } = await searchParams;
  const section = view === "published" ? "published" : "submitted";
  const offset = typeof raw === "string" && /^\d{1,5}$/.test(raw) ? Number(raw) : 0;
  const queue = access === "ready" ? await account.client.from("development_opportunity_drafts")
    .select(draftFields).eq("state",section).neq("author_id",account.userId)
    .order("submitted_at",{ ascending:false }).order("id",{ ascending:false }).range(offset,offset+20) : null;
  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development/opportunities">Back to published opportunities</Link>
      <h1>Opportunity review</h1>
      {access !== "ready" ? <p>Verify this session with your authenticator. <Link href="/development/security">Open account security</Link>.</p> : (
        <nav aria-label="Review queue">
          <Link href="/development/opportunities/review" aria-current={section === "submitted" ? "page" : undefined}>Awaiting review</Link>{" · "}
          <Link href="?view=published" aria-current={section === "published" ? "page" : undefined}>Published</Link>
        </nav>
      )}
      <OpportunityStatus message={message} />
      {queue?.error && <p role="alert">The queue is temporarily unavailable.</p>}
      {queue?.data?.length === 0 && <p>No opportunities in this queue.</p>}
      {queue?.data?.slice(0,20).map((row) => (
        <section key={row.id} aria-labelledby={"review-" + row.id}>
          <h2 id={"review-" + row.id}>{row.title}</h2>
          <OpportunityBody content={row} />
          <form action={reviewDevelopmentOpportunity}>
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="revision" value={row.revision} />
            <p><label>Reason visible to the author <textarea name="reason" rows={3} minLength={10} maxLength={1000} required /></label></p>
            {section === "submitted" ? (
              <>
                <button type="submit" name="decision" value="published">Approve and publish</button>{" "}
                <button type="submit" name="decision" value="rejected">Reject</button>
              </>
            ) : <button type="submit" name="decision" value="withdrawn">Withdraw publication</button>}
          </form>
        </section>
      ))}
      {(offset > 0 || (queue?.data?.length ?? 0) > 20) && (
        <nav aria-label="Review queue pages">
          {offset > 0 && <Link href={`?view=${section}&offset=${Math.max(0,offset - 20)}`}>Previous</Link>}{" "}
          {(queue?.data?.length ?? 0) > 20 && <Link href={`?view=${section}&offset=${offset + 20}`}>Next</Link>}
        </nav>
      )}
    </main>
  );
}
