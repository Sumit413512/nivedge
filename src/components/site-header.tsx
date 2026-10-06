import Link from "next/link";

const navItems = [
  ["Trade", "/trader"],
  ["Paper Trades", "/paper-trades"],
  ["Options", "/options"],
  ["Brokers", "/brokers"],
  ["Experts", "/experts"],
  ["Learn", "/methodology"]
] as const;

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="wordmark" href="/" aria-label="NIVEDGE home">
          NIVEDGE
        </Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navItems.map(([label, href]) => (
            <Link key={href} href={href}>{label}</Link>
          ))}
        </nav>
        <span className="build-mark">Paper trading · India</span>
      </div>
    </header>
  );
}
