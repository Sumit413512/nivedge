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
  layout.includes(
    '<SiteHeader customerAuthEnabled={process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED === "true"} />'
  ),
  "Root layout must pass the reviewed server-side customer Auth enablement boolean into SiteHeader."
);

assert(
  /export function SiteHeader\(\{ customerAuthEnabled \}: \{ customerAuthEnabled: boolean \}\)/.test(header),
  "SiteHeader must receive explicit customer Auth availability rather than infer it from browser-visible configuration."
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
  "Public-header Auth network boundary passed: disabled customer Auth preserves account links without probing /api/account/session."
);
