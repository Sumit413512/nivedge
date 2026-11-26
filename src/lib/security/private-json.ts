export type PrivateJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 408 | 413 | 415; error: "invalid_request" | "request_timeout" | "body_too_large" | "json_required" };

const invalid = { ok: false, status: 400, error: "invalid_request" } as const;
const timedOut = { ok: false, status: 408, error: "request_timeout" } as const;
const tooLarge = { ok: false, status: 413, error: "body_too_large" } as const;
const jsonRequired = { ok: false, status: 415, error: "json_required" } as const;
const MAX_EMPTY_CHUNKS = 64;

/**
 * Bound input bytes, stream work and read duration independently of Content-Length.
 * Never log request content. Cancellation is best effort and must not hold
 * the response open. Auth and origin checks remain in the caller.
 */
export async function readPrivateJson(request: Request, limit: number, deadlineMs = 5000): Promise<PrivateJsonResult> {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 65536 ||
      !Number.isSafeInteger(deadlineMs) || deadlineMs < 10 || deadlineMs > 10000) {
    throw new TypeError("Invalid private JSON policy.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return jsonRequired;
  const encoding = request.headers.get("content-encoding");
  if (encoding !== null && encoding.trim().toLowerCase() !== "identity") return jsonRequired;
  const length = request.headers.get("content-length");
  if (length !== null) {
    if (!/^[0-9]+$/.test(length) || length.length > 16 || !Number.isSafeInteger(Number(length))) return invalid;
    if (Number(length) > limit) return tooLarge;
  }
  if (request.signal.aborted) return timedOut;
  if (!request.body) return invalid;

  let reader: ReadableStreamDefaultReader<Uint8Array>;
  try { reader = request.body.getReader(); } catch { return invalid; }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop = false;
  let finished = false;
  let abort: () => void = () => {};
  const deadline = performance.now() + deadlineMs;

  const timeout = new Promise<PrivateJsonResult>((resolve) => {
    abort = () => { stop = true; resolve(timedOut); };
    timer = setTimeout(abort, deadlineMs);
    request.signal.addEventListener("abort", abort, { once: true });
    if (request.signal.aborted) abort();
  });

  async function consume(): Promise<PrivateJsonResult> {
    const bytes = new Uint8Array(limit);
    let size = 0;
    let emptyChunks = 0;
    try {
      while (!stop) {
        if (request.signal.aborted || performance.now() >= deadline) return timedOut;
        const next = await reader.read();
        if (stop || request.signal.aborted || performance.now() >= deadline) return timedOut;
        if (next.done) { finished = true; break; }
        if (next.value.byteLength === 0) {
          if (++emptyChunks > MAX_EMPTY_CHUNKS) return invalid;
          continue;
        }
        if (next.value.byteLength > limit - size) return tooLarge;
        bytes.set(next.value, size);
        size += next.value.byteLength;
      }
      if (stop) return timedOut;
      if (length !== null && Number(length) !== size) return invalid;
      return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))) };
    } catch {
      return stop || request.signal.aborted ? timedOut : invalid;
    }
  }

  try {
    // Race once per request, not once per chunk: pending timer handlers cannot
    // accumulate on the timeout promise as a fragmented body is consumed.
    return await Promise.race([consume(), timeout]);
  } finally {
    stop = true;
    if (timer !== undefined) clearTimeout(timer);
    request.signal.removeEventListener("abort", abort);
    if (!finished) void reader.cancel().catch(() => {});
    try { reader.releaseLock(); } catch {}
  }
}
