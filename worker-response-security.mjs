import { createWorkerCorrelationId, isSafeWorkerCorrelationId, workerCorrelationHeaderName } from "./worker-correlation.mjs";
// Final HTTP response policy for the existing OpenNext Worker. No requests, buffering,
// cookies, redirects or authorization decisions are generated here.
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Permitted-Cross-Domain-Policies": "none"
};

const under = (path, root) => path === root || path.startsWith(root + "/");

export function secureWorkerResponse(request, response, correlationId = null) {
  // No WebSocket endpoints are mounted; do not attempt to clone an upgrade response.
  if (response.status === 101) return response;
  const rawPath = new URL(request.url).pathname;
  let path = rawPath;
  try { path = decodeURIComponent(rawPath); } catch { /* invalid path is handled by router */ }
  const next = new Response(response.body, response);
  for (const [key,value] of Object.entries(securityHeaders)) next.headers.set(key,value);
  const responseCorrelationId =
    correlationId === null ? createWorkerCorrelationId() : correlationId;
  if (!isSafeWorkerCorrelationId(responseCorrelationId)) {
    throw new TypeError("Invalid Worker correlation ID.");
  }
  next.headers.set(workerCorrelationHeaderName(), responseCorrelationId);
  // Conservative containment baseline; preserve any existing application CSP.
  next.headers.append("Content-Security-Policy","base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
  const authPath = ["/account","/register","/sign-in"].some(root=>under(path,root));
  const privatePath = authPath || ["/api/development","/development","/app","/settings","/broker","/paper","/paper-trades","/execution","/expert","/admin"].some(root=>under(path,root));
  const sensitive = privatePath || next.headers.has("Set-Cookie") || request.headers.has("Authorization");
  if (sensitive || next.headers.get("Referrer-Policy") === "no-referrer") next.headers.set("Referrer-Policy","no-referrer");
  else next.headers.set("Referrer-Policy","strict-origin-when-cross-origin");
  next.headers.delete("X-Powered-By");
  if (sensitive) {
    next.headers.set("Cache-Control","private, no-store");
    // CDN-specific directives may take precedence over Cache-Control.
    for (const key of ["CDN-Cache-Control", "Cloudflare-CDN-Cache-Control", "Surrogate-Control"]) next.headers.set(key, "no-store");
    const vary = (next.headers.get("Vary") ?? "").split(",").map(value=>value.trim()).filter(Boolean);
    if (!vary.includes("*") && !vary.some(value=>value.toLowerCase()==="cookie")) vary.push("Cookie");
    next.headers.set("Vary",vary.join(", "));
  }
  if (path === "/healthz") next.headers.set("Cache-Control","no-store");
  return next;
}
