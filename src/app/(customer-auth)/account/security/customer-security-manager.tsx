"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  beginCustomerTotp,
  cancelCustomerTotp,
  readCustomerSecurity,
  removeCustomerTotp,
  revokeCustomerSessions,
  verifyCustomerSessionTotp,
  verifyCustomerTotp,
  type CustomerSecuritySnapshot
} from "./actions";
import type { CustomerThemePreference } from "@/modules/identity/customer-preferences";
import styles from "./customer-security-manager.module.css";

interface Enrollment { factorId: string; secret: string }
type SessionScope = "local" | "others" | "global";

function levelLabel(level: CustomerSecuritySnapshot["currentLevel"]): string {
  if (level === "aal2") return "Authenticator verified";
  if (level === "aal1") return "Email code verified";
  return "Status unavailable";
}

function actionError(error: "invalid" | "failed" | "verify_required" | "last_factor" | "removal_changed"): string {
  if (error === "invalid") return "Check the information and try again.";
  if (error === "verify_required") return "Verify this session with your existing authenticator before continuing.";
  if (error === "last_factor") return "Your only authenticator cannot be removed here. Add and verify a backup authenticator first.";
  if (error === "removal_changed") return "Authenticator security changed. Refresh status before choosing another removal.";
  return "The security action could not be completed. Refresh security status before retrying.";
}

