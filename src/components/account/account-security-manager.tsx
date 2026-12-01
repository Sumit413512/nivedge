"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AccountSecurityPanel } from "./account-security-panel";
import styles from "./account-security-manager.module.css";
import type { SupabasePublicConfig } from "@/lib/config/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { PrimaryAuthMethodDescriptor } from "@/modules/identity/auth-methods";
import {
  beginTotpEnrollment,
  createTotpChallenge,
  discardPendingTotpEnrollment,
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

interface AccountSecurityManagerProps {
  config: SupabasePublicConfig;
  primaryMethods: readonly PrimaryAuthMethodDescriptor[];
  signedOutPath: string;
  reauthentication?: {
    returnPath: string;
    purpose: string;
  };
}

export function AccountSecurityManager({ config, primaryMethods, signedOutPath, reauthentication }: AccountSecurityManagerProps) {
  const client = useMemo(() => createSupabaseBrowserClient(config), [config]);
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [assurance, setAssurance] = useState<MfaAssuranceState>(emptyAssurance);
  const [totpFactors, setTotpFactors] = useState<readonly TotpFactorSummary[]>([]);
  const [friendlyName, setFriendlyName] = useState("Nivedge authenticator");
  const [enrollment, setEnrollment] = useState<TotpEnrollmentMaterial | null>(null);
  const [stepUpFactor, setStepUpFactor] = useState<string | null>(null);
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
        getMfaAssuranceState(client),
        listVerifiedTotpFactors(client)
      ]);
      setAssurance(nextAssurance);
      setTotpFactors(nextFactors);
      setLoadState("ready");
    } catch (error) {
      setAssurance(emptyAssurance);
      setTotpFactors([]);
      setLoadState("error");
      setErrorMessage(operationMessage(error));
    }
  }, [client]);

  useEffect(() => {
    void refreshSecurityState();
  }, [refreshSecurityState]);

  async function startEnrollment() {
    setBusyAction("enroll");
    setErrorMessage(null);
    setNotice(null);

    try {
      const material = await beginTotpEnrollment(friendlyName, client);
      setEnrollment(material);
      setVerificationCode("");
      setNotice("Authenticator setup started. Add the code to your authenticator app, then enter the 6-digit code.");
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function cancelAuthenticatorVerification() {
    if (!enrollment) {
      setStepUpFactor(null);
      setVerificationCode("");
      return;
    }

    setBusyAction("cancel-enrollment");
    setErrorMessage(null);
    setNotice(null);
    try {
      const outcome = await discardPendingTotpEnrollment(enrollment.factorId, client);
      setEnrollment(null);
      setVerificationCode("");
      setNotice(outcome === "verified" ? "This authenticator was already verified." : "Authenticator setup canceled.");
      if (outcome === "verified") await refreshSecurityState();
    } catch (error) {
      setErrorMessage(operationMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function verifyAuthenticator() {
    const factorId = enrollment?.factorId ?? stepUpFactor;
    if (!factorId) return;

    setBusyAction("verify");
    setErrorMessage(null);
    setNotice(null);

    try {
      const challengeId = await createTotpChallenge(factorId, client);
      await verifyTotpChallenge({ factorId, challengeId, code: verificationCode }, client);
      setEnrollment(null);
      setVerificationCode("");
      setStepUpFactor(null);
      setNotice(reauthentication ? "Authenticator verification refreshed." : "Authenticator verified.");
      await refreshSecurityState();
      if (reauthentication) window.location.replace(reauthentication.returnPath);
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
      await unenrollTotpFactor(factorId, client);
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
      await revokeSessions(scope, client);
      setPendingRevocation(null);

      if (scope === "others") {
        setNotice("Other devices were signed out. This device stays signed in.");
      } else {
        window.location.replace(signedOutPath);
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
        primaryMethods={primaryMethods}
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
        {reauthentication && (
          <p className={styles.gateNote}>
            {reauthentication.purpose} requires a recent authenticator proof. Choose a verified authenticator below and enter a fresh 6-digit code.
          </p>
        )}

        <div className={styles.factorList} aria-live="polite">
          {totpFactors.length === 0 ? (
            <p className={styles.emptyState}>{loadState === "ready" ? "No authenticator app is set up yet." : "Authenticator status unavailable."}</p>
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
                  <div className={styles.actions}>
                    {(assurance.currentLevel !== "aal2" || reauthentication) && (
                      <button
                        className={styles.secondaryButton}
                        type="button"
                        onClick={() => { setStepUpFactor(factor.factorId); setVerificationCode(""); }}
                        disabled={busyAction !== null || enrollment !== null || stepUpFactor !== null}
                      >
                        {reauthentication && assurance.currentLevel === "aal2" ? "Refresh verification" : "Verify this session"}
                      </button>
                    )}
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={() => setPendingFactorRemoval(factor.factorId)}
                      disabled={busyAction !== null || assurance.currentLevel !== "aal2" || stepUpFactor !== null || enrollment !== null}
                    >
                      Remove
                    </button>
                  </div>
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
              disabled={busyAction !== null || enrollment !== null || stepUpFactor !== null}
              maxLength={64}
              autoComplete="off"
            />
          </label>

          {enrollment || stepUpFactor ? (
            <div className={styles.enrollmentMaterial}>
              {enrollment && (
                <>
                  <p className={styles.warning}>
                    Keep this setup code private. Do not save or share it in notes, screenshots or support messages.
                  </p>
                  <div className={styles.secretBlock}>
                    <span>Authenticator setup code</span>
                    <code>{enrollment.secret}</code>
                  </div>
                </>
              )}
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
                  onClick={() => void verifyAuthenticator()}
                  disabled={verificationCode.length !== 6 || busyAction !== null}
                >
                  {busyAction === "verify" ? "Verifying…" : "Verify app"}
                </button>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={() => void cancelAuthenticatorVerification()}
                  disabled={busyAction !== null}
                >
                  {busyAction === "cancel-enrollment" ? "Canceling…" : "Cancel"}
                </button>
              </div>
            </div>
          ) : (
            <button
              className={styles.primaryButton}
              type="button"
              onClick={() => void startEnrollment()}
              disabled={busyAction !== null || loadState !== "ready" || (totpFactors.length > 0 && assurance.currentLevel !== "aal2")}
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
