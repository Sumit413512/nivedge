import { isIP } from "node:net";

const under = (path, root) => path === root || path.startsWith(root + "/");
const authRoots = ["/register", "/sign-in", "/account"];
const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function requestBudgetClass(request) {
  let path;
  try { path = decodeURIComponent(new URL(request.url).pathname); }
  catch { return null; }
  if (under(path, "/api/development")) {
    return readMethods.has(request.method) ? "read" : "write";
  }
  if (!readMethods.has(request.method) &&
      (under(path, "/development") || authRoots.some(root => under(path, root)))) return "write";
  return null;
}

function deny(status) {
  return Response.json(
    { error: status === 429 ? "rate_limited" : "service_unavailable" },
    { status, headers: { "Cache-Control": "private, no-store", "Retry-After": status === 429 ? "60" : "5" } }
  );
}

/**
 * Coarse Cloudflare-location abuse control, before application authentication.
 * Never use caller-provided forwarding headers or log IPs. This is not an
 * account quota, an authorization check, or an execution/idempotency control.
 */
export async function checkEdgeRequestBudget(request, env) {
  const kind = requestBudgetClass(request);
  if (!kind || env?.NIVEDGE_EDGE_ABUSE_ENABLED === undefined || env.NIVEDGE_EDGE_ABUSE_ENABLED === "false") return null;
  if (env.NIVEDGE_EDGE_ABUSE_ENABLED !== "true") return deny(503);
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || !isIP(ip)) return deny(503);
  const binding = kind === "read" ? env?.NIVEDGE_READ_BUDGET : env?.NIVEDGE_WRITE_BUDGET;
  if (typeof binding?.limit !== "function") return deny(503);
  // A deployment hostname scopes preview traffic away from stable development.
  const key = "nivedge:" + new URL(request.url).hostname + ":" + kind + ":" + ip;
  let timer;
  try {
    const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(null), 1000); });
    const result = await Promise.race([binding.limit({ key }), timeout]);
    if (result?.success === true) return null;
    return deny(result?.success === false ? 429 : 503);
  } catch {
    return deny(503);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
