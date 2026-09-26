"use client";

import { useCallback, useEffect, useState } from "react";
import { AccountSecurityPanel } from "./account-security-panel";
import styles from "./account-security-manager.module.css";
import { configuredPrimaryAuthMethods } from "@/modules/identity/auth-methods";
import {
  beginTotpEnrollment,
  createTotpChallenge,
  getMfaAssuranceState,
  listVerifiedTotpFactors,
  unenrollTotpFactor,
  verifyTotpChallenge,
  type MfaAssuranceState,
  type TotpEnrollmentMaterial,
  type TotpFactorSummary
} from "@/modules/identity/totp-mfa-client";
import {
  revokeSessions,
  type SessionRevocationScope
} from "@/modules/identity/session-security-client";

type LoadState = "idle" | "loading" | "ready" | "error";

const emptyAssurance: MfaAssuranceState = {
  currentLevel: null,
  nextLevel: null
};

function operationMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "The security operation could not be completed.";
}

export function AccountSecurityManager() {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [assurance, setAssurance] = useState<MfaAssuranceState>(emptyAssurance);
  const [totpFactors, setTotpFactors] = useState<readonly TotpFactorSummary[]>([]);
  const [friendlyName, setFriendlyName] = useState("Nivedge authenticator");
  const [enrollment, setEnrollment] = useState<TotpEnrollmentMaterial | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [pendingFactorRemoval, setPendingFactorRemoval] = useState<string | null>(null);
  const [pendingRevocation, setPendingRevocation] = useState<SessionRevocationScope | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshSecurityState = useCallback(async () => {
    setLoadState("loading");
    setErrorMessage(null);

    try {
      const [nextAssurance, nextFactors] = await Promise.all([
        getMfaAssuranceState(),
        listVerifiedTotpFactors()
      ]);
      setAssurance(nextAssurance);
      setTotpFactors(nextFactors);
      setLoadState("ready");
    } catch (error) {
      setLoadState("error");
      setErrorMessage(operationMessage(error));
    }
  }, []);

  useEffect(() => {
    void refreshSecurityState();
  }, [refreshSecurityState]);

  async function startEnrollment() {
    setBusyAction("enroll");
    setErrorMessage(null);
    setNotice(null);

    try {
      const material = await beginTotpEnrollment(friendlyName);
      setEnrollment(material);
      setVerificationCode("");
      setNotice("Authenticator enrollment started. Add the secret to your authenticator app, then verify the 6-digit code.");
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  function cancelEnrollment() {
    setEnrollment(null);
    setVerificationCode("");
    setNotice("Enrollment material cleared from this page.");
  }

  async function verifyEnrollment() {
    if (!enrollment) return;

    setBusyAction("verify");
    setErrorMessage(null);
    setNotice(null);

    try {
      const challengeId = await createTotpChallenge(enrollment.factorId);
      await verifyTotpChallenge({
        factorId: enrollment.factorId,
        challengeId,
        code: verificationCode
      });
      setEnrollment(null);
      setVerificationCode("");
      setNotice("Authenticator verified. Security state has been refreshed.");
      await refreshSecurityState();
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function confirmFactorRemoval(factorId: string) {
    setBusyAction(`remove:${factorId}`);
    setErrorMessage(null);
    setNotice(null);

    try {
      await unenrollTotpFactor(factorId);
      setPendingFactorRemoval(null);
      setNotice("Authenticator factor removed. Security state has been refreshed.");
      await refreshSecurityState();
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function confirmSessionRevocation(scope: SessionRevocationScope) {
    setBusyAction(`revoke:${scope}`);
    setErrorMessage(null);
    setNotice(null);

    try {
      await revokeSessions(scope);
      setPendingRevocation(null);

      if (scope === "others") {
        setNotice("Other sessions were revoked. The current session remains active.");
      }
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className={styles.manager}>
      <AccountSecurityPanel
        primaryMethods={configuredPrimaryAuthMethods}
        assurance={assurance}
        totpFactors={totpFactors}
      />

      <section className={styles.section} aria-labelledby="totp-heading">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>Authenticator factors</p>
            <h3 id="totp-heading">TOTP multi-factor authentication</h3>
          </div>
          <button
            className={styles.secondaryButton}
            type="button"
            onClick={() => void refreshSecurityState()}
            disabled={loadState === "loading" || busyAction !== null}
          >
            {loadState === "loading" ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        <p className={styles.explainer}>
          TOTP is the frozen MVP second factor for sensitive Nivedge actions. Browser MFA success does not itself authorize a protected server action; the server re-checks signed assurance and capability evidence.
        </p>

        <div className={styles.factorList} aria-live="polite">
          {totpFactors.length === 0 ? (
            <p className={styles.emptyState}>No verified TOTP factors are represented in the current authenticated session.</p>
          ) : (
            totpFactors.map((factor) => (
              <div className={styles.factorRow} key={factor.factorId}>
                <div>
                  <strong>{factor.friendlyName || "Authenticator"}</strong>
                  <span>{factor.status}</span>
                </div>

                {pendingFactorRemoval === factor.factorId ? (
                  <div className={styles.confirmGroup}>
                    <span>Confirm removal?</span>
                    <button
                      className={styles.dangerButton}
                      type="button"
                      onClick={() => void confirmFactorRemoval(factor.factorId)}
                      disabled={busyAction !== null}
                    >
                      {busyAction === `remove:${factor.factorId}` ? "Removing…" : "Confirm remove"}
                    </button>
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={() => setPendingFactorRemoval(null)}
                      disabled={busyAction !== null}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    className={styles.secondaryButton}
                    type="button"
                    onClick={() => setPendingFactorRemoval(factor.factorId)}
                    disabled={busyAction !== null}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className={styles.enrollment}>
          <label className={styles.field}>
            <span>Authenticator label</span>
            <input
              value={friendlyName}
              onChange={(event) => setFriendlyName(event.target.value)}
              disabled={busyAction !== null || enrollment !== null}
              autoComplete="off"
            />
          </label>

          {enrollment ? (
            <div className={styles.enrollmentMaterial}>
              <p className={styles.warning}>
                This setup secret is temporary security material. Do not save it in Nivedge notes, screenshots, analytics, support tickets, or application storage.
              </p>
              <div className={styles.secretBlock}>
                <span>Authenticator setup secret</span>
                <code>{enrollment.secret}</code>
              </div>
              <label className={styles.field}>
                <span>6-digit authenticator code</span>
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </label>
              <div className={styles.actions}>
                <button
                  className={styles.primaryButton}
                  type="button"
                  onClick={() => void verifyEnrollment()}
                  disabled={verificationCode.length !== 6 || busyAction !== null}
                >
                  {busyAction === "verify" ? "Verifying…" : "Verify authenticator"}
                </button>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={cancelEnrollment}
                  disabled={busyAction !== null}
                >
                  Cancel enrollment
                </button>
              </div>
            </div>
          ) : (
            <button
              className={styles.primaryButton}
              type="button"
              onClick={() => void startEnrollment()}
              disabled={busyAction !== null}
            >
              {busyAction === "enroll" ? "Starting…" : "Add authenticator"}
            </button>
          )}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="sessions-heading">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>Session controls</p>
            <h3 id="sessions-heading">Revoke authenticated sessions</h3>
          </div>
        </div>
        <p className={styles.explainer}>
          Session revocation affects refresh sessions. Already-issued access tokens can remain valid until their expiry, so sensitive server actions must continue verifying current claims and authorization.
        </p>

        <div className={styles.sessionGrid}>
          {([
            ["local", "Current session", "Sign out only this browser session."],
            ["others", "Other sessions", "Keep this session and revoke the user's other sessions."],
            ["global", "All sessions", "Revoke refresh sessions across all signed-in devices."]
          ] as const).map(([scope, title, description]) => (
            <div className={styles.sessionCard} key={scope}>
              <strong>{title}</strong>
              <p>{description}</p>
              {pendingRevocation === scope ? (
                <div className={styles.confirmStack}>
                  <span>Confirm {title.toLowerCase()} revocation?</span>
                  <div className={styles.actions}>
                    <button
                      className={scope === "others" ? styles.primaryButton : styles.dangerButton}
                      type="button"
                      onClick={() => void confirmSessionRevocation(scope)}
                      disabled={busyAction !== null}
                    >
                      {busyAction === `revoke:${scope}` ? "Revoking…" : "Confirm"}
                    </button>
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={() => setPendingRevocation(null)}
                      disabled={busyAction !== null}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={() => setPendingRevocation(scope)}
                  disabled={busyAction !== null}
                >
                  Review action
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {errorMessage ? (
        <p className={styles.error} role="alert">{errorMessage}</p>
      ) : null}
      {notice ? (
        <p className={styles.notice} role="status" aria-live="polite">{notice}</p>
      ) : null}

      <p className={styles.gateNote}>
        This manager is intentionally not mounted on a production account route until the dedicated Nivedge Supabase/Auth environment and primary sign-in provider are verified.
      </p>
    </div>
  );
}
