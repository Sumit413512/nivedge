import Link from "next/link";
import { ConsentGate } from "@/components/workflows/consent-gate";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { loadDevelopmentConsent } from "@/modules/identity/development-consent";
import { acceptDevelopmentConsent } from "./actions";
import styles from "../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development consent rehearsal", robots: { index: false, follow: false } };

const messages = {
  unchecked: "Check the acknowledgement before submitting.",
  changed: "The document changed or is unavailable. Review the current version before trying again.",
  failed: "Your acknowledgement could not be recorded. Try again.",
} as const;

export default async function DevelopmentConsentPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const context = await getApprovedDevelopmentAccount();
  const [document, query] = await Promise.all([loadDevelopmentConsent(context), searchParams]);
  const message = typeof query.status === "string" && Object.hasOwn(messages, query.status)
    ? messages[query.status as keyof typeof messages]
    : null;

  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development">Back to development account</Link>
      <h1>Consent rehearsal</h1>
      <p>Development only. This exercise uses a test document and records a test acknowledgement.</p>
      {message && <p role="alert">{message}</p>}
      {document.status === "unpublished" && <p>No rehearsal document is published.</p>}
      {document.status === "unavailable" && <p role="alert">The rehearsal document is temporarily unavailable.</p>}
      {document.status === "ready" && (
        <>
          <h2>Development test document</h2>
          <p>{document.body}</p>
          {document.acceptedAt ? (
            <p role="status">Version {document.version} acknowledged at <time dateTime={document.acceptedAt}>{new Date(document.acceptedAt).toUTCString()}</time>.</p>
          ) : (
            <form action={acceptDevelopmentConsent}>
              <input type="hidden" name="documentId" value={document.id} />
              <ConsentGate
                fieldName="accepted"
                documentTitle="Test acknowledgement"
                version={document.version}
                effectiveDate={new Date(document.effectiveAt).toISOString().slice(0, 10)}
                acknowledgement="I have read this development test document."
              />
              <button type="submit">Record test acknowledgement</button>
            </form>
          )}
        </>
      )}
    </main>
  );
}
