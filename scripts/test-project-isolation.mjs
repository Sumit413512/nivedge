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

  console.log("Project isolation tests passed: PlaceAI Supabase is blocked and a distinct Nivedge project remains eligible.");
} finally {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;

  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;

  rmSync(tempDir, { recursive: true, force: true });
}
