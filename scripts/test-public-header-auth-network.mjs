import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

const layout = readFileSync("src/app/layout.tsx", "utf8");
const header = readFileSync("src/components/site-header.tsx", "utf8");
const performanceSmoke = readFileSync("scripts/smoke-browser-performance.mjs", "utf8");

assert(
  layout.includes('process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED === "true"') &&
    layout.includes('process.env.NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED === "true"') &&
    layout.includes("customerAuthEnabled={publicAuthEnabled || protectedAcceptanceEnabled}") &&
    layout.includes("customerRegistrationEnabled={publicAuthEnabled}"),
  "Root layout must expose sign-in-only acceptance without exposing registration."
);

assert(
  header.includes("customerAuthEnabled,") &&
    header.includes("customerRegistrationEnabled,") &&
    header.includes("customerRegistrationEnabled: boolean") &&
    header.includes("customerRegistrationEnabled && ("),
  "SiteHeader must receive separate server-side sign-in and registration availability boundaries."
);

assert(
  header.includes("if (!customerAuthEnabled || isolatedProductRehearsal) return;"),
  "SiteHeader must not call the session endpoint when customer Auth is disabled or during isolated product rehearsal."
);

assert(
  header.includes("[customerAuthEnabled, isolatedProductRehearsal, path]"),
  "The session-probe effect must track the explicit Auth availability boundary."
);

assert(
  !header.includes("NEXT_PUBLIC_NIVEDGE_CUSTOMER_AUTH_ENABLED"),
  "Customer Auth enablement must not be duplicated into a new NEXT_PUBLIC environment variable."
);

assert(
  performanceSmoke.includes('NIVEDGE_CUSTOMER_AUTH_ENABLED: "false"') &&
    performanceSmoke.includes("sessionProbeRequests: 0") &&
    performanceSmoke.includes('url.pathname === "/api/account/session"') &&
    performanceSmoke.includes("metrics.sessionProbeRequests = sessionProbeRequests") &&
    performanceSmoke.includes("must not request /api/account/session when customer Auth is disabled"),
  "Production-browser performance acceptance must prove that Auth-disabled public routes make zero session-status requests."
);

console.log(
  "Public-header Auth network boundary passed: protected acceptance can expose sign-in without registration, while disabled Auth still avoids session probes."
);
