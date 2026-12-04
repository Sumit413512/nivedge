"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  createAccountPriceAlert,
  deleteAccountPriceAlert,
  mergeBrowserMonitoringIntoAccount,
  setAccountPriceAlertEnabled,
  setAccountWatchInstrument,
} from "./actions";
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
  type WatchInstrumentKey,
} from "@/modules/watchlists/browser-market-monitoring";
import {
  accountAllowsNotificationDelivery,
  type AccountMarketMonitoringContext,
  type AccountMarketMonitoringResult,
} from "@/modules/watchlists/account-market-monitoring";
import {
  browserAlertDeliveryStorageKey,
  decodeBrowserAlertDeliveryState,
  emptyBrowserAlertDeliveryState,
  planBrowserAlertDeliveries,
  type BrowserAlertDeliveryEvaluation,
} from "@/modules/watchlists/browser-alert-delivery";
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
    maximumFractionDigits: value < 1 ? 5 : 2,
  }).format(value);
}

function indexNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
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
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

function loadBrowserState(): BrowserMarketMonitoringState {
  let state = emptyBrowserMarketMonitoringState();

  try {
    const raw = localStorage.getItem(marketMonitoringStorageKey);
    if (raw !== null)
      return decodeBrowserMarketMonitoringState(JSON.parse(raw));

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
        serializeBrowserMarketMonitoringState(state),
      );
    }
  } catch {
    // The current tab remains usable when browser storage is unavailable.
  }

  return state;
}

