"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  customerAuthResponseField, customerAuthTurnstileAction,
  providerOtpResponseField, providerOtpTurnstileAction,
  type CustomerAuthChallenges,
} from "@/modules/identity/turnstile-contract";

type WidgetConfig = {
  siteKey: string;
  action: string;
  responseName: string;
  label: string;
};

type TurnstileApi = {
  render: (container: HTMLDivElement, options: {
    sitekey: string;
    size: "flexible";
    appearance: "always" | "interaction-only";
    action: string;
    "response-field-name": string;
    callback: (token: string) => void;
    "error-callback": () => void;
    "expired-callback": () => void;
    "timeout-callback": () => void;
  }) => string;
  remove: (widget: string) => void;
};

function TurnstileWidget({
  loaded, managedPair, onReady, siteKey, action, responseName, label,
}: WidgetConfig & {
  loaded: boolean;
  managedPair: boolean;
  onReady: (valid: boolean) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!loaded || !container.current) return;
    const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
    let active = true;
    let widget: string | undefined;
    const unavailable = () => {
      if (!active) return;
      setFailed(true);
      onReady(false);
    };
    const pending = () => {
      if (!active) return;
      onReady(false);
    };
    try {
      if (!api) throw new Error("Turnstile not ready");
      widget = api.render(container.current, {
        sitekey: siteKey,
        size: "flexible",
        appearance: managedPair ? "interaction-only" : "always",
        action,
        "response-field-name": responseName,
        callback: (token) => {
          if (!active) return;
          setFailed(false);
          onReady(Boolean(token));
        },
        "error-callback": unavailable,
        "expired-callback": pending,
        "timeout-callback": pending,
      });
    } catch {
      queueMicrotask(unavailable);
    }
    return () => {
      active = false;
      if (widget) api?.remove(widget);
    };
  }, [action, loaded, managedPair, onReady, responseName, siteKey]);

  return (
    <>
      <div ref={container} role="group" aria-label={label} />
      {failed && <p role="alert">{label} could not load. Reload this page and try again.</p>}
    </>
  );
}

export function TurnstileChallenges({
  challenges, onReady,
}: { challenges: CustomerAuthChallenges; onReady: (valid: boolean) => void }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const proofStatus = useRef({ app: false, provider: false });
  const refreshPending = useRef(false);
  const managedPair = challenges.mode === "dual";
  const invalidatePair = useCallback(() => {
    refreshPending.current = true;
    proofStatus.current = { app: false, provider: false };
    onReady(false);
    setNeedsRefresh(true);
  }, [onReady]);
  const setAppReady = useCallback((ready: boolean) => {
    if (refreshPending.current) return;
    if (!ready && managedPair) return invalidatePair();
    proofStatus.current.app = ready;
    onReady(ready && (!managedPair || proofStatus.current.provider));
  }, [invalidatePair, managedPair, onReady]);
  const setProviderReady = useCallback((ready: boolean) => {
    if (refreshPending.current) return;
    if (!ready) return invalidatePair();
    proofStatus.current.provider = ready;
    onReady(proofStatus.current.app);
  }, [invalidatePair, onReady]);

  return (
    <>
      <Script
        id="customer-auth-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setLoaded(true)}
        onError={() => {
          refreshPending.current = true;
          proofStatus.current = { app: false, provider: false };
          setFailed(true);
          onReady(false);
        }}
      />
      {!failed && !needsRefresh && (
        <>
          <TurnstileWidget
            loaded={loaded}
            managedPair={managedPair}
            siteKey={challenges.appSiteKey}
            action={customerAuthTurnstileAction}
            responseName={customerAuthResponseField}
            label="Nivedge security check"
            onReady={setAppReady}
          />
          {challenges.mode === "dual" && (
            <TurnstileWidget
              loaded={loaded}
              managedPair={managedPair}
              siteKey={challenges.providerSiteKey}
              action={providerOtpTurnstileAction}
              responseName={providerOtpResponseField}
              label="Email provider security check"
              onReady={setProviderReady}
            />
          )}
        </>
      )}
      {!failed && needsRefresh && (
        <div>
          <p role="alert">A security check expired or failed. Start both checks again.</p>
          <button type="button" onClick={() => {
            refreshPending.current = false;
            setNeedsRefresh(false);
          }}>Retry security checks</button>
        </div>
      )}
      {failed && <p role="alert">Security checks could not load. Reload this page and try again.</p>}
    </>
  );
}