export function CustomerSecurityManager({
  initial,
  theme,
}: {
  initial: CustomerSecuritySnapshot;
  theme: CustomerThemePreference;
}) {
  const [snapshot, setSnapshot] = useState(initial);
  const [friendlyName, setFriendlyName] = useState("Nivedge authenticator");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [stepUpCode, setStepUpCode] = useState("");
  const [stepUpFactorId, setStepUpFactorId] = useState("");
  const selectedFactor = snapshot.factors.length === 1
    ? snapshot.factors[0]
    : snapshot.factors.find((factor) => factor.factorId === stepUpFactorId);
  const requiresStepUp = snapshot.factors.length > 0 && snapshot.currentLevel !== "aal2";
  const remoteSessionRevocationLocked = requiresStepUp;
  const [removeFactor, setRemoveFactor] = useState<string | null>(null);
  const [sessionScope, setSessionScope] = useState<SessionScope | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (enrollment) codeInput.current?.focus();
  }, [enrollment]);

  function run(task: () => Promise<void>) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      await task();
    });
  }

  function refresh() {
    run(async () => {
      const result = await readCustomerSecurity();
      if (!result.ok) return setError(actionError(result.error));
      setSnapshot(result.value);
      setStepUpCode("");
      setStepUpFactorId("");
      setNotice("Security status refreshed.");
    });
  }

  function startEnrollment() {
    run(async () => {
      const result = await beginCustomerTotp(friendlyName);
      if (!result.ok) return setError(actionError(result.error));
      setEnrollment(result.value);
      setCode("");
      setNotice("Setup started. Add the private code to your authenticator app, then verify its 6-digit code.");
    });
  }

  function verifyEnrollment() {
    if (!enrollment) return;
    run(async () => {
      const result = await verifyCustomerTotp(enrollment.factorId, code);
      if (!result.ok) return setError(actionError(result.error));
      setSnapshot(result.value);
      setEnrollment(null);
      setCode("");
      setNotice("Authenticator verified. This session now has the stronger assurance level.");
    });
  }

  function cancelEnrollment() {
    if (!enrollment) return;
    run(async () => {
      const result = await cancelCustomerTotp(enrollment.factorId);
      if (!result.ok) return setError(actionError(result.error));
      setSnapshot(result.value);
      setEnrollment(null);
      setCode("");
      setNotice("Authenticator setup canceled. The unverified factor was removed.");
    });
  }

  function verifySession() {
    if (!selectedFactor) return;
    const submittedCode = stepUpCode;
    setStepUpCode("");
    run(async () => {
      const result = await verifyCustomerSessionTotp(selectedFactor.factorId, submittedCode);
      if (!result.ok) return setError(actionError(result.error));
      setSnapshot(result.value);
      setStepUpFactorId("");
      setNotice("This browser is now verified with your authenticator.");
    });
  }

  function confirmRemoval() {
    if (!removeFactor) return;
    run(async () => {
      const result = await removeCustomerTotp(removeFactor);
      if (!result.ok) {
        if (result.error === "last_factor" || result.error === "removal_changed") {
          const refreshed = await readCustomerSecurity();
          if (refreshed.ok) setSnapshot(refreshed.value);
          setRemoveFactor(null);
        }
        return setError(actionError(result.error));
      }
      setSnapshot(result.value);
      setRemoveFactor(null);
      setNotice("Authenticator removed from this account.");
    });
  }

  function confirmRevocation() {
    if (!sessionScope) return;
    run(async () => {
      const result = await revokeCustomerSessions(sessionScope);
      if (!result.ok) return setError(actionError(result.error));
      if (result.value.signedOut) {
        window.location.replace("/sign-in");
        return;
      }
      setSessionScope(null);
      setNotice("Other browser sessions were signed out. This session remains active.");
    });
  }

  return (
    <div className={styles.manager} data-theme={theme}>
      <section className={styles.summary} aria-labelledby="security-summary">
        <div className={styles.summaryHead}>
          <div><p className={styles.eyebrow}>Current protection</p><h2 id="security-summary">Login and device security</h2></div>
          <button type="button" className={styles.quietButton} onClick={refresh} disabled={isPending}>{isPending ? "Working…" : "Refresh status"}</button>
        </div>
        <div className={styles.summaryGrid}>
          <article><span>Current session</span><strong>{levelLabel(snapshot.currentLevel)}</strong><p>Security level for this signed-in browser.</p></article>
          <article><span>Available security</span><strong>{levelLabel(snapshot.nextLevel)}</strong><p>Highest level this session can reach.</p></article>
          <article><span>Authenticator apps</span><strong>{snapshot.factors.length}</strong><p>{snapshot.factors.length ? "Verified factor on this account." : "No verified factor is configured."}</p></article>
          <article><span>Token exposure</span><strong>Server protected</strong><p>Account tokens are not rendered into this page.</p></article>
        </div>
      </section>

      {snapshot.currentLevel === "aal1" && snapshot.nextLevel === "aal2" && snapshot.factors.length > 0 ? (
        <section className={styles.stepUpSection} aria-labelledby="session-verification-title">
          <div className={styles.sectionIntro}>
            <p className={styles.eyebrow}>Session verification</p>
            <h2 id="session-verification-title">Verify this browser for sensitive actions.</h2>
            <p>Your account has an authenticator, but this browser has only completed email verification. Enter a current code to reach the stronger assurance level.</p>
          </div>
          <div className={styles.stepUpPanel}>
            {snapshot.factors.length > 1 ? (
              <label className={styles.factorChoice}>
                <span>Authenticator to verify with</span>
                <select value={selectedFactor?.factorId ?? ""} disabled={isPending} onChange={(event) => { setStepUpFactorId(event.target.value); setStepUpCode(""); }}>
                  <option value="" disabled>Choose your authenticator</option>
                  {snapshot.factors.map((factor, index) => <option key={factor.factorId} value={factor.factorId}>{factor.friendlyName} ({index + 1})</option>)}
                </select>
              </label>
            ) : null}
            <label>
              <span>Current authenticator code</span>
              <input value={stepUpCode} disabled={isPending || !selectedFactor} onChange={(event) => setStepUpCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} />
            </label>
            <button type="button" className={styles.primaryButton} onClick={verifySession} disabled={isPending || !selectedFactor || stepUpCode.length !== 6}>Verify this session</button>
            <p>Only the one-time code is submitted. Authenticator secrets and session tokens are not rendered or stored by this control.</p>
          </div>
        </section>
      ) : null}

      <section className={styles.controlSection} aria-labelledby="authenticator-title">
        <div className={styles.sectionIntro}>
          <p className={styles.eyebrow}>Authenticator app</p>
          <h2 id="authenticator-title">Add a second verification step.</h2>
          <p>Use any standards-based TOTP authenticator. Important future account or trading actions can require this extra check.</p>
        </div>
        <div className={styles.controlPanel}>
          {snapshot.factors.length ? (
            <div className={styles.factorList}>
              {snapshot.factors.map((factor) => (
                <article key={factor.factorId}>
                  <div>
                    <span>Verified authenticator</span>
                    <strong>{factor.friendlyName}</strong>
                    <small>{snapshot.factors.length === 1
                      ? "Protected as your only authenticator. Add a backup before removal."
                      : factor.removalAllowed
                        ? "Eligible for this removal step."
                        : "Protected while another authenticator is the current removal candidate."}</small>
                  </div>
                  {removeFactor === factor.factorId ? (
                    <div className={styles.confirmation}>
                      <p>Remove this authenticator? You may lose access to actions requiring stronger verification.</p>
                      <div><button type="button" className={styles.dangerButton} onClick={confirmRemoval} disabled={isPending}>Confirm removal</button><button type="button" className={styles.quietButton} onClick={() => setRemoveFactor(null)} disabled={isPending}>Keep it</button></div>
                    </div>
                  ) : (
                    <button type="button" className={styles.quietButton} onClick={() => setRemoveFactor(factor.factorId)} disabled={isPending || snapshot.currentLevel !== "aal2" || !factor.removalAllowed}>Review removal</button>
                  )}
                </article>
              ))}
            </div>
          ) : <p className={styles.empty}>No authenticator app is set up yet.</p>}

          {enrollment ? (
            <div className={styles.enrollment}>
              <p className={styles.warning}><strong>Keep this setup code private.</strong> Do not save or share it in notes, screenshots or support messages.</p>
              <div className={styles.secretBlock}><span>Authenticator setup code</span><code>{enrollment.secret}</code></div>
              <label><span>6-digit authenticator code</span><input ref={codeInput} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} /></label>
              <div className={styles.actions}><button type="button" className={styles.primaryButton} onClick={verifyEnrollment} disabled={isPending || code.length !== 6}>Verify authenticator</button><button type="button" className={styles.quietButton} onClick={cancelEnrollment} disabled={isPending}>Cancel setup</button></div>
            </div>
          ) : (
            <div className={styles.addFactor}>
              <label><span>Authenticator label</span><input value={friendlyName} onChange={(event) => setFriendlyName(event.target.value)} maxLength={64} autoComplete="off" /></label>
              <button type="button" className={styles.primaryButton} onClick={startEnrollment} disabled={isPending || requiresStepUp || !friendlyName.trim()}>Add authenticator</button>
              {requiresStepUp ? <p>Verify this browser before adding another authenticator.</p> : null}
            </div>
          )}
        </div>
      </section>

      <section className={styles.controlSection} aria-labelledby="sessions-title">
        <div className={styles.sectionIntro}>
          <p className={styles.eyebrow}>Signed-in browsers</p>
          <h2 id="sessions-title">Control active sessions.</h2>
          <p>Every sign-out scope requires a separate confirmation. Other-session revocation keeps this browser signed in.</p>
          {remoteSessionRevocationLocked ? <p>Verify this browser before signing out other sessions. Signing out only this browser remains available.</p> : null}
        </div>
        <div className={styles.sessionGrid}>
          {([
            ["local", "This browser", "Sign out only the session used on this browser."],
            ["others", "Other browsers", "Keep this browser active and sign out the others."],
            ["global", "Every browser", "Sign out all sessions, including this browser."]
          ] as const).map(([scope, title, description]) => (
            <article key={scope}>
              <span>{scope === "others" ? "Keep this session" : "Ends this session"}</span>
              <h3>{title}</h3><p>{description}</p>
              {sessionScope === scope ? (
                <div className={styles.confirmation}><p>Confirm {title.toLowerCase()} sign out?</p><div><button type="button" className={scope === "others" ? styles.primaryButton : styles.dangerButton} onClick={confirmRevocation} disabled={isPending}>Confirm sign out</button><button type="button" className={styles.quietButton} onClick={() => setSessionScope(null)} disabled={isPending}>Cancel</button></div></div>
              ) : <button type="button" className={styles.quietButton} onClick={() => setSessionScope(scope)} disabled={isPending || (scope !== "local" && remoteSessionRevocationLocked)}>Review sign out</button>}
            </article>
          ))}
        </div>
      </section>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status" aria-live="polite">{notice}</p> : null}
    </div>
  );
}
