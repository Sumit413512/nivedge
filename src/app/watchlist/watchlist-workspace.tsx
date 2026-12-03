"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  decodeBrowserMarketMonitoringState,
  decodeLegacyIndexWatchlist,
  emptyBrowserMarketMonitoringState,
  evaluatePriceAlert,
  legacyMarketWatchlistStorageKey,
  marketMonitoringStorageKey,
  maxBrowserPriceAlerts,
  readPriceAlertTarget,
  readWatchInstrumentKey,
  serializeBrowserMarketMonitoringState,
  watchInstrumentCatalog,
  withPriceAlert,
  withWatchInstrument,
  withoutPriceAlert,
  type BrowserMarketMonitoringState,
  type BrowserPriceAlert,
  type PriceAlertDirection,
  type WatchInstrumentKey
} from "@/modules/watchlists/browser-market-monitoring";
import styles from "./watchlist-workspace.module.css";

export interface MarketMonitoringSnapshot {
  readonly key: WatchInstrumentKey;
  readonly currentPrice: number | null;
  readonly source: string | null;
  readonly asOf: string | null;
  readonly status: "available" | "unavailable" | "gated";
  readonly href: string;
}

function money(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 5 : 2
  }).format(value);
}

function indexNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2
  }).format(value);
}

function displayPrice(key: WatchInstrumentKey, value: number | null): string {
  return key.startsWith("crypto:") ? money(value) : indexNumber(value);
}

function timestamp(value: string | null): string {
  if (!value) return "Unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata"
  }).format(parsed);
}

function readStoredBrowserState(): BrowserMarketMonitoringState {
  try {
    const raw = localStorage.getItem(marketMonitoringStorageKey);
    return raw
      ? decodeBrowserMarketMonitoringState(JSON.parse(raw))
      : emptyBrowserMarketMonitoringState();
  } catch {
    return emptyBrowserMarketMonitoringState();
  }
}

function loadBrowserState(): BrowserMarketMonitoringState {
  let state = readStoredBrowserState();

  if (!state.instruments.length) {
    try {
      const legacyRaw = sessionStorage.getItem(legacyMarketWatchlistStorageKey);
      const migrated = legacyRaw
        ? decodeLegacyIndexWatchlist(JSON.parse(legacyRaw))
        : [];
      for (const instrument of migrated) {
        state = withWatchInstrument(state, instrument, true);
      }
      if (migrated.length) {
        localStorage.setItem(
          marketMonitoringStorageKey,
          serializeBrowserMarketMonitoringState(state)
        );
      }
    } catch {
      // Legacy/session storage is best-effort. Current browser state stays usable.
    }
  }

  return state;
}

