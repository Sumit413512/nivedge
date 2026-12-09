import assert from "node:assert/strict";
import { classifyAccountEntry as classify, checkPublicAccountEntry } from "./check-public-account-entry.mjs";

const page = (status, html = "", location = null) => ({ status, html, location });
const cases = [
  ["/", page(302, "", "https://vercel.com/sso-api?nonce=synthetic"), "vercel_login"],
  ["/", page(302, "", "/sign-in"), "unexpected_redirect"],
  ["/", page(200, '<a href="/sign-in">Sign in</a><a href="/register">Create account</a>'), "entry_links_visible"],
  ["/", page(200, '<a href="/sign-in">Sign in</a>'), "entry_links_missing"],
  ["/register", page(200, '<script>"<form><input type=\'email\'></form>"</script> abuse-protection controls are finalized'), "app_auth_disabled"],
  ["/register", page(200, '<form><input name="email" type="email"></form>'), "account_form_visible"],
  ["/sign-in", page(200, '<form><input type="text"></form>'), "account_form_missing"],
  ["/sign-in", page(401), "unexpected_status"],
];
for (const [path, response, expected] of cases) assert.equal(classify(path, response), expected);
const out = await checkPublicAccountEntry(async (url, options) => {
  assert.equal(new URL(url).origin, "https://nivedge.net");
  assert.equal(options.redirect, "manual");
  assert.equal(options.credentials, "omit");
  return new Response("", { status: 302, headers: { location: "https://vercel.com/sso-api" } });
});
assert.deepEqual(out.map(({ outcome }) => outcome), Array(3).fill("vercel_login"));
console.log("9 anonymous account-entry cases passed.");
