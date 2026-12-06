import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-project-isolation-"));
const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

const isolation = JSON.parse(readFileSync("config/project-isolation.json", "utf8"));
const forbiddenSupabaseProjectRefs = isolation.forbidden_supabase_project_refs;

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/lib/config/env.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--ignoreConfig",
      "--types",
      "node"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Project-isolation config compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    getPublicEnv,
    getSupabasePublicConfig,
    hasSupabasePublicConfig
  } = require(join(tempDir, "env.js"));

  assert(
    Array.isArray(forbiddenSupabaseProjectRefs) && forbiddenSupabaseProjectRefs.length > 0,
    "NIVEDGE isolation contract must list explicitly forbidden external Supabase projects."
  );

  for (const projectRef of forbiddenSupabaseProjectRefs) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${projectRef}.supabase.co`;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_blocked_project_test";

    let blocked = false;
    try {
      getSupabasePublicConfig();
    } catch (error) {
      blocked = /must never be used by Nivedge/.test(String(error));
    }
    assert(blocked, `Nivedge must reject forbidden external Supabase project ${projectRef}.`);
    assert(
      hasSupabasePublicConfig() === false,
      `Forbidden external Supabase project ${projectRef} must never be reported as usable.`
    );

    let publicEnvBlocked = false;
    try {
      getPublicEnv();
    } catch (error) {
      publicEnvBlocked = /blocked Supabase project/.test(String(error));
    }
    assert(
      publicEnvBlocked,
      `Public env access must also reject forbidden external Supabase project ${projectRef}.`
    );
  }

  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://nivedgeisolatedexample.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nivedge_isolation_test";

  const allowed = getSupabasePublicConfig();
  assert(
    allowed.url === "https://nivedgeisolatedexample.supabase.co",
    "A different HTTPS Supabase project URL should remain eligible for Nivedge."
  );
  assert(
    allowed.publishableKey === "sb_publishable_nivedge_isolation_test",
    "Allowed Nivedge publishable key was not preserved."
  );
  assert(hasSupabasePublicConfig() === true, "Eligible dedicated Supabase config should be reported as usable.");

  const invalidOrigins = [
    ["https://user:password@nivedgeisolatedexample.supabase.co", /embedded credentials/, "embedded credentials"],
    ["https://nivedgeisolatedexample.supabase.co/rest/v1", /origin-only URL/, "service path"],
    ["https://nivedgeisolatedexample.supabase.co?tenant=nivedge", /origin-only URL/, "query string"],
    ["https://nivedgeisolatedexample.supabase.co#auth", /origin-only URL/, "fragment"]
  ];

  for (const [candidate, expectedError, label] of invalidOrigins) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = candidate;
    let rejected = false;

    try {
      getSupabasePublicConfig();
    } catch (error) {
      rejected = expectedError.test(String(error));
    }

    assert(rejected, `Nivedge must reject a Supabase URL containing ${label}.`);
    assert(hasSupabasePublicConfig() === false, `Supabase config containing ${label} must not be reported as usable.`);
  }

  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://api.nivedge.example/";
  const customDomain = getSupabasePublicConfig();
  assert(
    customDomain.url === "https://api.nivedge.example",
    "A clean HTTPS custom-domain origin must remain eligible for a dedicated Nivedge Supabase project."
  );

  process.env.NEXT_PUBLIC_SITE_URL = "https://www.nivedge.example/";
  const productionSite = getPublicEnv();
  assert(
    productionSite.siteUrl === "https://www.nivedge.example",
    "A clean HTTPS site origin must be canonicalized and accepted."
  );

  for (const localOrigin of ["http://localhost:3000/", "http://127.0.0.1:3000/"]) {
    process.env.NEXT_PUBLIC_SITE_URL = localOrigin;
    const localEnv = getPublicEnv();
    assert(
      localEnv.siteUrl === localOrigin.replace(/\/$/, ""),
      `Local development origin ${localOrigin} should remain eligible.`
    );
  }

  const invalidSiteOrigins = [
    ["http://nivedge.example", /must use https outside localhost\/loopback development/, "non-local HTTP"],
    ["https://user:password@nivedge.example", /embedded credentials/, "embedded credentials"],
    ["https://nivedge.example/auth/callback", /origin-only URL/, "path"],
    ["https://nivedge.example?source=preview", /origin-only URL/, "query string"],
    ["https://nivedge.example#login", /origin-only URL/, "fragment"]
  ];

  for (const [candidate, expectedError, label] of invalidSiteOrigins) {
    process.env.NEXT_PUBLIC_SITE_URL = candidate;
    let rejected = false;

    try {
      getPublicEnv();
    } catch (error) {
      rejected = expectedError.test(String(error));
    }

    assert(rejected, `Nivedge must reject NEXT_PUBLIC_SITE_URL containing ${label}.`);
  }

  console.log("Environment boundary tests passed: every forbidden external Supabase project is blocked, Supabase/site URLs fail closed on unsafe shapes, and clean NIVEDGE production/local origins remain eligible.");
} finally {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;

  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;

  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;

  rmSync(tempDir, { recursive: true, force: true });
}
