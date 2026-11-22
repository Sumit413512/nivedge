import { getPublisherSite } from "@/lib/config/publisher";

export async function GET() {
  const site = await getPublisherSite();
  const headers = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  };
  if (!site?.publisherId) return new Response("Not found\n", { status: 404, headers });

  return new Response(`google.com, ${site.publisherId}, DIRECT, f08c47fec0942fa0\n`, { headers });
}
