const safeProviderId = /^[A-Za-z0-9_-]{3,128}$/;
const safeState = /^[A-Za-z0-9_-]{32,128}$/;

function reviewedHttpsUrl(value: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError("Broker redirect URI is invalid.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) {
    throw new TypeError("Broker redirect URI must be a clean HTTPS URL.");
  }
  return parsed;
}

function id(value: string, label: string): string {
  const normalized = value.trim();
  if (!safeProviderId.test(normalized)) throw new TypeError(`${label} is malformed.`);
  return normalized;
}

function state(value: string): string {
  const normalized = value.trim();
  if (!safeState.test(normalized)) throw new TypeError("Broker authorization state is malformed.");
  return normalized;
}

export function buildUpstoxAuthorizationUrl(input: {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly state: string;
}): string {
  const url = new URL("https://api.upstox.com/v2/login/authorization/dialog");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", id(input.clientId, "Upstox client ID"));
  url.searchParams.set("redirect_uri", reviewedHttpsUrl(input.redirectUri).toString());
  url.searchParams.set("state", state(input.state));
  return url.toString();
}

export function buildZerodhaAuthorizationUrl(input: {
  readonly apiKey: string;
  readonly state: string;
}): string {
  const url = new URL("https://kite.zerodha.com/connect/login");
  url.searchParams.set("v", "3");
  url.searchParams.set("api_key", id(input.apiKey, "Zerodha API key"));
  url.searchParams.set(
    "redirect_params",
    new URLSearchParams({ nivedge_state: state(input.state) }).toString()
  );
  return url.toString();
}
