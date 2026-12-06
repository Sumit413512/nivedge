import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { resolve } from "node:path";

async function freeLoopbackPort() {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer();
    server.unref();
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: 0, exclusive: true }, () => {
      const address = server.address();
      assert.ok(address && typeof address === "object" && Number.isSafeInteger(address.port));
      const port = address.port;
      server.close((error) => error ? reject(error) : resolvePort(port));
    });
  });
}

const outputPath = process.argv[2];
assert.ok(outputPath, "Provide the rendered Supabase config output path.");

const ports = [];
while (ports.length < 5) {
  const port = await freeLoopbackPort();
  if (!ports.includes(port)) ports.push(port);
}

const [apiPort, dbPort, shadowPort, mailPort, appPort] = ports;
const templatePath = resolve("scripts/customer-auth-rehearsal/config.toml");
let config = readFileSync(templatePath, "utf8");

for (const [from, to] of [
  ["port = 55531", `port = ${apiPort}`],
  ["port = 55532", `port = ${dbPort}`],
  ["shadow_port = 55530", `shadow_port = ${shadowPort}`],
  ["port = 55534", `port = ${mailPort}`],
  ['site_url = "http://127.0.0.1:55531"', `site_url = "http://127.0.0.1:${apiPort}"`]
]) {
  assert.ok(config.includes(from), `Auth rehearsal template is missing expected marker: ${from}`);
  config = config.replace(from, to);
}

for (const fixed of ["55530", "55531", "55532", "55534"]) {
  assert.ok(!config.includes(fixed), `Rendered Auth config retained fixed port ${fixed}.`);
}

writeFileSync(outputPath, config);

const values = {
  NIVEDGE_AUTH_API_PORT: apiPort,
  NIVEDGE_AUTH_DB_PORT: dbPort,
  NIVEDGE_AUTH_SHADOW_PORT: shadowPort,
  NIVEDGE_AUTH_MAIL_PORT: mailPort,
  NIVEDGE_AUTH_APP_PORT: appPort,
  NIVEDGE_AUTH_REHEARSAL_API_URL: `http://127.0.0.1:${apiPort}`,
  NIVEDGE_AUTH_REHEARSAL_MAIL_URL: `http://127.0.0.1:${mailPort}`,
  NIVEDGE_AUTH_REHEARSAL_APP_URL: `http://127.0.0.1:${appPort}`
};

for (const [key, value] of Object.entries(values)) {
  process.stdout.write(`${key}=${value}\n`);
}
