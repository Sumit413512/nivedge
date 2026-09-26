import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <strong>Nivedge</strong>
          <p>Research, risk and execution context kept distinct.</p>
        </div>
        <div className="footer-links" aria-label="Footer navigation">
          <Link href="/verification">Verification</Link>
          <Link href="/methodology">Methodology</Link>
          <Link href="/security">Security</Link>
        </div>
        <p className="footer-note">Product preview. Regulatory operating structure, production broker integrations and official brand identity are still under controlled review.</p>
      </div>
    </footer>
  );
}