export function WatchlistWorkspace({
  snapshots,
  accountMonitoring,
  initialAlertDirection = "above",
}: {
  readonly snapshots: readonly MarketMonitoringSnapshot[];
  readonly accountMonitoring: AccountMarketMonitoringContext;
  readonly initialAlertDirection?: PriceAlertDirection;
}) {
  const router = useRouter();
  const [state, setState] = useState<BrowserMarketMonitoringState>(
    emptyBrowserMarketMonitoringState,
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [browserImportState, setBrowserImportState] =
    useState<BrowserMarketMonitoringState | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");
  const [selectedKey, setSelectedKey] = useState<WatchInstrumentKey>("NIFTY");
  const [direction, setDirection] =
    useState<PriceAlertDirection>(initialAlertDirection);
  const [target, setTarget] = useState("");
  const [formStatus, setFormStatus] = useState<string | null>(null);

  const snapshotByKey = useMemo(
    () =>
      new Map(snapshots.map((snapshot) => [snapshot.key, snapshot] as const)),
    [snapshots],
  );

  const accountNotificationIntent =
    accountMonitoring.status === "ready" ||
    accountMonitoring.status === "unavailable"
      ? accountMonitoring.notificationIntent
      : null;
  const accountAllowsNotifications =
    accountAllowsNotificationDelivery(accountMonitoring);

  useEffect(() => {
    const initial = loadBrowserState();
    if (accountMonitoring.status === "ready") {
      setState(accountMonitoring.state);
      setBrowserImportState(
        (initial.instruments.length > 0 || initial.alerts.length > 0) &&
          serializeBrowserMarketMonitoringState(initial) !==
            serializeBrowserMarketMonitoringState(accountMonitoring.state)
          ? initial
          : null,
      );
    } else {
      setState(initial);
    }
    setStorageError(false);
    setReady(true);

    function onStorage(event: StorageEvent) {
      if (accountMonitoring.status === "ready") return;
      if (event.key !== marketMonitoringStorageKey) return;
      try {
        setState(
          event.newValue
            ? decodeBrowserMarketMonitoringState(JSON.parse(event.newValue))
            : emptyBrowserMarketMonitoringState(),
        );
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [accountMonitoring]);

  useEffect(() => {
    setNotificationPermission(
      typeof Notification === "undefined"
        ? "unsupported"
        : Notification.permission,
    );
  }, []);

  useEffect(() => {
    if (!ready) return;
    const evaluations: BrowserAlertDeliveryEvaluation[] = state.alerts.map(
      (alert) => ({
        alertId: alert.id,
        instrumentKey: alert.instrumentKey,
        evaluation: evaluatePriceAlert(
          alert,
          snapshotByKey.get(alert.instrumentKey)?.currentPrice,
        ),
      }),
    );

    try {
      const raw = localStorage.getItem(browserAlertDeliveryStorageKey);
      const deliveryState = raw
        ? decodeBrowserAlertDeliveryState(JSON.parse(raw))
        : emptyBrowserAlertDeliveryState();
      const plan = planBrowserAlertDeliveries(
        deliveryState,
        evaluations,
        notificationPermission === "granted" && accountAllowsNotifications,
      );
      const failed = new Set<string>();
      for (const delivery of plan.deliveries) {
        const instrument = watchInstrumentCatalog.find(
          (item) => item.key === delivery.instrumentKey,
        );
        try {
          new Notification(
            `${instrument?.symbol ?? "Market"} alert level met`,
            {
              body: `${instrument?.label ?? delivery.instrumentKey} reached ${displayPrice(delivery.instrumentKey, delivery.currentPrice)} in the latest NIVEDGE snapshot.`,
              icon: "/nivedge-mark.png",
              tag: `nivedge-price-alert-${delivery.alertId}`,
            },
          );
        } catch {
          failed.add(delivery.alertId);
        }
      }
      const persisted = failed.size
        ? {
            ...plan.state,
            triggeredAlertIds: plan.state.triggeredAlertIds.filter(
              (id) => !failed.has(id),
            ),
          }
        : plan.state;
      localStorage.setItem(
        browserAlertDeliveryStorageKey,
        JSON.stringify(persisted),
      );
    } catch {
      setStorageError(true);
    }
  }, [
    accountAllowsNotifications,
    notificationPermission,
    ready,
    snapshotByKey,
    state.alerts,
  ]);

  function persistBrowser(next: BrowserMarketMonitoringState) {
    setState(next);
    try {
      localStorage.setItem(
        marketMonitoringStorageKey,
        serializeBrowserMarketMonitoringState(next),
      );
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function mirrorAccountState(next: BrowserMarketMonitoringState) {
    setState(next);
    setBrowserImportState(null);
    try {
      localStorage.setItem(
        marketMonitoringStorageKey,
        serializeBrowserMarketMonitoringState(next),
      );
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  async function applyAccountMutation(
    operation: () => Promise<AccountMarketMonitoringResult>,
    successMessage: string,
  ) {
    if (syncing) return;
    setSyncing(true);
    setFormStatus(null);
    try {
      const response = await operation();
      if (!response.ok) {
        setFormStatus(response.message);
        return;
      }
      mirrorAccountState(response.state);
      setFormStatus(successMessage);
    } catch {
      setFormStatus(
        "Account sync could not be reached. Your previous account state is unchanged.",
      );
    } finally {
      setSyncing(false);
    }
  }

  function toggleWatch(key: WatchInstrumentKey) {
    const watched = !state.instruments.includes(key);
    if (accountMonitoring.status === "ready") {
      void applyAccountMutation(
        () => setAccountWatchInstrument(key, watched),
        watched
          ? "Added to your account watchlist."
          : "Removed from your account watchlist.",
      );
      return;
    }
    persistBrowser(withWatchInstrument(state, key, watched));
  }

  function createAlert() {
    const normalizedKey = readWatchInstrumentKey(selectedKey);
    const targetValue = readPriceAlertTarget(Number(target));
    if (!normalizedKey || targetValue === null) {
      setFormStatus(
        "Enter a target above zero and no greater than 1 trillion.",
      );
      return;
    }
    if (state.alerts.length >= maxBrowserPriceAlerts) {
      setFormStatus(
        `Remove an alert before adding another. This browser can save ${maxBrowserPriceAlerts} alerts.`,
      );
      return;
    }

    const alert: BrowserPriceAlert = {
      id: crypto.randomUUID(),
      instrumentKey: normalizedKey,
      direction,
      target: targetValue,
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    if (accountMonitoring.status === "ready") {
      void applyAccountMutation(
        () => createAccountPriceAlert(alert),
        "Alert saved to your account.",
      ).then(() => setTarget(""));
    } else {
      persistBrowser(withPriceAlert(state, alert));
      setTarget("");
      setFormStatus("Alert saved in this browser.");
    }
  }

  function toggleAlert(alert: BrowserPriceAlert) {
    if (accountMonitoring.status === "ready") {
      void applyAccountMutation(
        () => setAccountPriceAlertEnabled(alert.id, !alert.enabled),
        alert.enabled
          ? "Alert paused in your account."
          : "Alert enabled in your account.",
      );
      return;
    }
    persistBrowser(
      withPriceAlert(state, { ...alert, enabled: !alert.enabled }),
    );
  }

  function deleteAlert(alert: BrowserPriceAlert) {
    if (accountMonitoring.status === "ready") {
      void applyAccountMutation(
        () => deleteAccountPriceAlert(alert.id),
        "Alert deleted from your account.",
      );
      return;
    }
    persistBrowser(withoutPriceAlert(state, alert.id));
  }

  function importBrowserState() {
    if (!browserImportState || accountMonitoring.status !== "ready") return;
    void applyAccountMutation(
      () => mergeBrowserMonitoringIntoAccount(browserImportState),
      "Browser watchlist and valid alerts merged into your account.",
    );
  }

  async function enableBrowserNotifications() {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
      return;
    }
    try {
      setNotificationPermission(await Notification.requestPermission());
    } catch {
      setNotificationPermission("denied");
    }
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
          <h1>
            Watch the markets you care about. Define the level that matters.
          </h1>
          <p>
            Save an instrument watchlist and create simple price-level alerts.
            Current values are evaluated when this workspace loads or refreshes;
            NIVEDGE does not claim server-side background monitoring. Optional
            browser notifications require this workspace to remain open or be
            refreshed.
          </p>
        </div>
        <button type="button" onClick={() => router.refresh()}>
          Refresh market snapshots
        </button>
      </header>

      <section className={styles.boundary} aria-label="Monitoring boundary">
        <strong>
          {accountMonitoring.status === "ready"
            ? "ACCOUNT-SYNCED · FOREGROUND EVALUATION"
            : accountMonitoring.status === "unavailable"
              ? "BROWSER FALLBACK · ACCOUNT SYNC UNAVAILABLE"
              : "BROWSER-SAVED · FOREGROUND EVALUATION"}
        </strong>
        <p>
          {accountMonitoring.status === "ready"
            ? "Your signed-in account stores these definitions, with a browser mirror for continuity. "
            : "This browser stores your watchlist and alert definitions. "}
          “Level met” means the latest snapshot satisfies the selected
          condition. Checks run when you open the workspace or refresh market
          snapshots.
          {accountMonitoring.status === "signed-out" ? (
            <>
              {" "}
              <Link href="/sign-in">Sign in to sync across browsers.</Link>
            </>
          ) : null}
        </p>
      </section>

      <section
        className={styles.notificationPanel}
        aria-label="Browser alert delivery"
      >
        <div>
          <strong>Browser alert delivery</strong>
          <p aria-live="polite">
            {accountNotificationIntent === false ? (
              notificationPermission === "granted" ? (
                <>
                  Browser permission is granted, but price-alert notifications
                  are paused by your{" "}
                  <Link href="/account/preferences">Account Preferences</Link>.
                </>
              ) : (
                <>
                  Price-alert notification intent is off in{" "}
                  <Link href="/account/preferences">Account Preferences</Link>.
                  Turn it on there before enabling browser notifications on this
                  device.
                </>
              )
            ) : notificationPermission === "granted" ? (
              "Enabled on this device. A notification is sent once when a loaded snapshot first meets an alert, then re-arms after the condition returns to waiting."
            ) : notificationPermission === "denied" ? (
              "Blocked by this browser. Allow notifications in the site permissions to receive alert messages while this workspace is open."
            ) : notificationPermission === "unsupported" ? (
              "This browser does not expose notification delivery. Alert status remains available in the workspace."
            ) : (
              "Optional: enable notifications for alert levels met while this workspace is open or refreshed."
            )}
          </p>
          {accountNotificationIntent === true ? (
            <small>
              Account preference allows price-alert notifications. Device
              permission is still required.
            </small>
          ) : null}
        </div>
        {accountNotificationIntent !== false &&
        notificationPermission === "default" ? (
          <button type="button" onClick={enableBrowserNotifications}>
            Enable browser notifications
          </button>
        ) : null}
      </section>

      {browserImportState && accountMonitoring.status === "ready" ? (
        <section
          className={styles.importBanner}
          aria-label="Browser data available"
        >
          <div>
            <strong>Browser-saved market data found</strong>
            <p>
              Merge {browserImportState.instruments.length} watched
              instrument(s) and {browserImportState.alerts.length} alert(s) into
              this account. Existing account records stay unchanged.
            </p>
          </div>
          <button type="button" disabled={syncing} onClick={importBrowserState}>
            {syncing ? "Syncing…" : "Merge into account"}
          </button>
        </section>
      ) : null}

      <section
        className={styles.catalogSection}
        aria-labelledby="catalog-title"
      >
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
                  <strong>
                    {displayPrice(
                      instrument.key,
                      snapshot?.currentPrice ?? null,
                    )}
                  </strong>
                  <small>
                    {snapshot?.source ??
                      (snapshot?.status === "gated"
                        ? "Provider-gated"
                        : "Unavailable")}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={!ready || syncing}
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
        <section
          className={styles.watchPanel}
          aria-labelledby="saved-markets-title"
        >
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
                    <strong>
                      {displayPrice(catalog.key, snapshot.currentPrice)}
                    </strong>
                    <small>
                      {snapshot.source ?? "Unavailable"} ·{" "}
                      {timestamp(snapshot.asOf)}
                    </small>
                  </div>
                  <Link href={snapshot.href}>Open market →</Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              <strong>Your watchlist is empty.</strong>
              <p>
                Add instruments above.{" "}
                {accountMonitoring.status === "ready"
                  ? "Saved items follow your signed-in account."
                  : "Saved items remain in this browser after you close the tab."}
              </p>
            </div>
          )}
        </section>

        <aside
          className={styles.alertBuilder}
          aria-labelledby="alert-builder-title"
        >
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
          <button
            type="button"
            disabled={!ready || syncing}
            onClick={createAlert}
          >
            {syncing ? "Syncing…" : "Save alert"}
          </button>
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
          <div
            className={styles.alertTable}
            role="table"
            aria-label="Saved price alerts"
          >
            <div role="row" className={styles.alertHead}>
              <span role="columnheader">Instrument</span>
              <span role="columnheader">Condition</span>
              <span role="columnheader">Latest</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">Controls</span>
            </div>
            {state.alerts.map((alert) => {
              const catalog = watchInstrumentCatalog.find(
                (item) => item.key === alert.instrumentKey,
              );
              const snapshot = snapshotByKey.get(alert.instrumentKey);
              const evaluation = evaluatePriceAlert(
                alert,
                snapshot?.currentPrice,
              );
              return (
                <div role="row" key={alert.id}>
                  <span role="cell">
                    <strong>{catalog?.symbol ?? alert.instrumentKey}</strong>
                    <small>{catalog?.segment ?? "Unknown"}</small>
                  </span>
                  <span role="cell">
                    {alert.direction === "above" ? "≥" : "≤"}{" "}
                    {displayPrice(alert.instrumentKey, alert.target)}
                  </span>
                  <span role="cell">
                    {displayPrice(
                      alert.instrumentKey,
                      snapshot?.currentPrice ?? null,
                    )}
                  </span>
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
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => toggleAlert(alert)}
                    >
                      {alert.enabled ? "Pause" : "Enable"}
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => deleteAlert(alert)}
                    >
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
            <p>
              Create a level above. Alerts are checked only against snapshots
              loaded into this workspace.
            </p>
          </div>
        )}
      </section>

      {storageError ? (
        <p className={styles.storageError} role="alert">
          Browser storage is unavailable. Changes will last only until this page
          is closed or reloaded.
        </p>
      ) : null}
    </div>
  );
}
