"use client";

import { useActionState, useState } from "react";
import type { CustomerMfaSignInState } from "@/modules/identity/customer-mfa-sign-in";
import { completeCustomerMfaSignIn } from "../../actions";
import styles from "../../account.module.css";

const initialState: CustomerMfaSignInState = {};

export function AuthenticatorSignInForm({
  factors,
  returnTo,
}: {
  factors: readonly { id: string; label: string }[];
  returnTo: string;
}) {
  const [state, submit, pending] = useActionState(completeCustomerMfaSignIn, initialState);
  const [factorId, setFactorId] = useState(factors[0]?.id ?? "");
  const [code, setCode] = useState("");

  return (
    <form action={submit} aria-busy={pending} className={styles.authForm}>
      <input type="hidden" name="next" value={returnTo} />
      {factors.length === 1 ? (
        <input type="hidden" name="factorId" value={factorId} />
      ) : (
        <div className={styles.fieldGroup}>
          <div className={styles.fieldHeading}>
            <label htmlFor="account-factor">Authenticator</label>
            <span>Choose a verified app</span>
          </div>
          <select
            id="account-factor"
            name="factorId"
            value={factorId}
            onChange={(event) => setFactorId(event.currentTarget.value)}
            disabled={pending}
            required
          >
            {factors.map((factor) => (
              <option key={factor.id} value={factor.id}>{factor.label}</option>
            ))}
          </select>
        </div>
      )}

      <div className={styles.fieldGroup}>
        <div className={styles.fieldHeading}>
          <label htmlFor="account-authenticator-code">Authenticator code</label>
          <span>Final security step</span>
        </div>
        <input
          className={styles.codeInput}
          id="account-authenticator-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
          disabled={pending}
          required
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "authenticator-help authenticator-error" : "authenticator-help"}
        />
        <p id="authenticator-help" className={styles.fieldHint}>
          Open the authenticator app linked to this account and enter its current six-digit code.
        </p>
      </div>

      {state.error ? (
        <p id="authenticator-error" role="alert" className={styles.formAlert}>{state.error}</p>
      ) : null}

      <button
        className={styles.primaryAction}
        type="submit"
        disabled={pending || !factorId || code.length !== 6}
      >
        {pending ? "Verifying session…" : "Verify and open workspace"}
      </button>
    </form>
  );
}
