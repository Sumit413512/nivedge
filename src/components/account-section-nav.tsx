import Link from "next/link";
import styles from "./account-section-nav.module.css";

export type AccountSection = "dashboard" | "preferences" | "security";

export function AccountSectionNav({
  current,
  extended
}: {
  readonly current: AccountSection;
  readonly extended: boolean;
}) {
  return (
    <nav className={styles.nav} aria-label="Account workspace">
      <div className={styles.identity}>
        <span>Account workspace</span>
        <strong>Dashboard → settings → security</strong>
      </div>
      <div className={styles.links}>
        <Link href="/dashboard" aria-current={current === "dashboard" ? "page" : undefined}>
          <span>01</span><strong>Dashboard</strong>
        </Link>
        {extended ? (
          <Link href="/account/preferences" aria-current={current === "preferences" ? "page" : undefined}>
            <span>02</span><strong>Preferences</strong>
          </Link>
        ) : null}
        {extended ? (
          <Link href="/account/security" aria-current={current === "security" ? "page" : undefined}>
            <span>03</span><strong>Login &amp; devices</strong>
          </Link>
        ) : null}
        <Link href="/security">
          <span>Trust</span><strong>Safety &amp; boundaries</strong>
        </Link>
      </div>
    </nav>
  );
}
