import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const [baseUrl, fixturePath, reportPath] = process.argv.slice(2);
assert.ok(["http://127.0.0.1:3100", "https://nivedge.jagtapsumit192005.workers.dev"].includes(baseUrl), "Unapproved test destination");
assert.ok(fixturePath && reportPath, "Provide private fixture input and sanitized report output paths");
const config = JSON.parse(readFileSync("config/development-supabase.json", "utf8"));
assert.equal(config.url, "https://pnnnujpxugsuiqmcatcz.supabase.co");
const fixtures = JSON.parse(readFileSync(fixturePath, "utf8")).users;
assert.equal(fixtures.length, 3);
const results = [];
const record = (name, condition) => { assert.ok(condition, name); results.push({ name, passed: true }); };
const contexts = [];
function context() {
  const jar = new Map();
  const client = createServerClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false },
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cookies) => cookies.forEach(({ name, value }) => value ? jar.set(name, value) : jar.delete(name)) }
  });
  const ctx = { client, jar, token: null };
  contexts.push(ctx);
  return ctx;
}
function cookieHeader(jar) { return [...jar].map(([k, v]) => `${k}=${v}`).join("; "); }
async function api(ctx, options = {}) {
  const response = await fetch(`${baseUrl}/api/development/profile`, { ...options, headers: { ...(ctx ? { Cookie: cookieHeader(ctx.jar) } : {}), ...options.headers }, redirect: "manual" });
  record(`private response ${options.method ?? "GET"} ${results.length}`, /private/.test(response.headers.get("cache-control") ?? "") && /no-store/.test(response.headers.get("cache-control") ?? ""));
  return { response, body: await response.json() };
}
async function rest(ctx, path, options = {}) {
  return fetch(`${config.url}/rest/v1/${path}`, { ...options, headers: { apikey: config.publishableKey, ...(ctx ? { Authorization: `Bearer ${ctx.token}` } : {}), ...options.headers } });
}
const post = (value, origin = baseUrl) => ({ method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(value) });

function applyCookies(jar, response) {
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(";", 1)[0];
    const split = pair.indexOf("=");
    const name = pair.slice(0, split);
    const value = pair.slice(split + 1);
    if (value) jar.set(name, value); else jar.delete(name);
  }
}

async function submitForm(html, jar, values = {}) {
  const action = html.match(/name="(\$ACTION_ID_[^"]+)"/);
  assert.ok(action, "Missing rendered server-action form");
  const form = new FormData();
  form.set(action[1], "");
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  const response = await fetch(`${baseUrl}/development`, { method: "POST", headers: { Origin: baseUrl, Cookie: cookieHeader(jar) }, body: form, redirect: "manual" });
  applyCookies(jar, response);
  return response;
}

