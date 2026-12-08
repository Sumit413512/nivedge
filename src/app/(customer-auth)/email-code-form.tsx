"use client";

import { useActionState, useState } from "react";
import type { EmailCodeIntent, EmailCodeState } from "@/modules/identity/customer-auth";
import { customerAuthHref } from "@/modules/identity/customer-auth-return";
import { sendEmailCode, verifyEmailCode } from "./actions";
import { TurnstileChallenges } from "./turnstile";
import type { CustomerAuthChallenges } from "@/modules/identity/turnstile-contract";
import styles from "./account.module.css";

const initialState: EmailCodeState = { step: "email" };

export function EmailCodeForm({
  intent,
  challenges,
  returnTo
}: {
  intent: EmailCodeIntent;
  challenges: CustomerAuthChallenges;
  returnTo: string;
}) {
  const [sendState, send, sending] = useActionState(
    sendEmailCode.bind(null, intent),
    initialState
  );
  const [verifyState, verify, verifying] = useActionState(
    verifyEmailCode,
    initialState
  );
  const [email, setEmail] = useState("");
  const [challengeReady, setChallengeReady] = useState(false);
  const [challengeVersion, setChallengeVersion] = useState(0);
  const [resendChallengeReady, setResendChallengeReady] = useState(false);
  const [resendChallengeVersion, setResendChallengeVersion] = useState(0);
  const entryHref = customerAuthHref(intent, returnTo);

  if (sendState.step === "code") {
    return (
      <div className={styles.formStack}>
        <div className={styles.codeBanner} role="status">
          <span>Code sent</span>
          <p>
            If the address can be used here, a six-digit code has been sent to{" "}
            <strong>{sendState.email}</strong>.
          </p>
        </div>

        <form action={verify} aria-busy={verifying} className={styles.authForm}>
          <input type="hidden" name="email" value={sendState.email} />
          <input type="hidden" name="next" value={returnTo} />
          <div className={styles.fieldGroup}>
            <div className={styles.fieldHeading}>
              <label htmlFor="account-code">Email code</label>
              <span>Step 2 of 2</span>
            </div>
            <input
              className={styles.codeInput}
              id="account-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              pattern="[0-9]{6}"
              maxLength={6}
              required
              aria-invalid={Boolean(verifyState.error)}
              aria-describedby={verifyState.error ? "code-help code-error" : "code-help"}
            />
            <p id="code-help" className={styles.fieldHint}>
              Enter all six digits. Check spam or promotions if the message has not arrived.
            </p>
          </div>

          {verifyState.error && (
            <p id="code-error" role="alert" className={styles.formAlert}>
              {verifyState.error}
            </p>
          )}
          <button className={styles.primaryAction} type="submit" disabled={verifying}>
            {verifying ? "Checking code…" : "Verify and continue"}
          </button>
        </form>

        <section className={styles.recoveryPanel} aria-label="Code recovery options">
          <div>
            <strong>Didn’t receive the code?</strong>
            <p>
              Complete a fresh security check before requesting another email.
              Repeated requests may be rate-limited.
            </p>
          </div>
          <form
            className={styles.resendForm}
            aria-busy={sending}
            action={(form) => {
              send(form);
              setResendChallengeReady(false);
              setResendChallengeVersion((version) => version + 1);
            }}
          >
            <input type="hidden" name="email" value={sendState.email} />
            {sendState.error && (
              <p role="alert" className={styles.formAlert}>{sendState.error}</p>
            )}
            <div className={styles.challengeBox}>
              <TurnstileChallenges
                key={resendChallengeVersion}
                challenges={challenges}
                onReady={setResendChallengeReady}
              />
              <p className={styles.challengeStatus} aria-live="polite">
                {resendChallengeReady
                  ? "Security check complete."
                  : "Complete the security check to request a new code."}
              </p>
            </div>
            <button
              className={styles.resendAction}
              type="submit"
              disabled={sending || !resendChallengeReady}
            >
              {sending ? "Sending new code…" : "Send a new code"}
            </button>
          </form>
          <a className={styles.secondaryAction} href={entryHref}>
            Use another email
          </a>
        </section>
      </div>
    );
  }

  return (
    <form
      className={styles.authForm}
      aria-busy={sending}
      action={(form) => {
        send(form);
        setChallengeReady(false);
        setChallengeVersion((version) => version + 1);
      }}
    >
      <div className={styles.fieldGroup}>
        <div className={styles.fieldHeading}>
          <label htmlFor="account-email">Email address</label>
          <span>Step 1 of 2</span>
        </div>
        <input
          id="account-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="name@example.com"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          required
          aria-invalid={Boolean(sendState.error)}
          aria-describedby={sendState.error ? "email-help email-error" : "email-help"}
        />
        <p id="email-help" className={styles.fieldHint}>
          {intent === "register"
            ? "We will send a six-digit code to verify and create this account."
            : "We will send a six-digit code only if this email can sign in. No account is created here."}
        </p>
      </div>

      {sendState.error && (
        <p id="email-error" role="alert" className={styles.formAlert}>
          {sendState.error}
        </p>
      )}

      <div className={styles.challengeBox}>
        <TurnstileChallenges
          key={challengeVersion}
          challenges={challenges}
          onReady={setChallengeReady}
        />
        <p className={styles.challengeStatus} aria-live="polite">
          {challengeReady
            ? "Security check complete."
            : "Complete the security check to continue."}
        </p>
      </div>

      <button
        className={styles.primaryAction}
        type="submit"
        disabled={sending || !challengeReady}
      >
        {sending ? "Sending code…" : "Send email code"}
      </button>
      <noscript>
        <p className={styles.formAlert}>
          Enable JavaScript to complete the security check.
        </p>
      </noscript>
    </form>
  );
}
