import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer, type EmailCodeIntent } from "@/modules/identity/customer-auth";
import {
  customerAuthHref,
  parseCustomerReturnPath
} from "@/modules/identity/customer-auth-return";
import {
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import {
  customerMfaSignInHref,
  customerSessionNeedsMfa,
  parseCustomerAssuranceLevel,
} from "@/modules/identity/customer-mfa-sign-in";
import styles from "./account.module.css";
import { EmailCodeForm } from "./email-code-form";
import { signOutCustomer } from "./actions";

export async function AccountEntry({
  intent,
  returnTo
}: {
  intent: EmailCodeIntent;
  returnTo?: string;
}) {
  const config = await getCustomerAuthConfig();
  const registering = intent === "register";
  const protectedAcceptance = config?.accessMode === "protected-acceptance";
  const registrationClosed = protectedAcceptance && registering;
  const safeReturnTo = parseCustomerReturnPath(returnTo);
  const signInHref = customerAuthHref("sign-in", safeReturnTo);
  const registerHref = customerAuthHref("register", safeReturnTo);

  if (config) {
    const client = await createSupabaseServerClient({ httpOnly: true });
    const { data, error } = await client.auth.getUser();
    if (!error && isVerifiedCustomer(data.user) &&
        isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)) {
      const [assurance, factors] = await Promise.all([
        client.auth.mfa.getAuthenticatorAssuranceLevel(),
        client.auth.mfa.listFactors(),
      ]);
      if (!assurance.error && !factors.error && customerSessionNeedsMfa({
        currentLevel: parseCustomerAssuranceLevel(assurance.data.currentLevel),
        nextLevel: parseCustomerAssuranceLevel(assurance.data.nextLevel),
        verifiedFactorCount: factors.data.totp.filter(
          (factor) => factor.status === "verified"
        ).length,
      })) {
        redirect(customerMfaSignInHref(safeReturnTo));
      }
      if (assurance.error || factors.error) {
        return (
          <main id="main-content" className={styles.entry}>
            <section className={`${styles.page} ${styles.verifyCard}`} aria-labelledby="account-status-title">
              <p className={styles.stepLabel}>Session protection</p>
              <h1 id="account-status-title">Security status is temporarily unavailable.</h1>
              <p className={styles.entryLead}>NIVEDGE kept the workspace closed because it could not verify the account’s authenticator state.</p>
              <form action={signOutCustomer}>
                <button className={styles.primaryAction} type="submit">Reset secure session</button>
              </form>
              <Link href="/security">Review security information</Link>
            </section>
          </main>
        );
      }
      redirect(safeReturnTo);
    }
  }

  return (
    <main id="main-content" className={styles.entry}>
      <div className={styles.entryGrid}>
        <section className={styles.introduction} aria-labelledby="account-introduction">
          <Link href="/" className={styles.backLink}>Back to NIVEDGE</Link>
          <p className={styles.eyebrow}>Secure workspace access</p>
          <h2 id="account-introduction">Your NIVEDGE workspace starts with one verified account.</h2>
          <p className={styles.introCopy}>
            Verify your email once, then move through a clear dashboard-led workflow for markets, research, planning and review.
          </p>

          <ol className={styles.workflow}>
            <li>
              <span className={styles.workflowIndex}>01</span>
              <div><strong>Verify your email</strong><span>We send a six-digit one-time code to the address you control.</span></div>
            </li>
            <li>
              <span className={styles.workflowIndex}>02</span>
              <div><strong>Land on your dashboard</strong><span>See account readiness, the recommended starting point and every major NIVEDGE tool.</span></div>
            </li>
            <li>
              <span className={styles.workflowIndex}>03</span>
              <div><strong>Move through one workflow</strong><span>Discover a market, verify the evidence, build a paper plan and review the outcome.</span></div>
            </li>
            <li>
              <span className={styles.workflowIndex}>04</span>
              <div><strong>Stay in control</strong><span>Account access never authorizes a broker order or enables live execution.</span></div>
            </li>
          </ol>

          <p className={styles.boundary}>
            NIVEDGE will never ask for your broker password, OTP or trading PIN on this account screen.
          </p>
        </section>

        <section className={styles.page + " " + styles.entryCard} aria-labelledby="account-title">
          <nav className={styles.authSwitch} aria-label="Account access">
            <Link href={signInHref} aria-current={!registering ? "page" : undefined}>Sign in</Link>
            {!protectedAcceptance && (
              <Link href={registerHref} aria-current={registering ? "page" : undefined}>Create account</Link>
            )}
          </nav>

          <p className={styles.stepLabel}>Email verification · dashboard access</p>
          <h1 id="account-title">{registering ? "Create your NIVEDGE account" : "Welcome back"}</h1>
          <p className={styles.entryLead}>
            {registering
              ? "Create your verified NIVEDGE account with email. After verification, you’ll continue directly to your dashboard."
              : "Enter the email linked to your NIVEDGE account. After verification, you’ll return to your requested page or dashboard."}
          </p>

          {registrationClosed ? (
            <div className={styles.availabilityCard}>
              <span className={styles.availabilityBadge}>Registration remains closed</span>
              <p>
                This protected acceptance session is limited to pre-approved existing test accounts.
                No new account can be created here while production registration remains disabled.
              </p>
              <Link className={styles.continueLink} href={signInHref}>Sign in with an approved test account</Link>
            </div>
          ) : config ? (
            <>
              {protectedAcceptance && (
                <div className={styles.availabilityCard}>
                  <span className={styles.availabilityBadge}>Protected acceptance session</span>
                  <p>
                    Only approved existing test accounts can request a code. Public registration remains disabled.
                  </p>
                </div>
              )}
              <EmailCodeForm
                intent={intent}
                challenges={config.challenges}
                returnTo={safeReturnTo}
              />
              <div className={styles.trustStack} aria-label="Account security">
                <span>Passwordless email code</span>
                <span>Cloudflare bot protection</span>
                <span>Server-managed session</span>
              </div>
              <p className={styles.help}>
                No password is stored by NIVEDGE for this flow. Your account session does not grant broker permissions or live-trading authority.
              </p>
            </>
          ) : (
            <div className={styles.availabilityCard}>
              <span className={styles.availabilityBadge}>Secure activation in progress</span>
              <p>
                Account access is not enabled on this environment yet. Markets, research and paper-planning pages remain available while the production email, identity and abuse-protection controls are finalized.
              </p>
              <Link className={styles.continueLink} href="/markets">Continue to Markets</Link>
            </div>
          )}

          <p className={styles.switchPrompt}>
            {protectedAcceptance ? (
              <>
                Protected acceptance uses existing approved test accounts only.{" "}
                {registering && <Link href={signInHref}>Sign in</Link>}
              </>
            ) : (
              <>
                {registering ? "Already have an account? " : "New to NIVEDGE? "}
                <Link href={registering ? signInHref : registerHref}>
                  {registering ? "Sign in" : "Create account"}
                </Link>
              </>
            )}
          </p>

          <div className={styles.trustLinks}>
            <Link href="/methodology">How NIVEDGE works</Link>
            <Link href="/learn/privacy">Privacy</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
