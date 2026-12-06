"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";

const GlobalCommandDialog = lazy(() => import("./global-command-dialog"));

export function GlobalCommand() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.matches(
        "input, textarea, select, [contenteditable='true']"
      );

      if (
        event.key === "/" &&
        !isTyping &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        setOpen(true);
      }

      if (event.key === "Escape" && open) {
        event.preventDefault();
        close();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, open]);

  return (
    <>
      <button
        ref={triggerRef}
        className="command-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">⌕</span>
        <span>Find</span>
        <kbd>/</kbd>
      </button>

      {open ? (
        <Suspense
          fallback={
            <span className="sr-only" role="status">
              Opening Find…
            </span>
          }
        >
          <GlobalCommandDialog onClose={close} />
        </Suspense>
      ) : null}
    </>
  );
}
