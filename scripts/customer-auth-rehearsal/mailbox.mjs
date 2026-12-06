import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const mailUrl =
  process.env.NIVEDGE_AUTH_REHEARSAL_MAIL_URL ?? "http://127.0.0.1:55534";
assert.match(
  mailUrl,
  /^http:\/\/127\.0\.0\.1:\d{1,5}$/,
  "Mailpit rehearsal URL must stay loopback-only."
);
const sentMailIds = new Set();
export const newEmail = () => `nivedge-${randomUUID()}@example.test`;

export async function readMailbox(path = "/messages") {
  const response = await fetch(`${mailUrl}/api/v1${path}`, { signal: AbortSignal.timeout(5000) });
  assert.ok(response.ok, `Mailpit request failed with status ${response.status}`);
  return response.json();
}

export const to = (message, email) => message.To?.some(({ Address }) => Address === email);

export async function getCode(email) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const { messages } = await readMailbox();
    const item = (messages ?? []).find((message) => to(message, email) && !sentMailIds.has(message.ID));
    if (item) {
      sentMailIds.add(item.ID);
      const { Text, HTML } = await readMailbox(`/message/${encodeURIComponent(item.ID)}`);
      const bodies = [Text, HTML].filter((body) => typeof body === "string");
      const code = /Your\s+NIVEDGE\s+code\s+is\s+([0-9]{6})\b/i.exec(bodies.join("\n"))?.[1];
      assert.ok(code, `Auth mail must include a six-digit code (configured subject: ${/^NIVEDGE (registration|sign-in) code$/.test(item.Subject ?? "")}, template marker: ${bodies.some((body) => body.includes("NIVEDGE"))}, fallback link: ${bodies.some((body) => body.includes("/verify?"))})`);
      return code;
    }
    await delay(250);
  }
  assert.fail("No OTP email arrived in Mailpit");
}
