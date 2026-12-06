import "server-only";

import { cache } from "react";

import { createPublicMarketplaceReadModel } from "./public-read-model";

/**
 * React server cache is request-scoped. It deduplicates repeated public read-model
 * work during one server render (for example generateMetadata + page) without
 * retaining records across visitors, accounts, deployments or market-data updates.
 */
const getPublicMarketplaceReadModel = cache(() =>
  createPublicMarketplaceReadModel()
);

export const listPublicExperts = cache(() =>
  getPublicMarketplaceReadModel().listExperts()
);

export const findPublicExpertBySlug = cache((slug: string) =>
  getPublicMarketplaceReadModel().findExpertBySlug(slug)
);

export const listPublicOpportunities = cache(() =>
  getPublicMarketplaceReadModel().listOpportunities()
);

export const findPublicOpportunityVersion = cache((versionId: string) =>
  getPublicMarketplaceReadModel().findOpportunityVersion(versionId)
);
