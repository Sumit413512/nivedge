import { headers } from "next/headers";

export async function getPublisherSite() {
  const requestHost = (await headers()).get("host")?.toLowerCase();
  const host = process.env.NIVEDGE_PUBLISHER_HOST?.trim().toLowerCase();
  if (!host || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) {
    return null;
  }

  if (requestHost !== host) return null;

  const publisher = process.env.NIVEDGE_ADSENSE_PUBLISHER_ID?.trim() ?? "";
  return {
    origin: `https://${host}`,
    publisherId: /^pub-[0-9]{16}$/.test(publisher) ? publisher : null,
  };
}

export async function getLearningMetadata(path: string) {
  const site = await getPublisherSite();
  return site ? {
    robots: { index: true, follow: true },
    alternates: { canonical: `${site.origin}${path}` },
  } : {};
}
