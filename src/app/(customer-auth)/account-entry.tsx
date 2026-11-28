import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer, type EmailCodeIntent } from "@/modules/identity/customer-auth";
import { getCustomerAuthConfig } from "@/modules/identity/customer-auth-server";
import styles from "./account.module.css";
import { EmailCodeForm } from "./email-code-form";

export async function AccountEntry({ intent }: { intent: EmailCodeIntent }) {
  const config = await getCustomerAuthConfig();
  const registering = intent === "register";
  if (config) {
    const client = await createSupabaseServerClient({ httpOnly: true });
    const { data, error } = await client.auth.getUser();
    if (!error && isVerifiedCustomer(data.user)) redirect("/account");
  }

  return (
    <main id="main-content" className={styles.entry}>
      <div className={styles.entryGrid}>
      <section className={styles.introduction} aria-labelledby="account-introduction">
        <Link href="/markets" className={styles.backLink}>Back to Markets</Link>
        <p className={styles.eyebrow}>Nivedge / Your research workspace</p>
        <h2 id="account-introduction">A considered trade<br />starts with <em>a clear plan.</em></h2>
        <p>Bring your market research, paper plans and evidence into a more deliberate trading routine.</p>
        <ul className={styles.workflow}>
          <li><strong>Find your instrument</strong><span>Start with Markets and keep the symbol in view.</span></li>
          <li><strong>Understand the risk</strong><span>Review your entry, stop, costs and assumptions.</span></li>
          <li><strong>Keep a paper record</strong><span>Save supported plans and review your journal.</span></li>
        </ul>
        <p className={styles.boundary}>Paper trading only. Signing in does not activate a live feed or authorize a broker order.</p>
      </section>
      <section className={`${styles.page} ${styles.entryCard}`} aria-labelledby="account-title">
      <p className={styles.cardLabel}>Account access</p>
      <h1 id="account-title">{registering ? "Create your NIVEDGE account" : "Sign in to NIVEDGE"}</h1>
      {config ? (
        <>
          <p>{registering ? "Verify your email to create an account." : "Enter the email you registered with."} We’ll send you a one-time code.</p>
          <EmailCodeForm intent={intent} siteKey={config.turnstileSiteKey} />
          <p className={styles.help}>No password to remember. We use your email to verify your account and Cloudflare Turnstile to protect this form.</p>
          <p>{registering ? "Already registered? " : "New to NIVEDGE? "}
            <Link href={registering ? "/sign-in" : "/register"}>{registering ? "Sign in" : "Register"}</Link>
          </p>
        </>
      ) : (
        <>
          <p className={styles.availability}>Public {registering ? "registration" : "sign-in"} is not available yet.</p>
          <p>Account access will open after email verification is ready. You can explore Markets and calculate hypothetical paper risk now.</p>
          <Link className={styles.continueLink} href="/markets">Open Markets</Link>
          <p><Link href="/learn">Browse the trading guides</Link></p>
        </>
      )}
      <div className={styles.trustLinks}><Link href="/methodology">Methodology and limitations</Link><Link href="/paper-trades">Paper Trades</Link></div>
      </section>
      </div>
    </main>
  );
}

