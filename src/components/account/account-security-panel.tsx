import type { PrimaryAuthMethodDescriptor } from "@/modules/identity/auth-methods";
import type { MfaAssuranceState, TotpFactorSummary } from "@/modules/identity/totp-mfa-client";
import styles from "./account-security.module.css";

export interface AccountSecurityPanelProps {
  primaryMethods: readonly PrimaryAuthMethodDescriptor[];
  assurance: MfaAssuranceState;
  totpFactors: readonly TotpFactorSummary[];
}

function securityLevelLabel(level: string | null | undefined): string {
  if (level === "aal2") return "2-step verification";
  if (level === "aal1") return "Standard login";
  return "Not available";
}

export function AccountSecurityPanel({ primaryMethods, assurance, totpFactors }: AccountSecurityPanelProps) {
  return (
    <section className={styles.panel} aria-label="Account safety">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>Account safety</p><h3>Login and device security</h3></div>
        <span className={styles.status}>{securityLevelLabel(assurance.currentLevel)}</span>
      </div>
      <div className={styles.grid}>
        <div><span className={styles.label}>Sign-in methods</span><strong>{primaryMethods.length}</strong><p>{primaryMethods.length ? primaryMethods.map((method) => method.label).join(", ") : "No sign-in method is available yet."}</p></div>
        <div><span className={styles.label}>Authenticator apps</span><strong>{totpFactors.length}</strong><p>{totpFactors.length ? "Authenticator app is set up." : "No authenticator app is set up."}</p></div>
        <div><span className={styles.label}>Current security</span><strong>{securityLevelLabel(assurance.currentLevel)}</strong><p>Important account and trading actions can require an extra security check.</p></div>
        <div><span className={styles.label}>Available security</span><strong>{securityLevelLabel(assurance.nextLevel)}</strong><p>If more security is available, NIVEDGE can ask you to verify again before a sensitive action.</p></div>
      </div>
      <div className={styles.sessionControls}>
        <p className={styles.eyebrow}>Signed-in sessions</p>
        <ul>
          <li><strong>This device</strong> — sign out this session.</li>
          <li><strong>Other devices</strong> — keep this device signed in and sign out the others.</li>
          <li><strong>All devices</strong> — sign out everywhere.</li>
        </ul>
        <p>Signing out devices always requires your confirmation.</p>
      </div>
    </section>
  );
}
