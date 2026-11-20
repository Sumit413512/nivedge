import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { loadDevelopmentConsent } from "@/modules/identity/development-consent";
import styles from "../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development onboarding", robots: { index: false, follow: false } };

export default async function DevelopmentOnboardingPage() {
  const context = await getApprovedDevelopmentAccount();
  const [profile, consent] = await Promise.all([
    context.client.from("profiles").select("display_name").eq("id", context.userId).maybeSingle(),
    loadDevelopmentConsent(context),
  ]);
  const hasName = Boolean(profile.data?.display_name?.trim());
  const consentComplete = consent.status === "ready" && Boolean(consent.acceptedAt);
  const setupComplete = !profile.error && hasName && consentComplete;

  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development">Back to development account</Link>
      <h1>Set up your development account</h1>
      <p>Review your profile and the current consent rehearsal before practicing with paper plans.</p>
      {setupComplete && <p role="status">Your development setup is complete.</p>}
      <ol>
        <li>
          <h2>Profile</h2>
          {profile.error ? <p>Profile status is temporarily unavailable.</p> : (
            <p>{hasName ? "Display name saved." : "Add a display name to finish your profile."}</p>
          )}
          <Link href="/development#development-profile">Open your profile</Link>
        </li>
        <li>
          <h2>Consent rehearsal</h2>
          {consent.status === "unpublished" && <p>No rehearsal document is published yet.</p>}
          {consent.status === "unavailable" && <p>Consent status is temporarily unavailable.</p>}
          {consent.status === "ready" && <p>{consentComplete ? "Current version acknowledged." : "Review and acknowledge the current version."}</p>}
          <Link href="/development/consent" prefetch={false}>Open consent rehearsal</Link>
        </li>
        <li>
          <h2>Account security</h2>
          <p>You can set up an authenticator app and manage signed-in devices.</p>
          <Link href="/development/security" prefetch={false}>Manage account security</Link>
        </li>
      </ol>
      {setupComplete && <p><Link href="/development/paper" prefetch={false}>Open saved paper plans</Link></p>}
    </main>
  );
}
