import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-project-isolation-"));
const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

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

  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://cnpsvfpcxbrygynihlxs.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_blocked_project_test";

  let blocked = false;
  try {
    getSupabasePublicConfig();
  } catch (error) {
    blocked = /contains PlaceAI data/.test(String(error));
  }
  assert(blocked, "Nivedge must reject the known PlaceAI Supabase project.");
  assert(hasSupabasePublicConfig() === false, "Blocked PlaceAI Supabase config must never be reported as usable.");

  let publicEnvBlocked = false;
  try {
    getPublicEnv();
  } catch (error) {
    publicEnvBlocked = /blocked Supabase project/.test(String(error));
  }
  assert(publicEnvBlocked, "Public env access must also reject the known PlaceAI Supabase project.");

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

  console.log("Project isolation tests passed: PlaceAI Supabase is blocked, unsafe URL shapes are rejected, and clean dedicated/custom-domain origins remain eligible.");
} finally {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;

  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;

  rmSync(tempDir, { recursive: true, force: true });
}
