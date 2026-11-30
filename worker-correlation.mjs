const correlationHeader = "X-NIVEDGE-Correlation-ID";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSafeWorkerCorrelationId(value) {
  return typeof value === "string" && uuidPattern.test(value);
}

export function createWorkerCorrelationId() {
  const value = crypto.randomUUID();
  if (!isSafeWorkerCorrelationId(value)) {
    throw new TypeError("Generated worker correlation ID is invalid.");
  }
  return value;
}

/**
 * Establishes a server-owned request correlation identity at the Cloudflare
 * boundary. Any caller-supplied value using the same header is overwritten;
 * clients cannot select the internal correlation identity.
 *
 * The ID is a non-secret request reference only. No headers, cookies, bodies,
 * credentials or user data are logged or encoded into it.
 */
export function correlateWorkerRequest(
  request,
  createId = createWorkerCorrelationId
) {
  const correlationId = createId();
  if (!isSafeWorkerCorrelationId(correlationId)) {
    throw new TypeError("Worker correlation ID factory returned an invalid value.");
  }

  const headers = new Headers(request.headers);
  headers.set(correlationHeader, correlationId);

  return {
    correlationId,
    request: new Request(request, { headers })
  };
}

export function workerCorrelationHeaderName() {
  return correlationHeader;
}