try {
  const page = await fetch(`${baseUrl}/development`);
  const html = await page.text();
  record("enabled sign-in page and real server-action form", page.status === 200 && html.includes('name="password"') && html.includes("$ACTION_ID_"));
  const formJar = new Map();
  const formLogin = await submitForm(html, formJar, { email: fixtures[0].email, password: fixtures[0].password });
  record("real server-action sign-in redirects", formLogin.status === 303 && (formLogin.headers.get("location") ?? "").endsWith("/development"));
  const authCookies = formLogin.headers.getSetCookie().filter((c) => c.startsWith("sb-"));
  record("SSR session cookies set with SameSite", authCookies.length > 0 && authCookies.every((c) => /samesite=lax/i.test(c)));
  if (baseUrl.startsWith("https:")) record("deployed Auth cookies are Secure", authCookies.every((c) => /;\s*secure(?:;|$)/i.test(c)));
  const signedPage = await fetch(`${baseUrl}/development`, { headers: { Cookie: cookieHeader(formJar) } });
  const signedHtml = await signedPage.text();
  record("SSR signed-in page", signedPage.status === 200 && signedHtml.includes("Signed in as") && signedHtml.includes("Your profile"));
  const formLogout = await submitForm(signedHtml, formJar);
  record("real server-action sign-out redirects", formLogout.status === 303);
  const formApi = await fetch(`${baseUrl}/api/development/profile`, { headers: { Cookie: cookieHeader(formJar) } });
  record("server-action sign-out removes application session", formApi.status === 401);
  record("signed-out API denied", (await api(null)).response.status === 401);
  const invalid = createClient(config.url, config.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  record("invalid password denied by Auth", !!(await invalid.auth.signInWithPassword({ email: fixtures[0].email, password: "invalid-test-password" })).error);
  for (const fixture of fixtures) {
    const ctx = context();
    const result = await ctx.client.auth.signInWithPassword({ email: fixture.email, password: fixture.password });
    record(`Auth password sign-in ${contexts.length}`, !result.error && result.data.user?.id === fixture.id && !!result.data.session);
    ctx.token = result.data.session.access_token;
  }
  const [owner, other, unapproved] = contexts;
  record("unapproved account denied by application", (await api(unapproved)).response.status === 403);
  let result = await api(owner, post({ display_name: "Development owner" }));
  record(`owner profile insert/update (HTTP ${result.response.status}, ${result.body.error ?? "ok"})`, result.response.status === 200 && result.body.profile.id === fixtures[0].id && result.body.profile.display_name === "Development owner");
  result = await api(owner, post({ display_name: "Updated owner" }));
  record("owner column-limited profile update", result.response.status === 200 && result.body.profile.display_name === "Updated owner");
  result = await api(other);
  record("other account cannot read owner via application", result.response.status === 200 && (result.body.profile === null || result.body.profile.id === fixtures[1].id));
  const cross = await rest(other, `profiles?id=eq.${fixtures[0].id}&select=id,display_name`);
  record("Data API cross-user read hidden", cross.status === 200 && (await cross.json()).length === 0);
  const crossUpdate = await rest(other, `profiles?id=eq.${fixtures[0].id}`, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify({ display_name: "Cross-user mutation" }) });
  record("Data API cross-user update affects no rows", crossUpdate.status === 200 && (await crossUpdate.json()).length === 0);
  const anon = await rest(null, "profiles?select=id");
  record("Data API anonymous profile read denied", anon.status === 401 || anon.status === 403);
  const terms = await rest(null, "terms_versions?select=id,status");
  record("Data API legal schema cache ready", terms.status === 200 && Array.isArray(await terms.json()));
  for (const [label, value] of [
    ["owner injection", { display_name: "Denied", id: fixtures[1].id }],
    ["timestamp injection", { display_name: "Denied", updated_at: "2026-10-20T00:00:00Z" }],
    ["invalid type", { display_name: 42 }], ["blank name", { display_name: "   " }], ["long name", { display_name: "a".repeat(121) }]
  ]) record(`profile ${label} rejected`, (await api(owner, post(value))).response.status === 400);
  record("cross-origin mutation denied", (await api(owner, post({ display_name: "Denied" }, "https://untrusted.example"))).response.status === 403);
  record("missing origin denied", (await api(owner, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"display_name":"Denied"}' })).response.status === 403);
  record("oversized body rejected", (await api(owner, post({ display_name: "x".repeat(3000) }))).response.status === 413);
  record("malformed JSON rejected", (await api(owner, { method: "POST", headers: { "Content-Type": "application/json", Origin: baseUrl }, body: "{" })).response.status === 400);
  record("non-JSON media rejected", (await api(owner, { method: "POST", headers: { "Content-Type": "text/plain", Origin: baseUrl }, body: "test" })).response.status === 415);
  result = await api(owner);
  record("denial tests preserved owner record", result.body.profile.display_name === "Updated owner");
  const refreshed = await owner.client.auth.refreshSession();
  record("Auth session refresh", !refreshed.error && refreshed.data.user?.id === fixtures[0].id);
  record("refreshed SSR cookie accepted", (await api(owner)).response.status === 200);
  const oldRefresh = refreshed.data.session.refresh_token;
  await owner.client.auth.signOut({ scope: "local" });
  record("signed-out SSR cookie denied", (await api(owner)).response.status === 401);
  const afterSignOut = await invalid.auth.refreshSession({ refresh_token: oldRefresh });
  record("signed-out refresh token rejected", !!afterSignOut.error);
  const report = { date: new Date().toISOString(), target: baseUrl, project_ref: "pnnnujpxugsuiqmcatcz", passed: true, assertions: results.length, results };
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
  console.log(`Development Auth/HTTP tests passed: ${results.length} assertions. Credentials/tokens are excluded from the report.`);
} finally {
  await Promise.allSettled(contexts.map((ctx) => ctx.client.auth.signOut({ scope: "local" })));
}
