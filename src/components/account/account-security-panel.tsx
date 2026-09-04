import type { PrimaryAuthMethodDescriptor } from "@/modules/identity/auth-methods";
import type { MfaAssuranceState, TotpFactorSummary } from "@/modules/identity/totp-mfa-client";
import styles from "./account-security.module.css";

export interface AccountSecurityPanelProps {
  primaryMethods: readonly PrimaryAuthMethodDescriptor[];
  assurance: MfaAssuranceState;
  totpFactors: readonly TotpFactorSummary[];
}

export function AccountSecurityPanel({ primaryMethods, assurance, totpFactors }: AccountSecurityPanelProps) {
  return (
    <section className={styles.panel} aria-label="Account security">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>Account security</p><h3>Identity assurance and session controls</h3></div>
        <span className={styles.status}>{assurance.currentLevel ?? "unknown AAL"}</span>
      </div>
      <div className={styles.grid}>
        <div><span className={styles.label}>Primary access methods</span><strong>{primaryMethods.length}</strong><p>{primaryMethods.length ? primaryMethods.map((method) => method.label).join(", ") : "Not configured in the approved source contract."}</p></div>
        <div><span className={styles.label}>Verified TOTP factors</span><strong>{totpFactors.length}</strong><p>{totpFactors.length ? "Authenticator factors are enrolled." : "No verified TOTP factor is represented in this view."}</p></div>
        <div><span className={styles.label}>Current assurance</span><strong>{assurance.currentLevel ?? "N/A"}</strong><p>AAL2 indicates a conventional login plus a second factor. Sensitive Nivedge actions still apply resource authorization and freshness rules.</p></div>
        <div><span className={styles.label}>Next assurance</span><strong>{assurance.nextLevel ?? "N/A"}</strong><p>If AAL can be increased, the product should route to step-up rather than treating the session as unauthorized by default.</p></div>
      </div>
      <div className={styles.sessionControls}>
        <p className={styles.eyebrow}>Session revocation scopes</p>
        <ul><li><strong>Current session</strong> — local scope.</li><li><strong>Other sessions</strong> — revoke all sessions except this one.</li><li><strong>All sessions</strong> — global scope.</li></ul>
        <p>Actual revocation actions require an authenticated account-security surface and explicit user confirmation.</p>
      </div>
    </section>
  );
}
