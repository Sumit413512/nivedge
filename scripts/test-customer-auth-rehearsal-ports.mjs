import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-auth-ports-"));

try {
  const rendered = join(temp, "config.toml");
  const result = spawnSync(
    process.execPath,
    ["scripts/customer-auth-rehearsal/prepare.mjs", rendered],
    { cwd: process.cwd(), encoding: "utf8" }
  );

  assert.equal(
    result.status,
    0,
    "Dynamic Auth rehearsal port preparation failed.\n" +
      (result.stdout ?? "") +
      (result.stderr ?? "")
  );

  const env = Object.fromEntries(
    result.stdout
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf("=");
        assert.ok(separator > 0, `Invalid rehearsal env line: ${line}`);
        return [line.slice(0, separator), line.slice(separator + 1)];
      })
  );

  const portKeys = [
    "NIVEDGE_AUTH_API_PORT",
    "NIVEDGE_AUTH_DB_PORT",
    "NIVEDGE_AUTH_SHADOW_PORT",
    "NIVEDGE_AUTH_MAIL_PORT",
    "NIVEDGE_AUTH_APP_PORT"
  ];
  const ports = portKeys.map((key) => {
    const port = Number(env[key]);
    assert.ok(
      Number.isSafeInteger(port) && port >= 1024 && port <= 65535,
      `${key} must be a valid non-privileged TCP port.`
    );
    return port;
  });
  assert.equal(new Set(ports).size, ports.length, "Auth rehearsal ports must be unique.");

  const config = readFileSync(rendered, "utf8");
  assert.ok(config.includes(`[api]\nport = ${env.NIVEDGE_AUTH_API_PORT}`));
  assert.ok(config.includes(`[db]\nport = ${env.NIVEDGE_AUTH_DB_PORT}`));
  assert.ok(config.includes(`shadow_port = ${env.NIVEDGE_AUTH_SHADOW_PORT}`));
  assert.ok(config.includes(`[local_smtp]\nenabled = true\nport = ${env.NIVEDGE_AUTH_MAIL_PORT}`));
  assert.ok(
    config.includes(`site_url = "http://127.0.0.1:${env.NIVEDGE_AUTH_API_PORT}"`)
  );
  assert.ok(
    config.includes('content_path = "./supabase/email-code.html"'),
    "Dynamic port rendering must preserve the reviewed custom Auth email template."
  );

  assert.equal(
    env.NIVEDGE_AUTH_REHEARSAL_API_URL,
    `http://127.0.0.1:${env.NIVEDGE_AUTH_API_PORT}`
  );
  assert.equal(
    env.NIVEDGE_AUTH_REHEARSAL_MAIL_URL,
    `http://127.0.0.1:${env.NIVEDGE_AUTH_MAIL_PORT}`
  );
  assert.equal(
    env.NIVEDGE_AUTH_REHEARSAL_APP_URL,
    `http://127.0.0.1:${env.NIVEDGE_AUTH_APP_PORT}`
  );

  const workflow = readFileSync(".github/workflows/customer-auth-rehearsal.yml", "utf8");
  const mailbox = readFileSync("scripts/customer-auth-rehearsal/mailbox.mjs", "utf8");
  const lifecycle = readFileSync("scripts/customer-auth-rehearsal/test-email-codes.mjs", "utf8");
  const browser = readFileSync("scripts/customer-auth-rehearsal/test-browser.mjs", "utf8");

  for (const required of [
    "scripts/customer-auth-rehearsal/prepare.mjs",
    'cat "$AUTH_REHEARSAL_DIR/ports.env" >> "$GITHUB_ENV"',
    'source "$AUTH_REHEARSAL_DIR/ports.env"',
    'export NEXT_PUBLIC_SITE_URL="$NIVEDGE_AUTH_REHEARSAL_APP_URL"',
    'export NEXT_PUBLIC_SUPABASE_URL="$NIVEDGE_AUTH_REHEARSAL_API_URL"',
    '--port "$NIVEDGE_AUTH_APP_PORT"'
  ]) {
    assert.ok(workflow.includes(required), `Auth workflow is missing dynamic-port wiring: ${required}`);
  }

  for (const fixed of ["55530", "55531", "55532", "55534", "55535"]) {
    assert.ok(
      !workflow.includes(fixed),
      `Auth workflow must not request fixed host port ${fixed}.`
    );
  }
  assert.ok(
    !workflow.includes("SUPABASE_EXPERIMENTAL_STACK"),
    "Auth rehearsal must not switch to experimental stack mode because the reviewed custom email content_path is required."
  );

  assert.ok(mailbox.includes("NIVEDGE_AUTH_REHEARSAL_MAIL_URL"));
  assert.ok(lifecycle.includes("NIVEDGE_AUTH_REHEARSAL_API_URL"));
  assert.ok(browser.includes("NIVEDGE_AUTH_REHEARSAL_APP_URL"));
  const rehearsalAdmin = workflow.match(/^\s+NIVEDGE_REHEARSAL_ADMIN_EMAIL:\s*(\S+)\s*$/m)?.[1];
  const serverAdmin = workflow.match(/^\s+NIVEDGE_ADMIN_EMAILS:\s*(\S+)\s*$/m)?.[1];
  assert.ok(rehearsalAdmin, "Auth workflow must provide a deterministic isolated owner-admin identity.");
  assert.equal(
    rehearsalAdmin,
    serverAdmin,
    "The browser owner identity and server-side admin allowlist must be the same isolated address."
  );
  assert.ok(
    browser.includes("NIVEDGE_REHEARSAL_ADMIN_EMAIL") &&
      browser.includes("An account with no enrolled factor must keep the separate email-OTP-to-Dashboard path") &&
      browser.includes("Owner-admin entry must remain denied at AAL1") &&
      browser.includes("An ordinary user must not receive owner-admin access at AAL2"),
    "Auth browser rehearsal must cover owner AAL1 denial/AAL2 access and ordinary-user admin denial."
  );

  console.log(
    "Customer Auth rehearsal port tests passed: free loopback allocation, rendered Supabase config, dynamic URL propagation and custom email template preservation verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
