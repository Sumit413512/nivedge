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
        <nav className="account-nav" aria-label="Account">
          <Link href="/sign-in" prefetch={false}>Sign in</Link>
          <Link href="/register" prefetch={false} className="register-link">Register</Link>
        </nav>
      </div>
    </header>
  );
}
