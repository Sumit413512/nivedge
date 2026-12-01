const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const mutationRoots = [
  "/api/development",
  "/development",
  "/register",
  "/sign-in",
  "/account",
  "/paper-trades"
];

function under(path, root) {
  return path === root || path.startsWith(root + "/");
}

function decodedPath(request) {
  try {
    return decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return null;
  }
}

function trustedCloudflareClientKey(request) {
  const value = request.headers.get("CF-Connecting-IP");
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 64 ||
    !/^[0-9a-f:.]+$/i.test(value)
  ) {
    return null;
  }
  return value.toLowerCase();
}

export function requestBudgetClass(request) {
  const path = decodedPath(request);
  if (path === null) return null;

  if (under(path, "/api/development")) {
    return readMethods.has(request.method) ? "read" : "write";
  }

  if (path === "/api/market-stream") {
    return "read";
  }

  if (
    !readMethods.has(request.method) &&
    mutationRoots.some((root) => under(path, root))
  ) {
    return "write";
  }

  return null;
}

function denied(status) {
  return Response.json(
    {
      error:
        status === 429
          ? "rate_limited"
          : "service_unavailable"
    },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": status === 429 ? "60" : "5"
      }
    }
  );
}

/**
 * Coarse pre-authentication edge abuse control.
 *
 * This is intentionally NOT an authorization, account quota, provider limit,
 * financial risk control, idempotency guard or execution confirmation.
 * It uses only Cloudflare's managed client-IP header and never trusts XFF.
 *
 * The control is inert unless NIVEDGE_EDGE_ABUSE_ENABLED is exactly "true".
 * Once explicitly enabled, missing/malformed bindings, identity evidence,
 * provider errors and timeout are all fail-closed with 503.
 */
export async function checkEdgeRequestBudget(request, env) {
  const kind = requestBudgetClass(request);
  const activation = env?.NIVEDGE_EDGE_ABUSE_ENABLED;

  if (
    !kind ||
    activation === undefined ||
    activation === "false"
  ) {
    return null;
  }

  if (activation !== "true") {
    return denied(503);
  }

  const clientKey = trustedCloudflareClientKey(request);
  if (clientKey === null) {
    return denied(503);
  }

  const binding =
    kind === "read"
      ? env?.NIVEDGE_READ_BUDGET
      : env?.NIVEDGE_WRITE_BUDGET;

  if (typeof binding?.limit !== "function") {
    return denied(503);
  }

  const hostname = new URL(request.url).hostname.toLowerCase();
  const key = `nivedge:${hostname}:${kind}:${clientKey}`;

  let timeoutId;
  try {
    const timeout = new Promise((resolve) => {
      timeoutId = setTimeout(() => resolve(null), 1000);
    });
    const result = await Promise.race([
      binding.limit({ key }),
      timeout
    ]);

    if (result?.success === true) {
      return null;
    }

    return denied(result?.success === false ? 429 : 503);
  } catch {
    return denied(503);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}
