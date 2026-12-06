import Image from "next/image";
import Link from "next/link";
import { publicMarketBoundary } from "@/modules/market-data/public-market-boundary";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <div className="footer-wordmark">
            <Image
              className="brand-logo brand-logo-footer"
              src="/nivedge-logo.jpg"
              alt="NIVEDGE"
              width={176}
              height={44}
              unoptimized
            />
          </div>
          <p>Research the market. Test the risk. Keep the evidence.</p>
        </div>
        <div className="footer-links" aria-label="Footer navigation">
          <Link href="/verification">How We Check</Link>
          <Link href="/methodology">How It Works</Link>
          <Link href="/security">Account Safety</Link>
          <Link href="/learn">Trading Guides</Link>
          <Link href="/watchlist">Watchlist &amp; Alerts</Link>
          <Link href="/learn/privacy">Learning Pages Privacy</Link>
          <Link href="/brokers">Broker Availability</Link>
        </div>
        <p className="footer-note">{publicMarketBoundary.footerSummary}</p>
      </div>
    </footer>
  );
}
