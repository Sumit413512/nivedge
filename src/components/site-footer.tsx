import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <strong>NIVEDGE</strong>
          <p>Plan trades. Check risk. Stay in control.</p>
        </div>
        <div className="footer-links" aria-label="Footer navigation">
          <Link href="/verification">How We Check</Link>
          <Link href="/methodology">How It Works</Link>
          <Link href="/security">Account Safety</Link>
        </div>
        <p className="footer-note">
          Paper trading is available now. Live broker features will be enabled only after supported broker connections and safety checks are ready.
        </p>
      </div>
    </footer>
  );
}
