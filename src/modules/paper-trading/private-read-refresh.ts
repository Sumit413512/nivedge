export type PrivateReadOutcome = "ok" | "blocked";
export interface PrivateReadClock {
  set(callback: () => void, delayMs: number): unknown;
  clear(handle: unknown): void;
}
export interface PrivateReadRefresh {
  setActive(active: boolean): void;
  refresh(): Promise<void>;
  dispose(): void;
}

/** One read at a time. This coordinator never schedules mutations or retries writes. */
export function createPrivateReadRefresh(options: {
  read(signal: AbortSignal): Promise<PrivateReadOutcome>;
  onError(): void;
  onBusy(busy: boolean): void;
  clock?: PrivateReadClock;
}): PrivateReadRefresh {
  const clock = options.clock ?? {
    set: (callback, delay) => setTimeout(callback, delay),
    clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>)
  };
  let active = false;
  let disposed = false;
  let blocked = false;
  let failures = 0;
  let timer: unknown;
  let timeout: unknown;
  let controller: AbortController | null = null;
  let running: Promise<void> | null = null;
  function clearTimers() {
    if (timer !== undefined) clock.clear(timer);
    if (timeout !== undefined) clock.clear(timeout);
    timer = timeout = undefined;
  }
  function run(): Promise<void> {
    if (disposed || !active || blocked) return Promise.resolve();
    if (running) return running;
    clearTimers();
    const current = new AbortController();
    controller = current;
    let timedOut = false;
    options.onBusy(true);
    timeout = clock.set(() => { timedOut = true; current.abort(); }, 10_000);
    running = Promise.resolve().then<PrivateReadOutcome>(() => current.signal.aborted ? "ok" : options.read(current.signal)).then(outcome => {
      if (disposed) return;
      if (current.signal.aborted) {
        if (timedOut) {failures = Math.min(failures + 1, 4); options.onError();}
        return;
      }
      blocked = outcome === "blocked";
      failures = 0;
    }).catch(() => {
      if (!disposed && (!current.signal.aborted || timedOut)) {
        failures = Math.min(failures + 1, 4);
        options.onError();
      }
    }).finally(() => {
      clearTimers();
      running = null;
      controller = null;
      if (disposed) return;
      options.onBusy(false);
      if (active && !blocked) {
        const delay = current.signal.aborted && !timedOut ? 0 : Math.min(15_000 * 2 ** Math.max(0, failures - 1), 120_000);
        timer = clock.set(() => { timer = undefined; void run(); }, delay);
      }
    });
    return running;
  }
  return {
    setActive(next) {
      if (disposed || active === next) return;
      active = next;
      if (active) { void run(); }
      else { clearTimers(); controller?.abort(); }
    },
    refresh() {
      blocked = false;
      return run();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      clearTimers();
      controller?.abort();
    }
  };
}
