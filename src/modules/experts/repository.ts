import type { PublicationPermissionStatus, RegulatoryIdentitySummary } from "@/domain/compliance";

/** Public projection only. Internal compliance source records are intentionally excluded. */
export interface PublicExpertSummary {
  id: string;
  publicSlug: string;
  displayName: string;
  organizationName: string;
  regulatoryIdentity: RegulatoryIdentitySummary;
  publicationPermission: PublicationPermissionStatus;
  sourceLabel?: string;
}

export interface ExpertDirectoryRepository {
  listApprovedPublicExperts(): Promise<readonly PublicExpertSummary[]>;
  findApprovedPublicExpertById(id: string): Promise<PublicExpertSummary | null>;
  findApprovedPublicExpertBySlug(slug: string): Promise<PublicExpertSummary | null>;
}
