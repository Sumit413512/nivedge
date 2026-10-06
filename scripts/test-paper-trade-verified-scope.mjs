import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-verified-scope-")
);

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const outputDir = join(tempDir, "out");
  const testTsconfig = join(tempDir, "tsconfig.json");

  // Extend the real NIVEDGE TypeScript configuration so strictness and @/*
  // path aliases match the application. For this focused runtime test only,
  // switch emit/module resolution to the supported NodeNext pair; production
  // continues to use the project's bundler/noEmit configuration unchanged.
  writeFileSync(
    testTsconfig,
    JSON.stringify(
      {
        extends: resolve("tsconfig.json"),
        compilerOptions: {
          noEmit: false,
          incremental: false,
          module: "nodenext",
          moduleResolution: "nodenext",
          outDir: outputDir,
          rootDir: resolve("src"),
          plugins: []
        },
        include: [
          resolve(
            "src/modules/paper-trading/verified-read-scope.ts"
          )
        ],
        exclude: [resolve("node_modules")]
      },
      null,
      2
    )
  );

  const compile = spawnSync(
    tscBinary,
    ["--project", testTsconfig],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Paper Trade verified-scope compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const compiledModulePath = join(
    outputDir,
    "modules",
    "paper-trading",
    "verified-read-scope.js"
  );
  const { createPaperTradeReadScopeFromVerifiedIdentity } = require(
    compiledModulePath
  );

  const scope = createPaperTradeReadScopeFromVerifiedIdentity({
    userId: "user-001",
    email: "trader@example.com",
    assuranceLevel: "aal1",
    authenticationMethods: [
      { method: "password", timestamp: 1 }
    ],
    appMetadata: {
      role: "trader",
      internal_flag: "must-not-flow-to-paper-scope"
    }
  });

  assert(
    Object.isFrozen(scope),
    "Paper Trade read scope should be immutable after verified identity conversion."
  );
  assert(
    scope.userId === "user-001" &&
      Object.keys(scope).length === 1,
    "Paper Trade read scope must carry only the verified subject userId."
  );
  assert(
    !("email" in scope) &&
      !("appMetadata" in scope) &&
      !("assuranceLevel" in scope),
    "Paper Trade read scope must not copy unrelated identity claims."
  );

  assertTypeError(
    () =>
      createPaperTradeReadScopeFromVerifiedIdentity({
        userId: "   ",
        assuranceLevel: "aal1",
        authenticationMethods: [],
        appMetadata: {}
      }),
    /identity\.userId/
  );

  assertTypeError(
    () => createPaperTradeReadScopeFromVerifiedIdentity(null),
    /already verified identity object/
  );

  const source = readFileSync(
    "src/modules/paper-trading/verified-read-scope.ts",
    "utf8"
  );
  const compiled = readFileSync(compiledModulePath, "utf8");

  assert(
    source.includes('import type { VerifiedIdentity }'),
    "Paper Trade verified scope must reuse the existing VerifiedIdentity type contract."
  );
  assert(
    !compiled.includes("identity/auth-context"),
    "Type-only VerifiedIdentity reuse must not pull Supabase Auth runtime into the Paper Trade scope adapter."
  );

  for (const forbidden of [
    "createSupabaseServerClient",
    "getVerifiedIdentity(",
    "requireVerifiedIdentity(",
    "cookies(",
    "headers(",
    "createClient(",
    "supabase.",
    "fetch(",
    "Date.now",
    "Math.random"
  ]) {
    assert(
      !source.includes(forbidden),
      `Verified Paper Trade scope adapter must not authenticate or activate runtime infrastructure itself: ${forbidden}`
    );
  }

  assert(
    !source.includes('"aal2"') && !source.includes('"aal1"'),
    "Read-only Paper Trade scope adapter must not invent a new assurance-level policy."
  );

  console.log(
    "Paper Trade verified-scope tests passed: only verified subject userId crosses into the read loader, unrelated claims are dropped, invalid subjects fail closed, strict project aliases compile, and no Supabase/Auth runtime is activated by the adapter."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
