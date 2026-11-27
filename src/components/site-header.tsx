"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  ["Trade", "/trader"],
  ["Paper Trades", "/paper-trades"],
  ["Options", "/options"],
  ["Brokers", "/brokers"],
  ["Experts", "/experts"],
  ["Learn", "/methodology"]
] as const;

export function SiteHeader() {
  const path = usePathname();
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="wordmark" href="/" aria-label="NIVEDGE home">
          <Image className="brand-mark" src="/nivedge-mark.png" alt="" width={33} height={33} loading="eager" unoptimized />
          NIVEDGE
        </Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navItems.map(([label, href]) => (
            <Link key={href} href={href} aria-current={path === href || path?.startsWith(href + "/") ? "page" : undefined}>{label}</Link>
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
