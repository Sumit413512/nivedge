export const traderKeyboardShortcutActions = Object.freeze([
  "focus_search",
  "show_trade_ideas",
  "show_setup_details",
  "show_paper_trade",
  "show_paper_positions",
  "show_journal",
] as const);

export type TraderKeyboardShortcutAction =
  (typeof traderKeyboardShortcutActions)[number];

export interface TraderKeyboardShortcutBinding {
  readonly action: TraderKeyboardShortcutAction;
  readonly key: string;
  readonly ariaKeyShortcuts: string;
  readonly display: string;
  readonly label: string;
}

export interface TraderKeyboardShortcutInput {
  readonly key: string;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
  readonly defaultPrevented: boolean;
  readonly editableTarget: boolean;
}

export const traderKeyboardShortcutBindings:
  readonly TraderKeyboardShortcutBinding[] = Object.freeze([
    Object.freeze({
      action: "focus_search",
      key: "f",
      ariaKeyShortcuts: "Alt+Shift+F",
      display: "Alt + Shift + F",
      label: "Search",
    }),
    Object.freeze({
      action: "show_trade_ideas",
      key: "i",
      ariaKeyShortcuts: "Alt+Shift+I",
      display: "Alt + Shift + I",
      label: "Trade ideas",
    }),
    Object.freeze({
      action: "show_setup_details",
      key: "d",
      ariaKeyShortcuts: "Alt+Shift+D",
      display: "Alt + Shift + D",
      label: "Setup details",
    }),
    Object.freeze({
      action: "show_paper_trade",
      key: "p",
      ariaKeyShortcuts: "Alt+Shift+P",
      display: "Alt + Shift + P",
      label: "Paper trade",
    }),
    Object.freeze({
      action: "show_paper_positions",
      key: "o",
      ariaKeyShortcuts: "Alt+Shift+O",
      display: "Alt + Shift + O",
      label: "Paper positions",
    }),
    Object.freeze({
      action: "show_journal",
      key: "j",
      ariaKeyShortcuts: "Alt+Shift+J",
      display: "Alt + Shift + J",
      label: "Journal",
    }),
  ]);

const bindingByKey = new Map(
  traderKeyboardShortcutBindings.map((binding) => [
    binding.key,
    binding.action,
  ]),
);

const bindingByAction = new Map(
  traderKeyboardShortcutBindings.map((binding) => [
    binding.action,
    binding,
  ]),
);

export function traderKeyboardShortcutAria(
  action: TraderKeyboardShortcutAction,
): string {
  const binding = bindingByAction.get(action);
  if (binding === undefined) {
    throw new TypeError("Trader keyboard shortcut action is unsupported.");
  }
  return binding.ariaKeyShortcuts;
}

export function resolveTraderKeyboardShortcut(
  input: TraderKeyboardShortcutInput,
): TraderKeyboardShortcutAction | null {
  if (
    input.defaultPrevented ||
    input.editableTarget ||
    input.repeat ||
    input.isComposing ||
    input.ctrlKey ||
    input.metaKey ||
    !input.altKey ||
    !input.shiftKey
  ) {
    return null;
  }

  const key = input.key.trim().toLowerCase();
  if (key.length !== 1) return null;
  return bindingByKey.get(key) ?? null;
}
