"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./tradingview-advanced-chart.module.css";

const widgetScript =
  "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";

export function TradingViewAdvancedChart({
  symbol,
  label
}: {
  readonly symbol: string;
  readonly label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const node = host.current;
    if (!node) return;

    node.replaceChildren();
    setState("loading");
    let active = true;

    // React development Strict Mode mounts, cleans up, then mounts effects again.
    // Delay the third-party script by one task so the discarded first effect
    // never starts an embed against a detached container.
    const timer = window.setTimeout(() => {
      if (!active || !node.isConnected) return;

      const widget = document.createElement("div");
      widget.className = "tradingview-widget-container__widget";
      widget.style.height = "calc(100% - 32px)";
      widget.style.width = "100%";
      node.appendChild(widget);

      const script = document.createElement("script");
      script.type = "text/javascript";
      script.src = widgetScript;
      script.async = true;
      script.textContent = JSON.stringify({
        autosize: true,
        symbol,
        interval: "15",
        timezone: "Asia/Kolkata",
        theme: "light",
        style: "1",
        locale: "en",
        allow_symbol_change: false,
        hide_side_toolbar: false,
        withdateranges: true,
        details: true,
        hotlist: false,
        calendar: false,
        support_host: "https://www.tradingview.com"
      });
      script.addEventListener("load", () => {
        if (active) setState("ready");
      }, { once: true });
      script.addEventListener("error", () => {
        if (active) setState("failed");
      }, { once: true });
      node.appendChild(script);
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
      node.replaceChildren();
    };
  }, [symbol]);

  return (
    <div className={styles.shell}>
      <div
        ref={host}
        className={`${styles.widget} tradingview-widget-container`}
        aria-label={`Market chart for ${label}`}
      />
      {state !== "ready" ? (
        <div className={styles.status} role="status">
          {state === "failed"
            ? "External market chart is temporarily unavailable."
            : "Loading live market chart…"}
        </div>
      ) : null}
      <div className={styles.caption}>
        <span>External market chart · TradingView</span>
        <span>Market availability and timing depend on the embedded provider and exchange.</span>
      </div>
    </div>
  );
}
