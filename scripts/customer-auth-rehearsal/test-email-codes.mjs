import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { getCode, newEmail, readMailbox, to } from "./mailbox.mjs";

const authUrl =
  process.env.NIVEDGE_AUTH_REHEARSAL_API_URL ?? "http://127.0.0.1:55531";
assert.match(
  authUrl,
  /^http:\/\/127\.0\.0\.1:\d{1,5}$/,
  "Auth rehearsal API URL must stay loopback-only."
);
const key = process.env.NIVEDGE_REHEARSAL_PUBLISHABLE_KEY;
assert.ok(key, "Provide the isolated stack's publishable key");
const dummyChallenge = "XXXX.DUMMY.TOKEN.XXXX";

const sender = createClient(authUrl, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

function openSession() {
  const jar = new Map();
  const client = createServerClient(authUrl, key, {
    cookieOptions: { httpOnly: true, secure: true, sameSite: "lax" },
    cookies: {
      getAll: () => [...jar.values()],
      setAll: (cookies) => {
        for (const cookie of cookies) {
          if (cookie.options.maxAge === 0) jar.delete(cookie.name);
          else jar.set(cookie.name, cookie);
        }
      },
    },
  });
  return { auth: client.auth, jar };
}

const send = (email, shouldCreateUser, captchaToken = dummyChallenge) =>
  sender.auth.signInWithOtp({ email, options: { shouldCreateUser, captchaToken } });
const verify = ({ auth }, email, token) => auth.verifyOtp({ email, token, type: "email" });

function checkAuth(result, message) {
  assert.ok(!result.error, `${message}: ${result.error?.code ?? result.error?.name ?? "unknown"}`);
}

const unknown = newEmail();
const missingCaptcha = await send(unknown, true, "");
assert.equal(missingCaptcha.error?.code, "captcha_failed", "Auth must require a CAPTCHA response");
assert.ok((await send(unknown, false)).error, "Sign-in must not create a user");
assert.ok(!(await readMailbox()).messages?.some((message) => to(message, unknown)), "Rejected requests must not send mail");
console.log("Passed CAPTCHA enforcement and unknown-account sign-in");

const email = newEmail();
const registration = await send(email, true);
checkAuth(registration, "Registration failed");
assert.ok(!registration.data.session, "Sending a code must not open a session");
const account = openSession();
assert.ok((await account.auth.getUser()).error, "An unverified visitor must have no session");
const code = await getCode(email);
const wrongCode = `${(Number(code[0]) + 1) % 10}${code.slice(1)}`;
assert.ok((await verify(account, email, wrongCode)).error, "An incorrect code must fail");
assert.equal(account.jar.size, 0, "An incorrect code must not write cookies");

const verified = await verify(account, email, code);
checkAuth(verified, "Registration code did not verify");
assert.ok(verified.data.session, "A verified account must have a session");
assert.ok(account.jar.size > 0, "Verification must write session cookies");
for (const { options } of account.jar.values()) {
  assert.ok(options.httpOnly && options.secure && options.sameSite === "lax", "Session cookies must be secure and HttpOnly");
}
const identity = await account.auth.getUser();
checkAuth(identity, "Could not verify the signed-in account");
const user = identity.data.user;
assert.equal(user.email, email);
assert.ok(user.email_confirmed_at && user.role === "authenticated" && user.is_anonymous !== true);
assert.ok(!user.app_metadata.nivedge_development && !user.app_metadata.nivedge_expert_reviewer, "Registration must not grant development or review roles");
assert.ok((await verify(openSession(), email, code)).error, "A used code must not verify again");
console.log("Passed email delivery, verification, secure cookies, role separation, and code replay protection");

checkAuth(await account.auth.signOut({ scope: "local" }), "Sign-out failed");
assert.equal(account.jar.size, 0, "Sign-out must clear session cookies");
assert.ok((await account.auth.getUser()).error, "Signed-out session must lose access");
await delay(1250);
checkAuth(await send(email, false), "Existing-account sign-in failed");
const returning = openSession();
const signedIn = await verify(returning, email, await getCode(email));
checkAuth(signedIn, "Sign-in code did not verify");
assert.equal(signedIn.data.user.id, user.id, "Sign-in must use the same account");
checkAuth(await returning.auth.signOut({ scope: "local" }), "Returning session sign-out failed");
console.log("Passed local sign-out and repeat sign-in");

const expiring = newEmail();
checkAuth(await send(expiring, true), "Could not request expiring registration code");
const expiredCode = await getCode(expiring);
await delay(32_000);
const expired = openSession();
assert.ok((await verify(expired, expiring, expiredCode)).error, "An expired code must fail");
assert.equal(expired.jar.size, 0, "An expired code must not open a session");
checkAuth(await send(expiring, true), "Could not resend after expiry");
checkAuth(await verify(expired, expiring, await getCode(expiring)), "Resent code did not verify");
checkAuth(await expired.auth.signOut({ scope: "local" }), "Resent-code session sign-out failed");
console.log("Passed code expiration and resend");
