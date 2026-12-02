"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./tradingview-advanced-chart.module.css";

const loaderId = "nivedge-tradingview-advanced-chart-loader";
const widgetModule =
  "https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js";
const widgetTag = "tv-advanced-chart";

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
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    if (isolatedRehearsal) return;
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
  }, [interval, isolatedRehearsal, symbol]);

  return (
    <div className={styles.shell}>
      <div
        ref={host}
        className={styles.widget}
        aria-label={`Market chart for ${label}`}
      />
      {isolatedRehearsal ? (
        <div className={styles.status} role="status">
          External market widgets are disabled in the isolated local rehearsal.
        </div>
      ) : state !== "ready" ? (
        <div className={styles.status} role="status">
          {state === "failed"
            ? "External market chart is temporarily unavailable."
            : "Loading market chart…"}
        </div>
      ) : null}
      <div className={styles.caption}>
        <span>External market chart · TradingView</span>
        <span>Market availability and timing depend on the embedded provider and exchange.</span>
      </div>
    </div>
  );
}
