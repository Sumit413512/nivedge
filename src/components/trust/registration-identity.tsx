import type {
  PublicationPermissionStatus,
  RegulatoryIdentitySummary
} from "@/domain/compliance";
import styles from "./trust-primitives.module.css";

export interface RegistrationIdentityProps {
  identity: RegulatoryIdentitySummary;
  publicationPermission: PublicationPermissionStatus;
  sourceLabel?: string;
  disclosureHref?: string;
}

export function RegistrationIdentity({
  identity,
  publicationPermission,
  sourceLabel,
  disclosureHref
}: RegistrationIdentityProps) {
  return (
    <section className={styles.panel} aria-label="Regulatory identity">
      <div className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Regulatory identity</p>
          <h3 className={styles.title}>{identity.legalName}</h3>
        </div>
        <span className={styles.status}>{identity.status.replaceAll("_", " ")}</span>
      </div>
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Registration type</span><span className={styles.value}>{identity.registrationType.replaceAll("_", " ")}</span></div>
        <div className={styles.cell}><span className={styles.label}>Registration identifier</span><span className={styles.value}>{identity.registrationNumber}</span></div>
        <div className={styles.cell}><span className={styles.label}>Publication permission</span><span className={styles.value}>{publicationPermission.replaceAll("_", " ")}</span></div>
        <div className={styles.cell}><span className={styles.label}>Last verified</span><span className={styles.value}>{identity.lastVerifiedAt ?? "Verification timestamp unavailable"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Valid from</span><span className={styles.value}>{identity.validFrom ?? "Not supplied"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Valid until</span><span className={styles.value}>{identity.validUntil ?? "Not supplied"}</span></div>
      </div>
      {sourceLabel ? <p className={styles.message}>Source: {sourceLabel}</p> : null}
      {disclosureHref ? <p className={styles.message}><a href={disclosureHref}>Registration / disclosure detail</a></p> : null}
    </section>
  );
}
