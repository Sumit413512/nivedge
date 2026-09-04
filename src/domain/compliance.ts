export type RegistrationType =
  | "research_analyst"
  | "research_entity"
  | "investment_adviser"
  | "other_permitted";

export type RegistrationStatus =
  | "pending_verification"
  | "active"
  | "expiring"
  | "expired"
  | "suspended"
  | "rejected";

export type PublicationPermissionStatus =
  | "disabled"
  | "review_required"
  | "enabled"
  | "suspended";

export interface RegulatoryIdentitySummary {
  id: string;
  legalName: string;
  registrationType: RegistrationType;
  registrationNumber: string;
  status: RegistrationStatus;
  validFrom?: string;
  validUntil?: string;
  lastVerifiedAt?: string;
}
