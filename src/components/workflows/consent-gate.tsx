import { useId } from "react";
import styles from "./workflow-primitives.module.css";

export interface ConsentGateProps {
  fieldName: string;
  documentTitle: string;
  version: string;
  effectiveDate: string;
  acknowledgement: string;
}

export function ConsentGate({ fieldName, documentTitle, version, effectiveDate, acknowledgement }: ConsentGateProps) {
  const id = useId();

  return (
    <fieldset className={styles.consent}>
      <legend className={styles.title}>{documentTitle}</legend>
      <p className={styles.consentMeta}>Version {version} · effective {effectiveDate}</p>
      <label className={styles.consentLabel} htmlFor={id}>
        <input id={id} name={fieldName} type="checkbox" value="accepted" required />
        <span>{acknowledgement}</span>
      </label>
      <p className={styles.consentRequired}>Required. Consent is never pre-selected and must be recorded against this exact legal-document version.</p>
    </fieldset>
  );
}