export function WatchlistWorkspace({
  snapshots
}: {
  readonly snapshots: readonly MarketMonitoringSnapshot[];
}) {
  const router = useRouter();
  const [state, setState] = useState<BrowserMarketMonitoringState>(
    emptyBrowserMarketMonitoringState
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [selectedKey, setSelectedKey] = useState<WatchInstrumentKey>("NIFTY");
  const [direction, setDirection] = useState<PriceAlertDirection>("above");
  const [target, setTarget] = useState("");
  const [formStatus, setFormStatus] = useState<string | null>(null);

  const snapshotByKey = useMemo(
    () => new Map(snapshots.map((snapshot) => [snapshot.key, snapshot] as const)),
    [snapshots]
  );

  useEffect(() => {
    const initial = loadBrowserState();
    setState(initial);
    setStorageError(false);
    setReady(true);

    function onStorage(event: StorageEvent) {
      if (event.key !== marketMonitoringStorageKey) return;
      try {
        setState(
          event.newValue
            ? decodeBrowserMarketMonitoringState(JSON.parse(event.newValue))
            : emptyBrowserMarketMonitoringState()
        );
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function persist(next: BrowserMarketMonitoringState) {
    setState(next);
    try {
      localStorage.setItem(
        marketMonitoringStorageKey,
        serializeBrowserMarketMonitoringState(next)
      );
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function toggleWatch(key: WatchInstrumentKey) {
    persist(withWatchInstrument(state, key, !state.instruments.includes(key)));
  }

  function createAlert() {
    const normalizedKey = readWatchInstrumentKey(selectedKey);
    const targetValue = readPriceAlertTarget(Number(target));
    if (!normalizedKey || targetValue === null) {
      setFormStatus("Enter a target above zero and no greater than 1 trillion.");
      return;
    }
    if (state.alerts.length >= maxBrowserPriceAlerts) {
      setFormStatus(`Remove an alert before adding another. This browser can save ${maxBrowserPriceAlerts} alerts.`);
      return;
    }

    const alert: BrowserPriceAlert = {
      id: crypto.randomUUID(),
      instrumentKey: normalizedKey,
      direction,
      target: targetValue,
      enabled: true,
      createdAt: new Date().toISOString()
    };

    persist(withPriceAlert(state, alert));
    setTarget("");
    setFormStatus("Alert saved in this browser.");
  }

  function toggleAlert(alert: BrowserPriceAlert) {
    persist(withPriceAlert(state, { ...alert, enabled: !alert.enabled }));
  }

  const watched = state.instruments
    .map((key) => {
      const catalog = watchInstrumentCatalog.find((item) => item.key === key);
      const snapshot = snapshotByKey.get(key);
      return catalog && snapshot ? { catalog, snapshot } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>NIVEDGE · Monitoring workspace</p>
          <h1>Watch the markets you care about. Define the level that matters.</h1>
          <p>
            Save an instrument watchlist in this browser and create simple price-level
            alerts. Current values are evaluated when this workspace loads or refreshes;
            NIVEDGE does not claim background monitoring or notification delivery yet.
          </p>
        </div>
        <button type="button" onClick={() => router.refresh()}>
          Refresh market snapshots
        </button>
      </header>

      <section className={styles.boundary} aria-label="Monitoring boundary">
        <strong>BROWSER-SAVED · FOREGROUND EVALUATION</strong>
        <p>
          This browser stores your watchlist and alert definitions. “Level met” means the
          latest snapshot satisfies the selected condition. Checks run when you open the
          workspace or refresh market snapshots.
        </p>
      </section>

      <section className={styles.catalogSection} aria-labelledby="catalog-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Instrument catalogue</p>
            <h2 id="catalog-title">Choose what to watch</h2>
          </div>
          <span>{state.instruments.length} watched</span>
        </div>
        <div className={styles.catalogGrid}>
          {watchInstrumentCatalog.map((instrument) => {
            const saved = state.instruments.includes(instrument.key);
            const snapshot = snapshotByKey.get(instrument.key);
            return (
              <article key={instrument.key}>
                <div>
                  <span>{instrument.segment}</span>
                  <h3>{instrument.symbol}</h3>
                  <p>{instrument.label}</p>
                </div>
                <div className={styles.catalogPrice}>
                  <strong>{displayPrice(instrument.key, snapshot?.currentPrice ?? null)}</strong>
                  <small>{snapshot?.source ?? (snapshot?.status === "gated" ? "Provider-gated" : "Unavailable")}</small>
                </div>
                <button
                  type="button"
                  disabled={!ready}
                  aria-pressed={saved}
                  onClick={() => toggleWatch(instrument.key)}
                >
                  {saved ? "Remove" : "Watch"}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.workspaceGrid}>
        <section className={styles.watchPanel} aria-labelledby="saved-markets-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Watchlist</p>
              <h2 id="saved-markets-title">Saved markets</h2>
            </div>
          </div>
          {watched.length ? (
            <ul className={styles.watchedList}>
              {watched.map(({ catalog, snapshot }) => (
                <li key={catalog.key}>
                  <div>
                    <span>{catalog.segment}</span>
                    <strong>{catalog.symbol}</strong>
                    <small>{catalog.label}</small>
                  </div>
                  <div>
                    <strong>{displayPrice(catalog.key, snapshot.currentPrice)}</strong>
                    <small>{snapshot.source ?? "Unavailable"} · {timestamp(snapshot.asOf)}</small>
                  </div>
                  <Link href={snapshot.href}>Open market →</Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              <strong>Your watchlist is empty.</strong>
              <p>Add instruments above. Saved items remain in this browser after you close the tab.</p>
            </div>
          )}
        </section>

        <aside className={styles.alertBuilder} aria-labelledby="alert-builder-title">
          <p className={styles.eyebrow}>Price level</p>
          <h2 id="alert-builder-title">Create an alert</h2>
          <label>
            <span>Instrument</span>
            <select
              value={selectedKey}
              onChange={(event) => {
                const key = readWatchInstrumentKey(event.target.value);
                if (key) setSelectedKey(key);
              }}
            >
              {watchInstrumentCatalog.map((instrument) => (
                <option key={instrument.key} value={instrument.key}>
                  {instrument.symbol} · {instrument.segment}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Condition</span>
            <select
              value={direction}
              onChange={(event) =>
                setDirection(event.target.value === "below" ? "below" : "above")
              }
            >
              <option value="above">At or above</option>
              <option value="below">At or below</option>
            </select>
          </label>
          <label>
            <span>Target price / index level</span>
            <input
              type="number"
              inputMode="decimal"
              min="0.00001"
              step="any"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              placeholder="Enter target"
            />
          </label>
          <button type="button" disabled={!ready} onClick={createAlert}>Save alert</button>
          {formStatus ? <p role="status">{formStatus}</p> : null}
        </aside>
      </section>

      <section className={styles.alertSection} aria-labelledby="alerts-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Alert definitions</p>
            <h2 id="alerts-title">Current checks</h2>
          </div>
          <span>{state.alerts.length} saved</span>
        </div>

        {state.alerts.length ? (
          <div className={styles.alertTable} role="table" aria-label="Saved price alerts">
            <div role="row" className={styles.alertHead}>
              <span role="columnheader">Instrument</span>
              <span role="columnheader">Condition</span>
              <span role="columnheader">Latest</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">Controls</span>
            </div>
            {state.alerts.map((alert) => {
              const catalog = watchInstrumentCatalog.find((item) => item.key === alert.instrumentKey);
              const snapshot = snapshotByKey.get(alert.instrumentKey);
              const evaluation = evaluatePriceAlert(alert, snapshot?.currentPrice);
              return (
                <div role="row" key={alert.id}>
                  <span role="cell">
                    <strong>{catalog?.symbol ?? alert.instrumentKey}</strong>
                    <small>{catalog?.segment ?? "Unknown"}</small>
                  </span>
                  <span role="cell">
                    {alert.direction === "above" ? "≥" : "≤"} {displayPrice(alert.instrumentKey, alert.target)}
                  </span>
                  <span role="cell">{displayPrice(alert.instrumentKey, snapshot?.currentPrice ?? null)}</span>
                  <span role="cell" data-alert-state={evaluation.status}>
                    {evaluation.status === "triggered"
                      ? "Level met in snapshot"
                      : evaluation.status === "waiting"
                        ? "Waiting"
                        : evaluation.status === "disabled"
                          ? "Paused"
                          : "Price unavailable"}
                  </span>
                  <span role="cell" className={styles.alertControls}>
                    <button type="button" onClick={() => toggleAlert(alert)}>
                      {alert.enabled ? "Pause" : "Enable"}
                    </button>
                    <button type="button" onClick={() => persist(withoutPriceAlert(state, alert.id))}>
                      Delete
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={styles.empty}>
            <strong>No price alerts saved.</strong>
            <p>Create a level above. Alerts are checked only against snapshots loaded into this workspace.</p>
          </div>
        )}
      </section>

      {storageError ? (
        <p className={styles.storageError} role="alert">
          Browser storage is unavailable. Changes will last only until this page is closed or reloaded.
        </p>
      ) : null}
    </div>
  );
}
