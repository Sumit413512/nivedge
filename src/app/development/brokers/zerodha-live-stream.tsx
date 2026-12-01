"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabasePublicConfig } from "@/lib/config/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { zerodhaMarketTickEventName } from "@/modules/brokers/zerodha-market-tick-event";
import styles from "./zerodha-live-stream.module.css";

type DepthLevel = { price: number; quantity: number; orders: number };
type StreamTick = {
  mode: "ltp" | "quote" | "full" | "index_quote" | "index_full";
  instrumentToken: number;
  lastPrice: number;
  volume: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  openInterest: number | null;
  buyDepth: DepthLevel[];
  sellDepth: DepthLevel[];
  exchangeTimestamp: string | null;
};

function money(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2
  }).format(value);
}
function integer(value: number | null | undefined) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : Math.trunc(value).toLocaleString("en-IN");
}
function duration(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) return "—";
  if (value < 1000) return Math.round(value) + " ms";
  return (Math.round(value / 100) / 10).toLocaleString("en-IN") + " s";
}
function safeLevels(value: unknown): DepthLevel[] | null {
  if (!Array.isArray(value) || value.length > 5) return null;
  const levels: DepthLevel[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const row = raw as Record<string, unknown>;
    if (typeof row.price !== "number" || !Number.isFinite(row.price) || row.price < 0 ||
        typeof row.quantity !== "number" || !Number.isSafeInteger(row.quantity) || row.quantity < 0 ||
        typeof row.orders !== "number" || !Number.isSafeInteger(row.orders) || row.orders < 0) return null;
    levels.push({ price: row.price, quantity: row.quantity, orders: row.orders });
  }
  return levels;
}
function safeNullableNumber(value: unknown): number | null | undefined {
  if (value === null) return null;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function safeTick(value: unknown): StreamTick | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const modes = new Set(["ltp","quote","full","index_quote","index_full"]);
  if (typeof row.mode !== "string" || !modes.has(row.mode) ||
      typeof row.instrumentToken !== "number" || !Number.isSafeInteger(row.instrumentToken) || row.instrumentToken <= 0 ||
      typeof row.lastPrice !== "number" || !Number.isFinite(row.lastPrice) || row.lastPrice < 0) return null;
  const buyDepth = safeLevels(row.buyDepth);
  const sellDepth = safeLevels(row.sellDepth);
  if (!buyDepth || !sellDepth) return null;
  const volume = safeNullableNumber(row.volume);
  const open = safeNullableNumber(row.open);
  const high = safeNullableNumber(row.high);
  const low = safeNullableNumber(row.low);
  const close = safeNullableNumber(row.close);
  const openInterest = safeNullableNumber(row.openInterest);
  if ([volume,open,high,low,close,openInterest].some(value => value === undefined)) return null;
  return {
    mode: row.mode as StreamTick["mode"],
    instrumentToken: row.instrumentToken,
    lastPrice: row.lastPrice,
    volume: volume ?? null,
    open: open ?? null,
    high: high ?? null,
    low: low ?? null,
    close: close ?? null,
    openInterest: openInterest ?? null,
    buyDepth,
    sellDepth,
    exchangeTimestamp: typeof row.exchangeTimestamp === "string" ? row.exchangeTimestamp : null
  };
}

