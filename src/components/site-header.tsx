"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GlobalCommand } from "@/components/global-command";

const navItems = [
  ["Markets", "/markets"],
  ["Options", "/options"],
  ["Research", "/research"],
  ["Trader", "/trader"],
  ["Paper Trades", "/paper-trades"]
] as const;

export function SiteHeader({
  customerAuthEnabled,
  customerRegistrationEnabled,
}: {
  customerAuthEnabled: boolean;
  customerRegistrationEnabled: boolean;
}) {
  const path = usePathname();
  const authReturnTo = path && path !== "/" && !path.startsWith("/sign-in") && !path.startsWith("/register")
    ? path
    : null;
  const authSuffix = authReturnTo ? `?next=${encodeURIComponent(authReturnTo)}` : "";
  const [signedIn, setSignedIn] = useState(false);
  const isolatedProductRehearsal =
    process.env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal";

  useEffect(() => {
    if (!customerAuthEnabled || isolatedProductRehearsal) return;
    const controller = new AbortController();
    fetch("/api/account/session", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal
    })
      .then((response) => response.ok ? response.json() : null)
      .then((state: { authenticated?: boolean } | null) => {
        if (state) setSignedIn(state.authenticated === true);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setSignedIn(false);
        }
      });
    return () => controller.abort();
  }, [customerAuthEnabled, isolatedProductRehearsal, path]);

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="wordmark" href="/" aria-label="NIVEDGE home">
          <Image
            className="brand-logo brand-logo-header"
            src="/nivedge-logo.jpg"
            alt=""
            width={192}
            height={48}
            loading="eager"
            unoptimized
          />
        </Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navItems.map(([label, href]) => (
            <Link key={href} href={href} aria-current={path === href || path?.startsWith(href + "/") ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <GlobalCommand />
        <nav className="account-nav" aria-label="Account">
          {signedIn ? (
            <Link href="/dashboard" prefetch={false} className="register-link">Dashboard</Link>
          ) : (
            <>
              <Link href={`/sign-in${authSuffix}`} prefetch={false}>Sign in</Link>
              {customerRegistrationEnabled && (
                <Link href={`/register${authSuffix}`} prefetch={false} className="auth-register-link">Create account</Link>
              )}
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
