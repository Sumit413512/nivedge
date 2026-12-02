"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  decideExternalChartLoad,
  type ExternalChartLoadDecision
} from "@/modules/market-data/external-chart-policy";
import styles from "./tradingview-advanced-chart.module.css";

const loaderId = "nivedge-tradingview-advanced-chart-loader";
const widgetModule =
  "https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js";
const widgetTag = "tv-advanced-chart";

type NetworkInformationLike = {
  readonly saveData?: boolean;
};

function browserSaveDataEnabled(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean(
    (navigator as Navigator & { readonly connection?: NetworkInformationLike })
      .connection?.saveData
  );
}

function ensureTradingViewModule(): HTMLScriptElement {
  const existing = document.getElementById(loaderId);
  if (existing instanceof HTMLScriptElement) return existing;

  const script = document.createElement("script");
  script.id = loaderId;
  script.type = "module";
  script.src = widgetModule;
  script.async = true;
  document.head.appendChild(script);
  return script;
}

export type TradingViewChartInterval = "15" | "60" | "D" | "W";

export function TradingViewAdvancedChart({
  symbol,
  label,
  interval = "15"
}: {
  readonly symbol: string;
  readonly label: string;
  readonly interval?: TradingViewChartInterval;
}) {
  const isolatedRehearsal =
    process.env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal";
  const host = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [saveData, setSaveData] = useState(false);
  const [clientPolicyReady, setClientPolicyReady] = useState(false);
  const [userRequested, setUserRequested] = useState(false);
  const [state, setState] = useState<
    "deferred" | "loading" | "ready" | "failed"
  >("deferred");

  const decision: ExternalChartLoadDecision = useMemo(
    () =>
      decideExternalChartLoad({
        isolatedRehearsal,
        saveData,
        nearViewport: clientPolicyReady && nearViewport,
        userRequested
      }),
    [
      clientPolicyReady,
      isolatedRehearsal,
      nearViewport,
      saveData,
      userRequested
    ]
  );

  useEffect(() => {
    if (isolatedRehearsal) return;

    setSaveData(browserSaveDataEnabled());
    setClientPolicyReady(true);

    const node = host.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: "320px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isolatedRehearsal]);

  useEffect(() => {
    if (decision !== "load") {
      if (state !== "ready") setState("deferred");
      return;
    }

    const node = host.current;
    if (!node) return;

    let active = true;
    node.replaceChildren();
    setState("loading");

    const widget = document.createElement(widgetTag);
    widget.setAttribute("symbol", symbol);
    widget.setAttribute("interval", interval);
    widget.style.display = "block";
    widget.style.width = "100%";
    widget.style.height = "100%";

    const placeholder = document.createElement("div");
    placeholder.textContent = "Loading market data…";
    placeholder.setAttribute("aria-hidden", "true");
    widget.appendChild(placeholder);
    node.appendChild(widget);

    const loader = ensureTradingViewModule();
    const onError = () => {
      if (active) setState("failed");
    };
    loader.addEventListener("error", onError, { once: true });

    customElements.whenDefined(widgetTag).then(() => {
      if (active && node.isConnected && node.contains(widget)) {
        setState("ready");
      }
    });

    return () => {
      active = false;
      loader.removeEventListener("error", onError);
      node.replaceChildren();
    };
  }, [decision, interval, symbol]);

  let status: React.ReactNode = null;
  if (decision === "blocked_rehearsal") {
    status = (
      <div className={styles.status} role="status">
        External market widgets are disabled in the isolated local rehearsal.
      </div>
    );
  } else if (decision === "deferred_save_data") {
    status = (
      <div className={styles.status} role="status">
        <div className={styles.statusStack}>
          <strong>Data Saver is on.</strong>
          <span>
            NIVEDGE paused this external TradingView chart to avoid an optional
            third-party network load.
          </span>
          <button
            className={styles.statusAction}
            type="button"
            onClick={() => setUserRequested(true)}
          >
            Load external chart
          </button>
        </div>
      </div>
    );
  } else if (decision === "waiting_for_viewport") {
    status = (
      <div className={styles.status} role="status">
        Market chart will load when this section is near the viewport.
      </div>
    );
  } else if (state !== "ready") {
    status = (
      <div className={styles.status} role="status">
        {state === "failed"
          ? "External market chart is temporarily unavailable."
          : "Loading market chart…"}
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <div
        ref={host}
        className={styles.widget}
        aria-label={`Market chart for ${label}`}
      />
      {status}
      <div className={styles.caption}>
        <span>External market chart · TradingView</span>
        <span>
          Market availability and timing depend on the embedded provider and
          exchange.
        </span>
      </div>
    </div>
  );
}
