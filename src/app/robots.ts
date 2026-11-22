import type { MetadataRoute } from "next";
import { getPublisherSite } from "@/lib/config/publisher";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (await getPublisherSite()) {
    return { rules: {
      userAgent: "*",
      disallow: "/",
      allow: ["/$", "/learn$", "/learn/", "/ads.txt$", "/_next/static/"],
    } };
  }

  return { rules: { userAgent: "*", disallow: "/" } };
}
