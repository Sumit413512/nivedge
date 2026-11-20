import Link from "next/link";
import { notFound } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { applicationSelection, getApplicationStatus, getReviewerAccess } from "@/modules/experts/development-expert";
import { recordDevelopmentExpertDecision } from "../actions";
import styles from "../../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development expert review", robots: { index: false, follow: false } };

const pageSize = 20;

export default async function DevelopmentExpertReviewPage({ searchParams }: { searchParams: Promise<{ state?: string; offset?: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const access = await getReviewerAccess(account);
  if (access === "denied") notFound();
  const { state, offset: rawOffset } = await searchParams;
  const offset = typeof rawOffset === "string" && /^\d{1,5}$/.test(rawOffset) ? Number(rawOffset) : 0;
  const queue = access === "ready" ? await account.client
    .from("development_expert_applications")
    .select(applicationSelection)
    .order("submitted_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize) : null;

  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development/expert">Back to expert application</Link>
      <h1>Expert review queue</h1>
      {access !== "ready" && <p>Verify this session with your authenticator to open the queue. <Link href="/development/security">Open account security</Link></p>}
      {state === "invalid" && <p role="alert">Enter a reason. Approval also requires confirming that you checked the registration.</p>}
      {(state === "unavailable" || queue?.error) && <p role="alert">The review could not be loaded or saved. Reload the queue before retrying.</p>}
      {queue?.data?.length === 0 && <p>No applications on this page.</p>}
      {queue?.data?.slice(0, pageSize).map((application) => {
        const status = getApplicationStatus(application.development_expert_decisions);
        return (
          <section key={application.id} aria-labelledby={"application-" + application.id}>
            <h2 id={"application-" + application.id}>{application.display_name}</h2>
            <p>{status} · {application.registration_type === "research_analyst" ? "Research analyst" : "Investment adviser"} · {application.registration_number}</p>
            <p>{application.disclosure}</p>
            {[...application.development_expert_decisions].sort((a,b) => a.decided_at.localeCompare(b.decided_at)).map((entry) =>
              <p key={entry.decision}><strong>{entry.decision}</strong>: {entry.reason}</p>)}
            {(status === "Awaiting review" || status === "Approved") && application.applicant_id !== account.userId && (
              <form action={recordDevelopmentExpertDecision}>
                <input type="hidden" name="applicationId" value={application.id} />
                <input type="hidden" name="offset" value={offset} />
                <p><label htmlFor={"reason-" + application.id}>Reason visible to the applicant</label><br />
                  <textarea id={"reason-" + application.id} name="reason" rows={3} minLength={10} maxLength={1000} required />
                </p>
                {status === "Awaiting review" ? (
                  <>
                    <p><label><input type="checkbox" name="registrationChecked" value="checked" /> I checked the registration and disclosure.</label></p>
                    <button name="decision" value="approved" type="submit">Approve</button>{" "}
                    <button name="decision" value="rejected" type="submit">Reject</button>
                  </>
                ) : <button name="decision" value="suspended" type="submit">Suspend approval</button>}
              </form>
            )}
          </section>
        );
      })}
      {queue?.data && (offset > 0 || queue.data.length > pageSize) && (
        <nav aria-label="Review queue pages">
          {offset > 0 && <Link href={`?offset=${Math.max(0, offset - pageSize)}`}>Previous</Link>}{" "}
          {queue.data.length > pageSize && <Link href={`?offset=${offset + pageSize}`}>Next</Link>}
        </nav>
      )}
    </main>
  );
}
