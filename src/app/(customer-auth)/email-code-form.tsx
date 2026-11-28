"use client";

import { useActionState, useState } from "react";
import type { EmailCodeIntent, EmailCodeState } from "@/modules/identity/customer-auth";
import { sendEmailCode, verifyEmailCode } from "./actions";
import { Turnstile } from "./turnstile";

const initialState: EmailCodeState = { step: "email" };

export function EmailCodeForm({ intent, siteKey }: { intent: EmailCodeIntent; siteKey: string }) {
  const [sendState, send, sending] = useActionState(sendEmailCode.bind(null, intent), initialState);
  const [verifyState, verify, verifying] = useActionState(verifyEmailCode, initialState);
  const [email, setEmail] = useState("");
  const [challengeReady, setChallengeReady] = useState(false);
  const [challengeVersion, setChallengeVersion] = useState(0);

  if (sendState.step === "code") {
    return (
      <>
        <p>If the address can be used here, a code will be sent to <strong>{sendState.email}</strong>.</p>
        <form action={verify} aria-busy={verifying}>
          <input type="hidden" name="email" value={sendState.email} />
          <label htmlFor="account-code">Email code</label>
          <input id="account-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus
            pattern="[0-9]{6}" maxLength={6} required aria-invalid={Boolean(verifyState.error)} aria-describedby={verifyState.error ? "code-help code-error" : "code-help"} />
          <p id="code-help">Enter the six-digit code from your email. Check your spam folder if it hasn’t arrived.</p>
          {verifyState.error && <p id="code-error" role="alert">{verifyState.error}</p>}
          <button type="submit" disabled={verifying}>{verifying ? "Checking code…" : "Verify and continue"}</button>
        </form>
        <p><a href={intent === "register" ? "/register" : "/sign-in"}>Request a new code or use a different email</a></p>
      </>
    );
  }

  return (
    <form aria-busy={sending} action={(form) => {
      send(form);
      setChallengeReady(false);
      setChallengeVersion((version) => version + 1);
    }}>
      <label htmlFor="account-email">Email address</label>
      <input id="account-email" name="email" type="email" autoComplete="email" maxLength={254}
        value={email} onChange={(event) => setEmail(event.currentTarget.value)} required aria-invalid={Boolean(sendState.error)} aria-describedby={sendState.error ? "email-error" : undefined} />
      {sendState.error && <p id="email-error" role="alert">{sendState.error}</p>}
      <Turnstile key={challengeVersion} siteKey={siteKey} onReady={setChallengeReady} />
      <button type="submit" disabled={sending || !challengeReady}>{sending ? "Sending code…" : "Send email code"}</button>
      <noscript><p>Enable JavaScript to complete the security check.</p></noscript>
    </form>
  );
}

