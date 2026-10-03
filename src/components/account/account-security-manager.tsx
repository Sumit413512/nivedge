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
  return "This security action could not be completed.";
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
      setNotice("Authenticator setup started. Add the code to your authenticator app, then enter the 6-digit code.");
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  function cancelEnrollment() {
    setEnrollment(null);
    setVerificationCode("");
    setNotice("Authenticator setup cleared from this page.");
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
      setNotice("Authenticator verified.");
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
      setNotice("Authenticator removed.");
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
        setNotice("Other devices were signed out. This device stays signed in.");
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
            <p className={styles.eyebrow}>Authenticator app</p>
            <h3 id="totp-heading">2-step verification</h3>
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
          Use an authenticator app for extra security on important account and trading actions.
        </p>

        <div className={styles.factorList} aria-live="polite">
          {totpFactors.length === 0 ? (
            <p className={styles.emptyState}>No authenticator app is set up yet.</p>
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
                Keep this setup code private. Do not save or share it in notes, screenshots or support messages.
              </p>
              <div className={styles.secretBlock}>
                <span>Authenticator setup code</span>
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
                  {busyAction === "verify" ? "Verifying…" : "Verify app"}
                </button>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={cancelEnrollment}
                  disabled={busyAction !== null}
                >
                  Cancel setup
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
            <p className={styles.eyebrow}>Signed-in devices</p>
            <h3 id="sessions-heading">Sign out devices</h3>
          </div>
        </div>
        <p className={styles.explainer}>
          Use these controls to sign out this device, other devices or all devices.
        </p>

        <div className={styles.sessionGrid}>
          {([
            ["local", "Current session", "Sign out only this device."],
            ["others", "Other sessions", "Keep this device signed in and sign out the others."],
            ["global", "All sessions", "Sign out all devices."]
          ] as const).map(([scope, title, description]) => (
            <div className={styles.sessionCard} key={scope}>
              <strong>{title}</strong>
              <p>{description}</p>
              {pendingRevocation === scope ? (
                <div className={styles.confirmStack}>
                  <span>Confirm {title.toLowerCase()} sign out?</span>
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
                  Review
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
        Account security setup is not available in the live product yet.
      </p>
    </div>
  );
}
