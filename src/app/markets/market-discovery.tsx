"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { OptionsUnderlying, OptionsWorkspaceReadModel } from "@/modules/options/option-chain-read-model";
import { selectOptionsWorkspaceUnderlying } from "@/modules/options/workspace-selection";
import { instrumentHref, readUnderlying } from "@/modules/options/instrument-context";

const names: Record<OptionsUnderlying, string> = { NIFTY: "Nifty 50", BANKNIFTY: "Nifty Bank", FINNIFTY: "Nifty Financial Services" };
const storageKey = "nivedge.market-watchlist.v1";

export function MarketDiscovery({ model, symbol }: { model: OptionsWorkspaceReadModel; symbol: OptionsUnderlying }) {
  const [query, setQuery] = useState("");
  const [watchOnly, setWatchOnly] = useState(false);
  const [saved, setSaved] = useState<OptionsUnderlying[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const firstResult = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    try {
      const value: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(value)) {
        const instruments = value.map(item => typeof item === "string" ? readUnderlying(item) : undefined)
          .filter((item): item is OptionsUnderlying => item !== undefined);
        setSaved([...new Set(instruments)]);
      }
    } catch { setStorageError(true); }
    setReady(true);
  }, []);

  const {snapshot, marketDataConnected} = selectOptionsWorkspaceUnderlying(model, symbol);
  const normalized = query.trim().replace(/\s+/g, "").toLowerCase();
  const options = model.supportedUnderlyings.filter(item =>
    (!watchOnly || saved.includes(item)) && `${item} ${names[item]}`.replace(/\s+/g, "").toLowerCase().includes(normalized));
  const isSaved = saved.includes(symbol);

  function toggleSaved() {
    const next = isSaved ? saved.filter(item => item !== symbol) : [...saved, symbol];
    setSaved(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); setStorageError(false); }
    catch { setStorageError(true); }
  }

  return (
    <div className="terminal-grid">
      <section className="terminal-panel" aria-labelledby="instruments-title" onKeyDown={event => {
        if (event.key === "Escape") { setQuery(""); search.current?.focus(); }
      }}>
        <h2 id="instruments-title">Instruments</h2>
        <label className="terminal-search">
          Search by name or symbol
          <input ref={search} type="search" value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "ArrowDown" && firstResult.current) { event.preventDefault(); firstResult.current.focus(); } }} />
        </label>
        <div className="terminal-filters" role="group" aria-label="Instrument list">
          <button type="button" aria-pressed={!watchOnly} onClick={() => setWatchOnly(false)}>Indian indices</button>
          <button type="button" aria-pressed={watchOnly} onClick={() => setWatchOnly(true)}>Watchlist ({saved.length})</button>
        </div>
        <ul className="terminal-instruments">
          {options.map((item, index) => (
            <li key={item}><Link ref={index === 0 ? firstResult : undefined} scroll={false} href={instrumentHref("/markets", item)}
              aria-current={item === symbol ? "true" : undefined}><strong>{item}</strong><span>{names[item]}</span></Link></li>
          ))}
        </ul>
        {options.length === 0 && <p role="status">{watchOnly && !normalized ? "Your watchlist is empty." : "No matching instruments."}</p>}
        <p className="terminal-note">{storageError ? "Watchlist storage unavailable. Changes apply to this page." : "Watchlist is saved for this browser tab session."}</p>
      </section>
      <section className="terminal-panel terminal-instrument" aria-labelledby="instrument-title">
        <p className="kicker">{names[symbol]}</p>
        <h2 id="instrument-title">{symbol}</h2>
        <p>{marketDataConnected ? "Option chain data available" : "Market data unavailable"}</p>
        <dl>
          <div><dt>Spot</dt><dd>{snapshot.underlyingPrice === null ? "Unavailable" : new Intl.NumberFormat("en-IN", {maximumFractionDigits: 2}).format(snapshot.underlyingPrice)}</dd></div>
          <div><dt>Source</dt><dd>{snapshot.sourceLabel ?? "Not connected"}</dd></div>
          <div><dt>As of</dt><dd>{snapshot.asOf ?? "Unavailable"}</dd></div>
        </dl>
        <div className="terminal-actions">
          <Link className="primary-link" href={instrumentHref("/options", symbol, snapshot.expiry ?? undefined)}>Open Option Chain</Link>
          <Link className="text-link" href={instrumentHref("/trader", symbol)}>Open Chart Workspace</Link>
          <button type="button" disabled={!ready} onClick={toggleSaved}>{isSaved ? "Remove from watchlist" : "Add to watchlist"}</button>
        </div>
        <p className="terminal-note">Coverage is currently limited to the three Indian indices listed here.</p>
      </section>
    </div>
  );
}
