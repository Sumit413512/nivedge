import Image from "next/image";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <div className="footer-wordmark">
            <Image className="brand-mark" src="/nivedge-mark.png" alt="" width={27} height={27} unoptimized />
            <strong>NIVEDGE</strong>
          </div>
          <p>Research the market. Test the risk. Keep the evidence.</p>
        </div>
        <div className="footer-links" aria-label="Footer navigation">
          <Link href="/verification">How We Check</Link>
          <Link href="/methodology">How It Works</Link>
          <Link href="/security">Account Safety</Link>
          <Link href="/learn">Trading Guides</Link>
          <Link href="/learn/privacy">Learning Pages Privacy</Link>
          <Link href="/brokers">Broker Availability</Link>
        </div>
        <p className="footer-note">
          You can plan paper trades now. Saved Paper Trades history and live broker features remain gated until secure storage, supported provider connections and release checks are ready. Additional global markets also require licensed data and provider access.
        </p>
      </div>
    </footer>
  );
}
