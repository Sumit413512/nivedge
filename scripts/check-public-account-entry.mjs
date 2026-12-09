import { pathToFileURL } from "node:url";

const origin = "https://nivedge.net";

export function classifyAccountEntry(path, { status, location, html }) {
  if (status >= 300 && status < 400) {
    try {
      const target = new URL(location || "", origin);
      if (target.hostname === "vercel.com" && target.pathname === "/sso-api") {
        return "vercel_login";
      }
    } catch {
      // A malformed redirect is not a working account entry.
    }
    return "unexpected_redirect";
  }
  if (status !== 200) return "unexpected_status";
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  if (path === "/") {
    const link = (route) => new RegExp('<a\\b[^>]*\\bhref=["\']' + route + '(?:[?"\'])', "i").test(markup);
    return link("/sign-in") && link("/register") ? "entry_links_visible" : "entry_links_missing";
  }
  const hasForm = /<form\b/i.test(markup);
  const hasEmail = /<input\b[^>]*\btype=["']email["']/i.test(markup);
  if (hasForm && hasEmail) return "account_form_visible";
  if (/abuse-protection controls are finalized/i.test(markup)) return "app_auth_disabled";
  return "account_form_missing";
}

export async function checkPublicAccountEntry(fetchPage = fetch) {
  // Don't send cookies or authorization, don't follow redirects, and never submit
  // a form. A protected fetch would hide exactly the failure we're checking.
  return Promise.all(["/", "/register", "/sign-in"].map(async (path) => {
    try {
      const response = await fetchPage(origin + path, {
        redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(12_000),
      });
      const status = response.status;
      const location = response.headers.get("location");
      const html = status === 200 ? await response.text() : "";
      return { path, status, outcome: classifyAccountEntry(path, { status, location, html }) };
    } catch {
      return { path, status: null, outcome: "network_error" };
    }
  }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const results = await checkPublicAccountEntry();
  const passed = results.every(({ path, outcome }) =>
    outcome === (path === "/" ? "entry_links_visible" : "account_form_visible"));
  console.log(JSON.stringify({ passed, scope: "anonymous UI only; OTP and roles not tested", results }, null, 2));
  if (!passed) process.exitCode = 1;
}
