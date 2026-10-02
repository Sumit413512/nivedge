import Link from "next/link";

const navItems = [
  ["Trader", "/trader"],
  ["Experts", "/experts"],
  ["Opportunities", "/opportunities"],
  ["Verification", "/verification"],
  ["Methodology", "/methodology"],
  ["Security", "/security"]
] as const;

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="wordmark" href="/" aria-label="Nivedge home">Nivedge</Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navItems.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <span className="build-mark">India-first · Product preview</span>
      </div>
    </header>
  );
}
