import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
const tempDir = mkdtempSync(join(tmpdir(), "nivedge-broker-auth-url-"));
const outDir = join(tempDir, "out");
const repoRoot = process.cwd();
const tsconfigPath = join(tempDir, "tsconfig.json");

try {
  writeFileSync(tsconfigPath, JSON.stringify({
    extends: resolve(repoRoot, "tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      incremental: false,
      module: "Node16",
      moduleResolution: "Node16",
      rootDir: repoRoot,
      outDir
    },
    files: [resolve(repoRoot, "src/modules/brokers/provider-authorization-url.ts")],
    include: [],
    exclude: []
  }, null, 2));

  const tscBinary = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compile = spawnSync(tscBinary, ["-p", tsconfigPath], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  if (compile.error) throw compile.error;
  assert(compile.status === 0, `Broker auth URL compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`);

  const require = createRequire(import.meta.url);
  const {
    buildUpstoxAuthorizationUrl,
    buildZerodhaAuthorizationUrl
  } = require(join(outDir, "src", "modules", "brokers", "provider-authorization-url.js"));

  const state = "abcdefghijklmnopqrstuvwxyzABCDEF1234567890_-";
  const upstox = new URL(buildUpstoxAuthorizationUrl({
    clientId: "nivedge_client",
    redirectUri: "https://nivedge.example/broker/callback/upstox",
    state
  }));
  assert(upstox.origin === "https://api.upstox.com", "Upstox authorization host drifted.");
  assert(upstox.pathname === "/v2/login/authorization/dialog", "Upstox authorization path drifted.");
  assert(upstox.searchParams.get("response_type") === "code", "Upstox must use authorization-code response.");
  assert(upstox.searchParams.get("client_id") === "nivedge_client", "Upstox client ID missing.");
  assert(upstox.searchParams.get("state") === state, "Upstox CSRF state missing.");
  assert(!upstox.toString().includes("secret"), "Authorization URL must never contain a client secret.");

  const zerodha = new URL(buildZerodhaAuthorizationUrl({ apiKey: "nivedge_key", state }));
  assert(zerodha.origin === "https://kite.zerodha.com", "Zerodha login host drifted.");
  assert(zerodha.pathname === "/connect/login", "Zerodha login path drifted.");
  assert(zerodha.searchParams.get("v") === "3", "Zerodha login must use v3.");
  assert(zerodha.searchParams.get("api_key") === "nivedge_key", "Zerodha API key missing.");
  assert(zerodha.searchParams.get("redirect_params")?.includes("nivedge_state"), "Zerodha state continuity missing.");
  assert(!zerodha.toString().includes("secret"), "Zerodha login URL must never contain an API secret.");

  for (const invalid of [
    () => buildUpstoxAuthorizationUrl({ clientId: "x", redirectUri: "https://nivedge.example/callback", state }),
    () => buildUpstoxAuthorizationUrl({ clientId: "valid_key", redirectUri: "http://nivedge.example/callback", state }),
    () => buildUpstoxAuthorizationUrl({ clientId: "valid_key", redirectUri: "https://user:pass@nivedge.example/callback", state }),
    () => buildZerodhaAuthorizationUrl({ apiKey: "valid_key", state: "short" })
  ]) {
    let threw = false;
    try { invalid(); } catch { threw = true; }
    assert(threw, "Malformed broker authorization inputs must fail closed.");
  }

  console.log("Broker authorization URL tests passed: official hosts, CSRF continuity, HTTPS redirect validation and secret-free login URLs verified.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
