import Link from "next/link";
import type { Metadata } from "next";
import styles from "../learn.module.css";

export const metadata: Metadata = { title: "Learning Pages Privacy and Advertising" };

export default function LearningPrivacyPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <Link href="/learn">All trading guides</Link>
        <h1>Privacy and advertising on NIVEDGE Learn</h1>
        <p>You can read the public guides without signing in or entering a trade or account details.</p>
      </header>
      <article className={styles.article}>
        <section>
          <h2>Site delivery</h2>
          <p>Hosting infrastructure may process your IP address, requested page, and browser information to deliver and protect the site.</p>
        </section>
        <section>
          <h2>Advertising status</h2>
          <p>These guides currently load without advertising scripts. A public publisher record, when present, identifies the account authorized to sell ad inventory for the site.</p>
        </section>
      </article>
    </main>
  );
}
