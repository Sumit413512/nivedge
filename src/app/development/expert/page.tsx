import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { applicationSelection, getApplicationStatus } from "@/modules/experts/development-expert";
import { submitDevelopmentExpertApplication } from "./actions";
import styles from "../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development expert application", robots: { index: false, follow: false } };

export default async function DevelopmentExpertPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const [{ data, error }, { state }] = await Promise.all([
    account.client.from("development_expert_applications").select(applicationSelection).eq("applicant_id", account.userId).maybeSingle(),
    searchParams,
  ]);
  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development">Back to development account</Link>
      <h1>Expert application</h1>
      <p>Submit a registration and disclosure for internal development review. Use test information in this workspace.</p>
      {account.user.app_metadata.nivedge_expert_reviewer === true &&
        <p><Link href="/development/expert/review" prefetch={false}>Open expert review queue</Link></p>}
      {state === "invalid" && <p role="alert">Review the fields and enter a valid registration number and disclosure.</p>}
      {(error || state === "unavailable") && <p role="alert">Application information is temporarily unavailable. Try again.</p>}
      {data && (
        <section aria-label="Submitted application">
          <h2>{getApplicationStatus(data.development_expert_decisions)}</h2>
          <dl>
            <dt>Applicant name</dt><dd>{data.display_name}</dd>
            <dt>Registration</dt><dd>{data.registration_number}</dd>
            <dt>Disclosure</dt><dd>{data.disclosure}</dd>
          </dl>
          {data.development_expert_decisions.length > 0 && (
            <>
              <h3>Review history</h3>
              <ul>{[...data.development_expert_decisions].sort((a,b) => a.decided_at.localeCompare(b.decided_at)).map((entry) =>
                <li key={entry.decision}><strong>{entry.decision}</strong>: {entry.reason}</li>)}</ul>
            </>
          )}
        </section>
      )}
      {!error && !data && (
        <form action={submitDevelopmentExpertApplication}>
          <p><label htmlFor="expert-name">Applicant name</label><input id="expert-name" name="displayName" minLength={2} maxLength={120} required /></p>
          <p><label htmlFor="expert-type">Registration category</label><br />
            <select id="expert-type" name="registrationType" required defaultValue="">
              <option value="" disabled>Choose a category</option>
              <option value="research_analyst">Research analyst</option>
              <option value="investment_adviser">Investment adviser</option>
            </select>
          </p>
          <p><label htmlFor="expert-registration">Registration number</label><input id="expert-registration" name="registrationNumber" minLength={5} maxLength={40} required /></p>
          <p><label htmlFor="expert-disclosure">Disclosure and conflicts</label><br /><textarea id="expert-disclosure" name="disclosure" rows={5} minLength={10} maxLength={2000} required /></p>
          <button type="submit">Submit for review</button>
        </form>
      )}
    </main>
  );
}
