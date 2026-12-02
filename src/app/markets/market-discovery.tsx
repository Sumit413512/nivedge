"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { OptionsUnderlying, OptionsWorkspaceReadModel } from "@/modules/options/option-chain-read-model";
import { selectOptionsWorkspaceUnderlying } from "@/modules/options/workspace-selection";
import { instrumentHref, readUnderlying, type OptionSide } from "@/modules/options/instrument-context";
import { InstrumentContextBar } from "@/components/instrument-context-bar";
import {
  decodeBrowserMarketMonitoringState,
  decodeLegacyIndexWatchlist,
  emptyBrowserMarketMonitoringState,
  legacyMarketWatchlistStorageKey,
  marketMonitoringStorageKey,
  serializeBrowserMarketMonitoringState,
  withWatchInstrument
} from "@/modules/watchlists/browser-market-monitoring";

const names: Record<OptionsUnderlying, string> = { NIFTY: "Nifty 50", BANKNIFTY: "Nifty Bank", FINNIFTY: "Nifty Financial Services" };

export function MarketDiscovery({ model, symbol, expiry, strike, optionSide }: { model: OptionsWorkspaceReadModel; symbol: OptionsUnderlying; expiry?: string; strike?: number; optionSide?: OptionSide }) {
  const [query, setQuery] = useState("");
  const [watchOnly, setWatchOnly] = useState(false);
  const [saved, setSaved] = useState<OptionsUnderlying[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const firstResult = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    function indicesFromState(raw: string | null): OptionsUnderlying[] {
      if (!raw) return [];
      try {
        return decodeBrowserMarketMonitoringState(JSON.parse(raw)).instruments
          .map(item => readUnderlying(item))
          .filter((item): item is OptionsUnderlying => item !== undefined);
      } catch {
        return [];
      }
    }

    try {
      const existingRaw = localStorage.getItem(marketMonitoringStorageKey);
      let existing = existingRaw
        ? decodeBrowserMarketMonitoringState(JSON.parse(existingRaw))
        : emptyBrowserMarketMonitoringState();

      if (!existing.instruments.length) {
        const legacyRaw = sessionStorage.getItem(legacyMarketWatchlistStorageKey);
        const legacy = legacyRaw
          ? decodeLegacyIndexWatchlist(JSON.parse(legacyRaw))
          : [];
        for (const instrument of legacy) {
          existing = withWatchInstrument(existing, instrument, true);
        }
        if (legacy.length) {
          localStorage.setItem(
            marketMonitoringStorageKey,
            serializeBrowserMarketMonitoringState(existing)
          );
        }
      }

      setSaved(
        existing.instruments
          .map(item => readUnderlying(item))
          .filter((item): item is OptionsUnderlying => item !== undefined)
      );
      setStorageError(false);
    } catch {
      setStorageError(true);
    }

    function onStorage(event: StorageEvent) {
      if (event.key !== marketMonitoringStorageKey) return;
      setSaved(indicesFromState(event.newValue));
    }

    window.addEventListener("storage", onStorage);
    setReady(true);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const {snapshot, marketDataConnected} = selectOptionsWorkspaceUnderlying(model, symbol);
  const normalized = query.trim().replace(/\s+/g, "").toLowerCase();
  const options = model.supportedUnderlyings.filter(item =>
    (!watchOnly || saved.includes(item)) && `${item} ${names[item]}`.replace(/\s+/g, "").toLowerCase().includes(normalized));
  const isSaved = saved.includes(symbol);

  function toggleSaved() {
    const watched = !isSaved;
    try {
      const raw = localStorage.getItem(marketMonitoringStorageKey);
      let current = emptyBrowserMarketMonitoringState();
      if (raw) {
        try {
          current = decodeBrowserMarketMonitoringState(JSON.parse(raw));
        } catch {
          current = emptyBrowserMarketMonitoringState();
        }
      }
      const nextState = withWatchInstrument(current, symbol, watched);
      localStorage.setItem(
        marketMonitoringStorageKey,
        serializeBrowserMarketMonitoringState(nextState)
      );
      setSaved(
        nextState.instruments
          .map(item => readUnderlying(item))
          .filter((item): item is OptionsUnderlying => item !== undefined)
      );
      setStorageError(false);
    } catch {
      setSaved(current =>
        watched
          ? [...new Set([...current, symbol])]
          : current.filter(item => item !== symbol)
      );
      setStorageError(true);
    }
  }

  return (
    <>
    <InstrumentContextBar symbol={symbol} expiry={expiry} strike={strike} optionSide={optionSide} current="markets" />
    <div className="market-desk-grid">
      <section className="market-focus" aria-labelledby="instrument-title">
        <header className="market-focus-header">
          <div className="market-symbol" aria-hidden="true">{names[symbol].split(" ").map(word => word[0]).slice(0, 2).join("")}</div>
          <div>
            <p>{names[symbol]}</p>
            <h2 id="instrument-title">{symbol}</h2>
          </div>
          <button className="market-bookmark" type="button" disabled={!ready} onClick={toggleSaved}>
            {isSaved ? "Remove from watchlist" : "Add to watchlist"}
          </button>
        </header>
        <div className="market-data-strip">
          <span className="market-data-status">{marketDataConnected ? "Option chain data available" : "Market data unavailable"}</span>
          <dl>
            <div><dt>Spot</dt><dd>{snapshot.underlyingPrice === null ? "Unavailable" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(snapshot.underlyingPrice)}</dd></div>
            <div><dt>Source</dt><dd>{snapshot.sourceLabel ?? "Not connected"}</dd></div>
            <div><dt>As of</dt><dd>{snapshot.asOf ?? "Unavailable"}</dd></div>
          </dl>
        </div>
        <nav className="market-workflows" aria-label="Selected instrument actions">
          <Link className="market-workflow-primary" href={instrumentHref("/options", symbol, expiry ?? snapshot.expiry ?? undefined, "", strike, optionSide)}>
            <strong>Open Option Chain</strong><span>Compare calls, strikes and puts</span>
          </Link>
          <Link href={instrumentHref("/trader", symbol, expiry ?? snapshot.expiry ?? undefined, "#paper-trade", strike, optionSide)}>
            <strong>Plan a Paper Trade</strong><span>Check entry, costs and risk</span>
          </Link>
          <Link href={instrumentHref("/trader", symbol, expiry, "", strike, optionSide)}>
            <strong>Open Chart Workspace</strong><span>Inspect the instrument and its data status</span>
          </Link>
          <Link href={instrumentHref("/research", symbol, expiry, "", strike, optionSide)}>
            <strong>Review Research</strong><span>Check eligible evidence and limitations</span>
          </Link>
        </nav>
      </section>

      <section className="market-index terminal-panel" aria-labelledby="instruments-title" onKeyDown={event => {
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
        <p className="terminal-note">
          {storageError ? "Watchlist storage unavailable. Changes apply to this page." : "Watchlist is saved in this browser and shared across NIVEDGE tabs."}
          {" "}<Link href="/watchlist">Open Watchlist &amp; Alerts</Link>
        </p>
      </section>
    </div>
    </>
  );
}
