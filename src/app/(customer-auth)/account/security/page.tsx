import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import { customerFactorRemovalCandidate } from "@/modules/identity/customer-factor-removal-policy";
import { readCustomerPreferences } from "@/modules/identity/customer-preferences";
import { CustomerSecurityManager } from "./customer-security-manager";
import { AccountSectionNav } from "@/components/account-section-nav";
import type { CustomerSecuritySnapshot } from "./actions";
import styles from "./security-page.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Account Security",
  description: "Manage Nivedge authenticator verification and signed-in sessions.",
  robots: { index: false, follow: false }
};

const emptySnapshot: CustomerSecuritySnapshot = { currentLevel: null, nextLevel: null, factors: [] };

function assuranceLevel(value: unknown): "aal1" | "aal2" | null {
  return value === "aal1" || value === "aal2" ? value : null;
}

export default async function CustomerSecurityPage() {
  const config = await getCustomerAuthConfig();
  if (!config || !areExtendedCustomerAccountFeaturesEnabled(config)) notFound();
  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)) {
    redirect("/sign-in");
  }

  const [assurance, factors] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors()
  ]);
  const verifiedFactors = factors.error
    ? []
    : factors.data.totp.filter((factor) => factor.status === "verified");
  const removalCandidate = customerFactorRemovalCandidate(
    verifiedFactors.map((factor) => factor.id)
  );
  const preferences = readCustomerPreferences(data.user.user_metadata);
  const initial: CustomerSecuritySnapshot = assurance.error || factors.error ? emptySnapshot : {
    currentLevel: assuranceLevel(assurance.data.currentLevel),
    nextLevel: assuranceLevel(assurance.data.nextLevel),
    factors: verifiedFactors.map((factor) => ({
      factorId: factor.id,
      friendlyName: factor.friendly_name ?? "Nivedge authenticator",
      status: factor.status,
      removalAllowed: factor.id === removalCandidate
    }))
  };

  return (
    <main
      id="main-content"
      className={styles.page}
      data-theme={preferences.theme}
    >
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Account security</p>
          <h1>Protect access to your research workspace.</h1>
          <p>Add an authenticator app, review your current assurance level and sign out browser sessions without exposing account tokens to the page.</p>
          <Link href="/account">← Return to Account</Link>
        </div>
        <dl className={styles.identity}>
          <div><dt>Verified identity</dt><dd>{data.user.email}</dd></div>
          <div><dt>Primary sign-in</dt><dd>Email one-time code</dd></div>
          <div><dt>Broker credentials</dt><dd>Not stored</dd></div>
        </dl>
      </header>
      <AccountSectionNav current="security" extended />
      <section className={styles.boundary} aria-label="Security boundary">
        <strong>Private account controls</strong>
        <p>Authenticator secrets remain transient. Nivedge does not place them in product tables, browser storage, analytics or support logs.</p>
      </section>
      <CustomerSecurityManager initial={initial} theme={preferences.theme} />
    </main>
  );
}
