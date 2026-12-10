import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import { isConfiguredNivedgeAdminEmail } from "@/modules/identity/admin-access-server";
import { publicMarketBoundary } from "@/modules/market-data/public-market-boundary";
import {
  customerMfaSignInHref,
  customerSessionNeedsMfa,
  parseCustomerAssuranceLevel,
} from "@/modules/identity/customer-mfa-sign-in";
import styles from "./admin.module.css";

export const metadata = { title: "Admin console" };

export default async function AdminPage() {
  const config = await getCustomerAuthConfig();
  if (!config) notFound();

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();

  if (error || !data.user || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user.email, config)) {
    redirect("/sign-in?next=%2Fadmin");
  }

  if (!isConfiguredNivedgeAdminEmail(data.user.email)) notFound();

  const [assurance, factors] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors(),
  ]);
  if (assurance.error || factors.error) notFound();
  const verifiedFactorCount = factors.data.totp.filter(
    (factor) => factor.status === "verified"
  ).length;
  const currentAssurance = parseCustomerAssuranceLevel(assurance.data.currentLevel);
  if (customerSessionNeedsMfa({
    currentLevel: currentAssurance,
    nextLevel: parseCustomerAssuranceLevel(assurance.data.nextLevel),
    verifiedFactorCount,
  })) {
    redirect(customerMfaSignInHref("/admin"));
  }

  return (
    <main id="main-content" className={styles.adminPage}>
      <section className={styles.hero}>
        <p className={styles.eyebrow}>NIVEDGE operations</p>
        <h1>Admin console</h1>
        <p>
          This console is available only to a verified account whose email is present in the
          server-side NIVEDGE admin allowlist. Admin entry does not grant broker, execution,
          compliance or publication capabilities.
        </p>
        <div className={styles.identity}>
          <span>Verified administrator</span>
          <strong>{data.user.email}</strong>
        </div>
      </section>

      <section className={styles.grid} aria-label="Administrative readiness">
        <article>
          <span>Customer authentication</span>
          <strong>Active for this host</strong>
          <p>The route is fail-closed unless the approved production Auth configuration is present.</p>
        </article>
        <article>
          <span>Administrator identity</span>
          <strong>Allowlist matched</strong>
          <p>Authorization is checked on the server from the verified Supabase user record.</p>
        </article>
        <article>
          <span>Session assurance</span>
          <strong>{currentAssurance === "aal2" ? "Authenticator verified" : "Email verified"}</strong>
          <p>{verifiedFactorCount > 0 ? "Enrolled authenticator completed for this session." : "No authenticator is enrolled on this account yet."}</p>
        </article>
        <article>
          <span>Market-data boundary</span>
          <strong>{publicMarketBoundary.marketData.accountStatus}</strong>
          <p>{publicMarketBoundary.marketData.accountDetail}</p>
        </article>
        <article>
          <span>Broker access</span>
          <strong>{publicMarketBoundary.brokerAccess.accountStatus}</strong>
          <p>{publicMarketBoundary.brokerAccess.accountDetail}</p>
        </article>
        <article>
          <span>Execution</span>
          <strong>{publicMarketBoundary.execution.accountStatus}</strong>
          <p>{publicMarketBoundary.execution.accountDetail}</p>
        </article>
        <article>
          <span>Privilege boundary</span>
          <strong>Separate capability checks</strong>
          <p>High-risk operations remain protected by the existing capability and step-up model.</p>
        </article>
      </section>

      <nav className={styles.links} aria-label="Admin navigation">
        <Link href="/account">Account</Link>
        <Link href="/security">Security</Link>
        <Link href="/verification">Verification</Link>
        <Link href="/markets">Markets</Link>
      </nav>
    </main>
  );
}
