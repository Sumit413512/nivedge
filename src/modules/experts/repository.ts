import type { RegistrationType } from "@/domain/compliance";

/** Public projection only. Internal compliance source records are intentionally excluded. */
export interface PublicExpertSummary {
  id: string;
  displayName: string;
  organizationName: string;
  registrationType: RegistrationType;
  registrationNumber: string;
}

export interface ExpertDirectoryRepository {
  listApprovedPublicExperts(): Promise<readonly PublicExpertSummary[]>;
  findApprovedPublicExpertById(id: string): Promise<PublicExpertSummary | null>;
}
