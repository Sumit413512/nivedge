"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GlobalCommand } from "@/components/global-command";

const navItems = [
  ["Markets", "/markets"],
  ["Options", "/options"],
  ["Paper Trades", "/paper-trades"],
  ["Research", "/research"]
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
        <GlobalCommand />
        <nav className="account-nav" aria-label="Account">
          <Link href="/sign-in" prefetch={false}>Sign in</Link>
          <Link href="/register" prefetch={false} className="auth-register-link">Register</Link>
          <Link href="/account" prefetch={false} className="register-link">Account</Link>
        </nav>
      </div>
    </header>
  );
}
