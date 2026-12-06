import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-auth-loopback-env-"));
const keys = [
  "NODE_ENV",
  "NEXT_PUBLIC_APP_ENV",
  "NEXT_PUBLIC_SITE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NIVEDGE_CUSTOMER_AUTH_ENABLED",
  "NIVEDGE_TURNSTILE_SITE_KEY"
];
const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

function restore() {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compiled = spawnSync(tsc, [
    "src/lib/config/env.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--types", "node",
    "--typeRoots", resolve("node_modules/@types"),
    "--skipLibCheck",
    "--strict",
    "--ignoreConfig"
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(
    compiled.status,
    0,
    "Environment boundary compilation failed.\n" +
      (compiled.stdout ?? "") +
      (compiled.stderr ?? "")
  );

  const envModule = createRequire(import.meta.url)(join(temp, "lib/config/env.js"));
  const {
    getLoopbackCustomerAuthRehearsal,
    getPublicEnv,
    getSupabasePublicConfig
  } = envModule;

  const valid = () => {
    process.env.NODE_ENV = "development";
    process.env.NEXT_PUBLIC_APP_ENV = "nivedge-auth-rehearsal";
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:41001";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:41002";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_rehearsal_fixture";
    process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED = "true";
    process.env.NIVEDGE_TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  };

  valid();
  assert.deepEqual(
    getLoopbackCustomerAuthRehearsal("127.0.0.1:41001"),
    {
      origin: "http://127.0.0.1:41001",
      turnstileSiteKey: "1x00000000000000000000AA"
    }
  );
  assert.equal(getPublicEnv().siteUrl, "http://127.0.0.1:41001");
  assert.equal(getPublicEnv().supabaseUrl, "http://127.0.0.1:41002");
  assert.equal(getSupabasePublicConfig().url, "http://127.0.0.1:41002");

  const invalidCases = [
    ["NODE_ENV", "production"],
    ["NEXT_PUBLIC_APP_ENV", "nivedge-production"],
    ["NEXT_PUBLIC_SITE_URL", "http://localhost:41001"],
    ["NEXT_PUBLIC_SITE_URL", "http://127.0.0.1"],
    ["NEXT_PUBLIC_SITE_URL", "http://127.0.0.1:41001/path"],
    ["NEXT_PUBLIC_SITE_URL", "https://127.0.0.1:41001"],
    ["NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.2:41002"],
    ["NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:41001"],
    ["NIVEDGE_CUSTOMER_AUTH_ENABLED", "false"],
    ["NIVEDGE_TURNSTILE_SITE_KEY", "not-the-reviewed-dummy-key"]
  ];
  for (const [key, value] of invalidCases) {
    valid();
    process.env[key] = value;
    assert.equal(
      getLoopbackCustomerAuthRehearsal("127.0.0.1:41001"),
      null,
      `Rehearsal must reject invalid ${key}=${value}`
    );
  }

  valid();
  assert.equal(
    getLoopbackCustomerAuthRehearsal("127.0.0.1:41003"),
    null,
    "Request Host must exactly match the configured loopback app origin."
  );

  const source = readFileSync("src/lib/config/env.ts", "utf8");
  assert.ok(
    source.includes('parsed.hostname !== "127.0.0.1"') &&
      source.includes('process.env.NODE_ENV !== "development"') &&
      source.includes('origin.port === supabase.port') &&
      source.includes('host !== origin.host'),
    "Dynamic rehearsal gate must retain exact loopback, development, port-separation and Host checks."
  );
  assert.ok(
    !source.includes('customerRehearsalOrigin = "http://127.0.0.1:55535"') &&
      !source.includes('customerRehearsalSupabase = "http://127.0.0.1:55531"'),
    "Application rehearsal gate must not regress to fixed ports."
  );

  console.log(
    "Customer Auth dynamic loopback tests passed: arbitrary ports are allowed only inside the exact development-only 127.0.0.1 rehearsal boundary."
  );
} finally {
  restore();
  rmSync(temp, { recursive: true, force: true });
}
