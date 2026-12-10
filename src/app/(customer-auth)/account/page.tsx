import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import { isConfiguredNivedgeAdminEmail } from "@/modules/identity/admin-access-server";
import { signOutCustomer } from "../actions";
import { publicMarketBoundary } from "@/modules/market-data/public-market-boundary";
import {
  hasCustomerPreferencesMetadata,
  readCustomerPreferences
} from "@/modules/identity/customer-preferences";
import { formatCustomerPreferenceTimestamp } from "@/modules/identity/customer-preference-presentation";
import {
  customerMfaSignInHref,
  customerSessionNeedsMfa,
  parseCustomerAssuranceLevel,
} from "@/modules/identity/customer-mfa-sign-in";
import styles from "../account.module.css";

export const metadata = { title: "Dashboard" };

export default async function AccountPage({
  searchParams,
}: { searchParams: Promise<{ error?: string }> }) {
  const config = await getCustomerAuthConfig();
  if (!config) notFound();

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user.email, config)) {
    redirect("/sign-in");
  }

  const [assurance, factors] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors(),
  ]);
  if (assurance.error || factors.error) redirect("/sign-in");
  const verifiedFactorCount = factors.data.totp.filter(
    (factor) => factor.status === "verified"
  ).length;
  const currentAssurance = parseCustomerAssuranceLevel(assurance.data.currentLevel);
  if (customerSessionNeedsMfa({
    currentLevel: currentAssurance,
    nextLevel: parseCustomerAssuranceLevel(assurance.data.nextLevel),
    verifiedFactorCount,
  })) {
    redirect(customerMfaSignInHref("/dashboard"));
  }

  const isAdmin = isConfiguredNivedgeAdminEmail(data.user.email);
  const extendedAccountFeaturesEnabled = areExtendedCustomerAccountFeaturesEnabled(config);

  const params = await searchParams;
  const preferencesSaved = hasCustomerPreferencesMetadata(data.user.user_metadata);
  const preferences = readCustomerPreferences(data.user.user_metadata);
  const accountCreated = formatCustomerPreferenceTimestamp(
    data.user.created_at,
    preferences.timeZone
  );

  return (
    <main
      id="main-content"
      className={styles.accountPage}
      data-time-zone={preferences.timeZone}
      data-theme={preferences.theme}
    >
      <section className={styles.accountHero} aria-labelledby="account-title">
        <div>
          <p className={styles.accountEyebrow}>NIVEDGE dashboard</p>
          <h1 id="account-title">Your trading dashboard</h1>
          <p className={styles.accountIntro}>
            Start with discovery, move through evidence and planning, then review the result.
            Market-data access, broker authorization and execution remain separate capabilities with their own checks.
          </p>
        </div>
        <div className={styles.identityCard} aria-label="Verified account identity">
          <span className={styles.statusDot} aria-hidden="true" />
          <div>
            <span>Verified email</span>
            <strong>{data.user?.email}</strong>
            <span className={styles.identityMetaLabel}>
              Account created · display timezone
            </span>
            <time
              className={styles.identityMeta}
              dateTime={accountCreated.isoTimestamp}
            >
              {accountCreated.label}
            </time>
          </div>
        </div>
      </section>

      <section className={styles.readinessStrip} aria-labelledby="readiness-title">
        <div className={styles.sectionHeading}>
          <p className={styles.accountEyebrow}>Current boundary</p>
          <h2 id="readiness-title">Know what is active before you act.</h2>
        </div>
        <div className={styles.statusGrid}>
          <article>
            <span>Identity</span>
            <strong className={styles.ready}>
              {currentAssurance === "aal2" ? "Authenticator verified" : "Email verified"}
            </strong>
            <p>{verifiedFactorCount > 0 ? "Second factor confirmed for this session" : "Email access confirmed"}</p>
          </article>
          <article>
            <span>Private records</span>
            <strong className={styles.ready}>Account scoped</strong>
            <p>Protected, private reads</p>
          </article>
          <article>
            <span>Market data</span>
            <strong className={styles.ready}>{publicMarketBoundary.marketData.accountStatus}</strong>
            <p>{publicMarketBoundary.marketData.accountDetail}</p>
          </article>
          <article>
            <span>Broker</span>
            <strong>{publicMarketBoundary.brokerAccess.accountStatus}</strong>
            <p>{publicMarketBoundary.brokerAccess.accountDetail}</p>
          </article>
          <article>
            <span>Execution</span>
            <strong className={styles.paper}>{publicMarketBoundary.execution.accountStatus}</strong>
            <p>{publicMarketBoundary.execution.accountDetail}</p>
          </article>
          <article>
            <span>Preferences</span>
            <strong className={preferencesSaved ? styles.ready : styles.paper}>
              {preferencesSaved ? "Saved" : "Defaults"}
            </strong>
            <p>{preferencesSaved ? "Account-scoped planning defaults" : "Review your planning defaults"}</p>
          </article>
        </div>
      </section>

      <section className={styles.workspaceSection} aria-labelledby="workspace-title">
        <div className={styles.sectionHeading}>
          <p className={styles.accountEyebrow}>Start here</p>
          <h2 id="workspace-title">Follow one workflow from market discovery to review.</h2>
        </div>
        <nav className={styles.accountTools} aria-label="Account workspace">
          <Link className={styles.primaryTool} href="/markets">
            <span className={styles.toolIndex}>01 · Discover</span>
            <strong>Markets</strong>
            <span>Choose a supported instrument and carry its context into the next step.</span>
            <b aria-hidden="true">→</b>
          </Link>
          <Link href="/options">
            <span className={styles.toolIndex}>02 · Inspect</span>
            <strong>Options</strong>
            <span>Review supported strikes, calls and puts without filling unavailable values.</span>
            <b aria-hidden="true">→</b>
          </Link>
          <Link href="/research">
            <span className={styles.toolIndex}>03 · Verify</span>
            <strong>Research &amp; evidence</strong>
            <span>Check sources, methods, freshness and known limitations before planning.</span>
            <b aria-hidden="true">→</b>
          </Link>
          <Link href="/trader#paper-trade">
            <span className={styles.toolIndex}>04 · Plan</span>
            <strong>Trader</strong>
            <span>Build entry, stop, target, size and friction into a paper-first risk plan.</span>
            <b aria-hidden="true">→</b>
          </Link>
          <Link href="/paper-trades">
            <span className={styles.toolIndex}>05 · Review</span>
            <strong>Paper Trades &amp; journal</strong>
            <span>Review supported plans, simulated positions and recorded outcomes.</span>
            <b aria-hidden="true">→</b>
          </Link>
          {isAdmin ? (
            <Link href="/admin">
              <span className={styles.toolIndex}>Admin · Restricted</span>
              <strong>Admin console</strong>
              <span>Review NIVEDGE operational readiness from the verified administrator account.</span>
              <b aria-hidden="true">→</b>
            </Link>
          ) : null}
        </nav>
      </section>

      <section className={styles.quickSection} aria-labelledby="quick-tools-title">
        <div className={styles.sectionHeading}>
          <p className={styles.accountEyebrow}>More tools</p>
          <h2 id="quick-tools-title">Everything else stays one click away.</h2>
        </div>
        <nav className={styles.quickTools} aria-label="Additional NIVEDGE tools">
          <Link href="/watchlist"><strong>Watchlist &amp; alerts</strong><span>Track reviewed symbols and browser alert levels.</span></Link>
          <Link href="/strategies"><strong>Strategy Lab</strong><span>Model manual multi-leg option structures.</span></Link>
          <Link href="/brokers"><strong>Broker readiness</strong><span>Review supported providers and activation boundaries.</span></Link>
          <Link href="/learn"><strong>Learn</strong><span>Open plain-language guides for markets, risk and workflow.</span></Link>
          {extendedAccountFeaturesEnabled ? <Link href="/account/preferences"><strong>Preferences</strong><span>Set account-scoped planning defaults.</span></Link> : null}
          {extendedAccountFeaturesEnabled ? <Link href="/account/security"><strong>Login &amp; devices</strong><span>Manage account security and active sessions.</span></Link> : null}
        </nav>
      </section>

      <section className={styles.controlGrid} aria-label="Account controls">
        <article className={styles.brokerCard}>
          <p className={styles.accountEyebrow}>Broker readiness</p>
          <h2>Production connections are provider-gated.</h2>
          <p>{publicMarketBoundary.brokerAccess.detail}</p>
          <p>
            NIVEDGE does not ask for a broker password on this account page or expose a
            live order control from customer account readiness.
          </p>
          <Link href="/brokers">Review broker availability <span aria-hidden="true">→</span></Link>
        </article>
        {extendedAccountFeaturesEnabled ? (
          <>
            <article className={styles.safetyCard}>
              <p className={styles.accountEyebrow}>Privacy &amp; safety</p>
              <h2>Protect login and browser sessions.</h2>
              <p>
                Add an authenticator, review the current security level and sign out other
                browsers while private account responses stay outside shared caches.
              </p>
              <div className={styles.cardLinks}>
                <Link href="/account/security">Manage login &amp; devices <span aria-hidden="true">→</span></Link>
                <Link href="/security">Review trust boundaries</Link>
              </div>
            </article>
            <article className={styles.preferencesCard}>
              <p className={styles.accountEyebrow}>Preferences</p>
              <h2>Set planning defaults without enabling execution.</h2>
              <p>
                Save trading style, market focus, timezone, quantity/risk defaults and
                notification intent to your signed-in account.
              </p>
              <Link href="/account/preferences">Manage preferences <span aria-hidden="true">→</span></Link>
            </article>
          </>
        ) : (
          <article className={styles.safetyCard}>
            <p className={styles.accountEyebrow}>Protected acceptance</p>
            <h2>Identity verification only.</h2>
            <p>
              Preferences, MFA enrollment and account-backed watchlist writes stay closed
              while NIVEDGE verifies real email-code sessions and administrator authorization.
            </p>
          </article>
        )}
        <article className={styles.guideCard}>
          <p className={styles.accountEyebrow}>Education</p>
          <h2>Use the terminal with context.</h2>
          <p>Review plain-language guides before building or evaluating a paper plan.</p>
          <Link href="/learn">Browse trading guides <span aria-hidden="true">→</span></Link>
        </article>
      </section>

      <footer className={styles.accountFooter}>
        <div>
          <strong>Signed in as {data.user?.email}</strong>
          <span>Signing out removes the active customer session from this browser.</span>
        </div>
        {params.error === "signout" && <p role="alert">We couldn’t sign you out. Please try again.</p>}
        <form action={signOutCustomer}><button type="submit">Sign out</button></form>
      </footer>
    </main>
  );
}

