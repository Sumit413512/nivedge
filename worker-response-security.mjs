// Final HTTP response policy for the existing OpenNext Worker. No requests, buffering,
// cookies, redirects or authorization decisions are generated here.
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000"
};

const under = (path, root) => path === root || path.startsWith(root + "/");

export function secureWorkerResponse(request, response) {
  // No WebSocket endpoints are mounted; do not attempt to clone an upgrade response.
  if (response.status === 101) return response;
  const path = new URL(request.url).pathname;
  const next = new Response(response.body, response);
  for (const [key,value] of Object.entries(securityHeaders)) next.headers.set(key,value);
  const authPath = ["/account","/register","/sign-in"].some(root=>under(path,root));
  if (authPath || next.headers.get("Referrer-Policy") === "no-referrer") next.headers.set("Referrer-Policy","no-referrer");
  else next.headers.set("Referrer-Policy","strict-origin-when-cross-origin");
  next.headers.delete("X-Powered-By");
  const developmentApi = under(path,"/api/development");
  if (authPath || developmentApi || ["/development","/app","/settings","/broker","/paper","/execution","/expert","/admin"].some(root=>under(path,root))) {
    next.headers.set("Cache-Control","private, no-store");
  }
  if (developmentApi) {
    const vary = (next.headers.get("Vary") ?? "").split(",").map(value=>value.trim()).filter(Boolean);
    if (!vary.includes("*") && !vary.some(value=>value.toLowerCase()==="cookie")) vary.push("Cookie");
    next.headers.set("Vary",vary.join(", "));
  }
  if (path === "/healthz") next.headers.set("Cache-Control","no-store");
  return next;
}
