"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { customerAuthTurnstileAction } from "@/modules/identity/turnstile-contract";

type TurnstileApi = {
  render: (container: HTMLDivElement, options: {
    sitekey: string;
    size: "flexible";
    action: string;
    callback: (token: string) => void;
    "error-callback": () => void;
    "expired-callback": () => void;
  }) => string;
  remove: (widget: string) => void;
};

export function Turnstile({ siteKey, onReady }: { siteKey: string; onReady: (valid: boolean) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
    if (!loaded || !api || !container.current) return;
    const widget = api.render(container.current, {
      sitekey: siteKey,
      size: "flexible",
      action: customerAuthTurnstileAction,
      callback: () => { setFailed(false); onReady(true); },
      "error-callback": () => { setFailed(true); onReady(false); },
      "expired-callback": () => onReady(false),
    });
    return () => api.remove(widget);
  }, [loaded, onReady, siteKey]);

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setLoaded(true)}
        onError={() => { setFailed(true); onReady(false); }}
      />
      <div ref={container} />
      {failed && <p role="alert">The security check could not load. Reload this page and try again.</p>}
    </>
  );
}