export function ZerodhaLiveStream({ instrument, enabled }: { instrument: string; enabled: boolean }) {
  const socketRef = useRef<WebSocket | null>(null);
  const [state,setState] = useState<"idle"|"connecting"|"live"|"degraded">("idle");
  const [detail,setDetail] = useState("Start manually when you need a live broker feed.");
  const [tick,setTick] = useState<StreamTick | null>(null);
  const [lastRelayTickAt,setLastRelayTickAt] = useState<number | null>(null);
  const [lastBrowserTickAt,setLastBrowserTickAt] = useState<number | null>(null);
  const [lastExchangeTickAt,setLastExchangeTickAt] = useState<number | null>(null);
  const [clock,setClock] = useState(() => Date.now());

  useEffect(() => () => {
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000,"page_closed");
  }, []);

  useEffect(() => {
    if (state !== "live") return;
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [state]);

  const stop = () => {
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000,"user_stopped");
    setState("idle");
    setDetail("Live broker stream stopped.");
  };

  const start = async () => {
    if (!enabled || socketRef.current?.readyState === WebSocket.OPEN ||
        socketRef.current?.readyState === WebSocket.CONNECTING) return;
    setState("connecting");
    setDetail("Verifying this session before opening Zerodha market data.");
    setTick(null);
    setLastRelayTickAt(null);
    setLastBrowserTickAt(null);
    setLastExchangeTickAt(null);
    setClock(Date.now());
    const supabase = createSupabaseBrowserClient();
    const [userResult,claimsResult,sessionResult] = await Promise.all([
      supabase.auth.getUser(),
      supabase.auth.getClaims(),
      supabase.auth.getSession()
    ]);
    const userId = userResult.data.user?.id;
    const claimUserId = claimsResult.data?.claims.sub;
    const accessToken = sessionResult.data.session?.access_token;
    if (userResult.error || claimsResult.error || sessionResult.error ||
        !userId || claimUserId !== userId || typeof accessToken !== "string" || accessToken.length < 20) {
      setState("degraded");
      setDetail("The verified Nivedge session is unavailable. Sign in again.");
      return;
    }

    const { url } = getSupabasePublicConfig();
    const endpoint = new URL("/functions/v1/broker-zerodha", url);
    endpoint.protocol = "wss:";
    endpoint.searchParams.set("action","stream");
    endpoint.searchParams.set("instrument",instrument);
    const socket = new WebSocket(endpoint.toString(), ["nivedge-zerodha-v1","jwt-" + accessToken]);
    socketRef.current = socket;

    socket.onopen = () => {
      setState("connecting");
      setDetail("Secure relay open; waiting for Zerodha full-mode ticks.");
    };
    socket.onmessage = event => {
      if (typeof event.data !== "string" || event.data.length > 256 * 1024) return;
      let message: Record<string, unknown>;
      try {
        const parsed = JSON.parse(event.data);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
        message = parsed as Record<string, unknown>;
      } catch { return; }

      if (message.type === "stream_status") {
        if (message.state === "live") {
          setState("live");
          setDetail("Zerodha Kite full-mode market data is live.");
        } else if (message.state === "degraded") {
          setState("degraded");
          setDetail(typeof message.detail === "string" ? message.detail : "Broker stream degraded.");
        }
        return;
      }
      if (message.type !== "market_tick" || message.provider !== "zerodha_kite" ||
          message.instrument !== instrument || message.orderSubmission !== "disabled" ||
          message.persistence !== "none") return;
      const normalized = safeTick(message.tick);
      if (normalized) {
        const browserReceivedAt = Date.now();
        const relayReceivedAt = typeof message.asOf === "string" ? Date.parse(message.asOf) : Number.NaN;
        const exchangeReceivedAt = normalized.exchangeTimestamp ? Date.parse(normalized.exchangeTimestamp) : Number.NaN;
        const effectiveRelayAt = Number.isFinite(relayReceivedAt) ? relayReceivedAt : browserReceivedAt;
        const effectiveExchangeAt = Number.isFinite(exchangeReceivedAt) ? exchangeReceivedAt : null;
        setTick(normalized);
        setLastBrowserTickAt(browserReceivedAt);
        setLastRelayTickAt(effectiveRelayAt);
        setLastExchangeTickAt(effectiveExchangeAt);
        setClock(browserReceivedAt);
        setState("live");
        setDetail("Receiving normalized Zerodha market-data ticks.");
        window.dispatchEvent(new CustomEvent(zerodhaMarketTickEventName, {
          detail: {
            instrument,
            instrumentToken: normalized.instrumentToken,
            lastPrice: normalized.lastPrice,
            browserReceivedAt: new Date(browserReceivedAt).toISOString(),
            relayReceivedAt: new Date(effectiveRelayAt).toISOString(),
            exchangeTimestamp: effectiveExchangeAt === null ? null : new Date(effectiveExchangeAt).toISOString(),
            orderSubmission: "disabled",
            persistence: "none"
          }
        }));
      }
    };
    socket.onerror = () => {
      setState("degraded");
      setDetail("The secure Zerodha stream could not be established.");
    };
    socket.onclose = () => {
      if (socketRef.current === socket) socketRef.current = null;
      setState(current => current === "idle" || current === "degraded" ? current : "degraded");
      setDetail(current => current === "Live broker stream stopped." || current.startsWith("Market data stopped arriving from Zerodha.")
        ? current
        : "Stream closed. Re-verify TOTP if needed, then start it again.");
    };
  };

  const bestBid = tick?.buyDepth[0];
  const bestAsk = tick?.sellDepth[0];
  const tickAgeMs = lastBrowserTickAt === null ? null : Math.max(0, clock - lastBrowserTickAt);
  const relayDeliveryMs = lastBrowserTickAt === null || lastRelayTickAt === null
    ? null
    : Math.max(0, lastBrowserTickAt - lastRelayTickAt);
  const exchangeToBrowserMs = lastBrowserTickAt === null || lastExchangeTickAt === null
    ? null
    : Math.max(0, lastBrowserTickAt - lastExchangeTickAt);

  return (
    <section className={styles.panel} aria-labelledby="zerodha-live-stream-title">
      <header>
        <div>
          <p>Server-only broker relay</p>
          <h3 id="zerodha-live-stream-title">Live Zerodha market stream</h3>
          <small>{instrument} · broker token never enters browser JavaScript</small>
        </div>
        <div className={styles.status} data-state={state}>
          <span aria-hidden="true" />
          <strong>{state === "live" ? "Live" : state === "connecting" ? "Connecting" : state === "degraded" ? "Attention" : "Stopped"}</strong>
          <small>{detail}</small>
        </div>
      </header>

      <div className={styles.actions}>
        <button type="button" onClick={start} disabled={!enabled || state === "connecting" || state === "live"}>Start live stream</button>
        <button type="button" onClick={stop} disabled={state === "idle"}>Stop</button>
        <span>No automatic reconnect: this avoids amplifying Zerodha connection limits.</span>
      </div>

      <dl className={styles.facts}>
        <div><dt>Last</dt><dd>{money(tick?.lastPrice)}</dd></div>
        <div><dt>Best bid</dt><dd>{money(bestBid?.price)}</dd></div>
        <div><dt>Best ask</dt><dd>{money(bestAsk?.price)}</dd></div>
        <div><dt>Volume</dt><dd>{integer(tick?.volume)}</dd></div>
        <div><dt>Open interest</dt><dd>{integer(tick?.openInterest)}</dd></div>
        <div><dt>Mode</dt><dd>{tick?.mode ?? "Waiting"}</dd></div>
        <div><dt>Last broker tick</dt><dd>{duration(tickAgeMs)}</dd></div>
        <div><dt>Relay delivery</dt><dd>{duration(relayDeliveryMs)}</dd></div>
        <div><dt>Exchange → browser</dt><dd>{duration(exchangeToBrowserMs)}</dd></div>
      </dl>

      <div className={styles.books}>
        <div>
          <h4>Buy depth</h4>
          <table><thead><tr><th>Price</th><th>Qty</th><th>Orders</th></tr></thead><tbody>
            {tick?.buyDepth.length ? tick.buyDepth.map((level,index) => (
              <tr key={"b:" + index + ":" + level.price}><td>{money(level.price)}</td><td>{integer(level.quantity)}</td><td>{level.orders}</td></tr>
            )) : <tr><td colSpan={3}>Waiting for full-mode depth.</td></tr>}
          </tbody></table>
        </div>
        <div>
          <h4>Sell depth</h4>
          <table><thead><tr><th>Price</th><th>Qty</th><th>Orders</th></tr></thead><tbody>
            {tick?.sellDepth.length ? tick.sellDepth.map((level,index) => (
              <tr key={"s:" + index + ":" + level.price}><td>{money(level.price)}</td><td>{integer(level.quantity)}</td><td>{level.orders}</td></tr>
            )) : <tr><td colSpan={3}>Waiting for full-mode depth.</td></tr>}
          </tbody></table>
        </div>
      </div>
      <footer>Read-only market data · server-side stale-feed watchdog · manual connection · no broker order updates relayed · no persistence · live order submission disabled</footer>
    </section>
  );
}
