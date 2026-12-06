"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { searchMarketSymbols } from "@/modules/market-data/market-symbol-search";

const destinations = [
  { label: "Markets", detail: "Discover supported instruments", href: "/markets", group: "Terminal" },
  { label: "Market Overview", detail: "Compare live, reference and gated market sources", href: "/markets/overview", group: "Terminal" },
  { label: "Equities", detail: "Open NSE/BSE daily and weekly swing charts", href: "/markets/equities", group: "Terminal" },
  { label: "Crypto", detail: "View Kraken spot context and TradingView charts", href: "/markets/crypto", group: "Terminal" },
  { label: "Forex", detail: "Open pair references, pip conventions and paper risk", href: "/markets/fx", group: "Terminal" },
  { label: "Options", detail: "Inspect supported option chains", href: "/options", group: "Terminal" },
  { label: "Strategy Lab", detail: "Build manual multi-leg option payoff structures", href: "/strategies", group: "Terminal" },
  { label: "Watchlist & Alerts", detail: "Save browser watchlists and check price levels", href: "/watchlist", group: "Terminal" },
  { label: "Paper Trades", detail: "Review simulated plans and outcomes", href: "/paper-trades", group: "Terminal" },
  { label: "Research", detail: "Compare eligible published evidence", href: "/research", group: "Evidence" },
  { label: "Trade Ideas", detail: "Browse verified published setups", href: "/opportunities", group: "Evidence" },
  { label: "Experts", detail: "Inspect eligible research contributors", href: "/experts", group: "Evidence" },
  { label: "Brokers", detail: "Check provider availability", href: "/brokers", group: "Account" },
  { label: "Account", detail: "Manage access and security", href: "/account", group: "Account" },
  { label: "Learn", detail: "Open trading and risk guides", href: "/learn", group: "Support" },
  { label: "Verification", detail: "See how Nivedge checks records", href: "/verification", group: "Support" }
] as const;

export function GlobalCommand() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.matches("input, textarea, select, [contenteditable='true']");
      if (event.key === "/" && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const normalized = query.trim().toLowerCase();
  const matches = destinations.filter((item) =>
    `${item.label} ${item.detail} ${item.group}`.toLowerCase().includes(normalized)
  );
  const instrumentMatches = searchMarketSymbols(query);

  return (
    <>
      <button
        ref={triggerRef}
        className="command-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">⌕</span>
        <span>Find</span>
        <kbd>/</kbd>
      </button>
      {open && (
        <div className="command-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}>
          <section className="command-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="command-search-row">
              <span aria-hidden="true">⌕</span>
              <label className="sr-only" htmlFor={`${titleId}-input`} id={titleId}>Find a Nivedge destination</label>
              <input
                ref={inputRef}
                id={`${titleId}-input`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tools, symbols, or pairs…"
                autoComplete="off"
                autoFocus
              />
              <button type="button" onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}>Esc</button>
            </div>
            <div className="command-results" aria-live="polite">
              {instrumentMatches.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  data-market-symbol={item.symbol}
                  onClick={() => setOpen(false)}
                >
                  <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                  <em>{item.group}</em>
                </Link>
              ))}
              {matches.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                  <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                  <em>{item.group}</em>
                </Link>
              ))}
              {instrumentMatches.length === 0 && matches.length === 0 ? (
                <p>No matching Nivedge destination or reviewed instrument.</p>
              ) : null}
            </div>
            <p className="command-foot">Type a tool, symbol, or pair · Escape to return</p>
          </section>
        </div>
      )}
    </>
  );
}
