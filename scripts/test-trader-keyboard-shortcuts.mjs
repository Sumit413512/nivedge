import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-trader-shortcuts-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/trader/keyboard-shortcuts.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--rootDir",
      "src",
      "--outDir",
      temp,
      "--skipLibCheck",
      "--strict",
      "--lib",
      "ES2022,DOM",
      "--ignoreConfig",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  assert.equal(
    compiled.status,
    0,
    "Trader keyboard shortcut module compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const shortcuts = require(
    join(temp, "modules/trader/keyboard-shortcuts.js"),
  );

  const expected = new Map([
    ["f", "focus_search"],
    ["i", "show_trade_ideas"],
    ["d", "show_setup_details"],
    ["p", "show_paper_trade"],
    ["o", "show_paper_positions"],
    ["j", "show_journal"],
  ]);

  function input(overrides = {}) {
    return {
      key: "f",
      altKey: true,
      shiftKey: true,
      ctrlKey: false,
      metaKey: false,
      repeat: false,
      isComposing: false,
      defaultPrevented: false,
      editableTarget: false,
      ...overrides,
    };
  }

  assert.deepEqual(
    shortcuts.traderKeyboardShortcutActions,
    [...expected.values()],
    "Trader shortcut action allowlist changed unexpectedly.",
  );

  for (const [key, action] of expected) {
    assert.equal(
      shortcuts.resolveTraderKeyboardShortcut(input({ key })),
      action,
      `Alt+Shift+${key.toUpperCase()} must resolve to ${action}.`,
    );
    assert.equal(
      shortcuts.resolveTraderKeyboardShortcut(
        input({ key: key.toUpperCase() }),
      ),
      action,
      "Shortcut matching must be case-insensitive.",
    );
  }

  for (const suppressed of [
    { editableTarget: true },
    { repeat: true },
    { isComposing: true },
    { defaultPrevented: true },
    { ctrlKey: true },
    { metaKey: true },
    { altKey: false },
    { shiftKey: false },
  ]) {
    assert.equal(
      shortcuts.resolveTraderKeyboardShortcut(input(suppressed)),
      null,
      `Shortcut must be suppressed for ${JSON.stringify(suppressed)}.`,
    );
  }

  for (const key of ["/", "s", "Enter", "Escape", "1"]) {
    assert.equal(
      shortcuts.resolveTraderKeyboardShortcut(input({ key })),
      null,
      `Unsupported shortcut key must remain inert: ${key}`,
    );
  }

  const aria = new Map(
    shortcuts.traderKeyboardShortcutBindings.map((binding) => [
      binding.action,
      binding.ariaKeyShortcuts,
    ]),
  );
  assert.equal(aria.get("focus_search"), "Alt+Shift+F");
  assert.equal(aria.get("show_paper_trade"), "Alt+Shift+P");
  assert.equal(aria.get("show_journal"), "Alt+Shift+J");
  assert.equal(
    new Set(shortcuts.traderKeyboardShortcutBindings.map((item) => item.key))
      .size,
    shortcuts.traderKeyboardShortcutBindings.length,
    "Each shortcut key must remain unique.",
  );

  const moduleSource = readFileSync(
    "src/modules/trader/keyboard-shortcuts.ts",
    "utf8",
  );
  const workspaceSource = readFileSync(
    "src/app/trader/trader-workspace.tsx",
    "utf8",
  );
  const styles = readFileSync(
    "src/app/trader/trader-workspace.module.css",
    "utf8",
  );
  const browser = readFileSync(
    "scripts/product-rehearsal/test-browser.mjs",
    "utf8",
  );

  for (const forbidden of [
    "save",
    "submit",
    "order",
    "broker",
    "position_create",
    "paper_draft",
    "fetch(",
    "createSupabase",
    "setInterval(",
    "setTimeout(",
  ]) {
    assert.ok(
      !moduleSource.toLowerCase().includes(forbidden.toLowerCase()),
      `Shortcut resolver must remain navigation-only: ${forbidden}`,
    );
  }

  assert.ok(
    workspaceSource.includes('window.addEventListener("keydown", onKeyDown)') &&
      workspaceSource.includes(
        'window.removeEventListener("keydown", onKeyDown)',
      ),
    "Trader shortcut listener must install and clean up exactly at the client boundary.",
  );
  assert.ok(
    workspaceSource.includes("editableTarget") &&
      workspaceSource.includes("[contenteditable]:not([contenteditable='false'])") &&
      workspaceSource.includes("searchRef.current?.focus") &&
      workspaceSource.includes("setFilter(\"all\")"),
    "Trader shortcut wiring must suppress editable targets and reuse existing search/Ideas navigation.",
  );
  for (const action of expected.values()) {
    assert.ok(
      workspaceSource.includes(
        `traderKeyboardShortcutAria("${action}")`,
      ) || action === "focus_search",
      `Interactive Trader control is missing aria-keyshortcuts metadata for ${action}.`,
    );
  }
  assert.ok(
    workspaceSource.includes(
      'traderKeyboardShortcutAria("focus_search")',
    ),
    "Trader search must expose its shortcut through aria-keyshortcuts.",
  );
  assert.ok(
    styles.includes(".shortcutGuide") &&
      styles.includes("@media (max-width: 860px)") &&
      styles.includes("display: none"),
    "Shortcut guide must be visible for desktop discovery and hidden from the mobile action layout.",
  );

  for (const proof of [
    'keyboard.press("Alt+Shift+F")',
    '["Alt+Shift+I", "setups"]',
    '["Alt+Shift+D", "setup-details"]',
    '["Alt+Shift+P", "paper-trade"]',
    '["Alt+Shift+O", "paper-positions"]',
    '["Alt+Shift+J", "journal"]',
    "page.keyboard.press(shortcut)",
    "Trader shortcut must stay suppressed while search is editable",
  ]) {
    assert.ok(
      browser.includes(proof),
      `Product browser rehearsal is missing shortcut proof: ${proof}`,
    );
  }

  console.log(
    "Trader keyboard shortcut tests passed: unique navigation-only mappings, editable/repeat/composition suppression, no global-slash collision, listener cleanup, accessibility metadata and browser-journey coverage verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
