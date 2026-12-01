import Link from "next/link";
import { AccountSecurityManager } from "@/components/account/account-security-manager";
import { getSupabasePublicConfig } from "@/lib/config/env";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { changeDevelopmentPassword } from "./actions";
import styles from "./security.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Development account security",
  robots: { index: false, follow: false },
};

const passwordMessages = {
  changed: "Password changed.",
  invalid: "Enter a different new password of at least 12 characters and confirm it exactly.",
  failed: "Password change could not be completed. Check your current password and try again.",
  verify: "Verify this session with your authenticator before changing your password.",
} as const;

export default async function DevelopmentSecurityPage({ searchParams }: { searchParams: Promise<{ password?: string; reauth?: string }> }) {
  const { user } = await getApprovedDevelopmentAccount();
  const { password, reauth } = await searchParams;
  const brokerReauthentication = reauth === "broker";
  const message = typeof password === "string" && Object.hasOwn(passwordMessages, password)
    ? passwordMessages[password as keyof typeof passwordMessages]
    : null;

  return (
    <main id="main-content" className={styles.page}>
      <Link href={brokerReauthentication ? "/development/brokers" : "/development"}>
        {brokerReauthentication ? "Back to broker connections" : "Back to development account"}
      </Link>
      <h1>Account security</h1>
      {message && <p role={password === "changed" ? "status" : "alert"}>{message}</p>}
      {brokerReauthentication && (
        <p role="status">Broker actions require a TOTP verification from the last 10 minutes.</p>
      )}
      <section className={styles.password} aria-labelledby="change-password">
        <h2 id="change-password">Change password</h2>
        <p>Enter your current password and choose a new one with at least 12 characters.</p>
        <form action={changeDevelopmentPassword}>
          <label>Current password
            <input name="currentPassword" type="password" autoComplete="current-password" maxLength={1024} required />
          </label>
          <label>New password
            <input name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
          </label>
          <label>Confirm new password
            <input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
          </label>
          <button type="submit">Change password</button>
        </form>
      </section>
      <AccountSecurityManager
        key={user.id}
        config={getSupabasePublicConfig()}
        primaryMethods={[{ kind: "password", label: "Development email and password" }]}
        signedOutPath="/development"
        reauthentication={brokerReauthentication ? {
          returnPath: "/development/brokers",
          purpose: "Broker connect, disconnect and portfolio refresh"
        } : undefined}
      />
    </main>
  );
}
