// Development-only, pre-authentication load shedding. Not an authorization
// check, financial quota, or global transactional counter.
const WINDOW_SECONDS = 60;
const DECISION_TIMEOUT_MS = 1000;

export function privateMutationScope(request) {
  if (request.method !== "POST") return null;
  let path;
  try { path = decodeURIComponent(new URL(request.url).pathname); }
  catch { return null; }
  path = path.replace(/\/+$/, "");
  if (path === "/api/development/profile") return "profile";
  if (path === "/api/development/paper") return "paper";
  return null;
}

function denied(status) {
  return Response.json(
    { error: status === 429 ? "rate_limited" : "service_unavailable" },
    { status, headers: { "Cache-Control": "private, no-store", "Retry-After": String(status === 429 ? WINDOW_SECONDS : 1) } }
  );
}

export async function privateMutationAbuseResponse(request, env) {
  const scope = privateMutationScope(request);
  if (!scope || env?.NIVEDGE_EDGE_ABUSE_ENABLED !== "true") return null;

  // Use the Cloudflare-provided connecting IP only at this Worker boundary.
  // Do not trust caller-controlled forwarded headers, cookies or user IDs.
  // Shared IPs may affect legitimate users; this is a coarse abuse brake.
  const ip = request.headers.get("cf-connecting-ip");
  const limiter = env.NIVEDGE_PRIVATE_MUTATION_LIMIT;
  if (!ip || ip.length > 45 || !/^[0-9a-fA-F:.]+$/.test(ip) || typeof limiter?.limit !== "function") return denied(503);
  let timer;
  try {
    const result = await Promise.race([
      limiter.limit({ key: "nivedge:dev:" + scope + ":" + ip.toLowerCase() }),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), DECISION_TIMEOUT_MS); })
    ]);
    if (result?.success === true) return null;
    if (result?.success === false) return denied(429);
    return denied(503);
  } catch {
    return denied(503);
  } finally {
    clearTimeout(timer);
  }
}
