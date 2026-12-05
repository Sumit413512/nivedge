export interface OptionChainPresentationRow {
  readonly strike: number;
  readonly isAtm: boolean;
}

export interface OptionChainPresentationWindow<T extends OptionChainPresentationRow> {
  readonly rows: readonly T[];
  readonly totalRows: number;
  readonly firstVisibleIndex: number;
  readonly lastVisibleIndex: number;
  readonly hiddenBefore: number;
  readonly hiddenAfter: number;
  readonly expanded: boolean;
  readonly focusStrike: number | null;
}

export const defaultOptionChainVisibleRows = 81;

function requireWindowSize(value: number): number {
  if (!Number.isSafeInteger(value) || value < 3 || value > 501 || value % 2 === 0) {
    throw new TypeError(
      "Option Chain presentation window size must be an odd integer between 3 and 501.",
    );
  }
  return value;
}

function nearestStrikeIndex<T extends OptionChainPresentationRow>(
  rows: readonly T[],
  preferredStrike?: number,
): number {
  if (
    preferredStrike !== undefined &&
    Number.isFinite(preferredStrike) &&
    preferredStrike > 0
  ) {
    let selected = 0;
    let distance = Math.abs(rows[0].strike - preferredStrike);
    for (let index = 1; index < rows.length; index += 1) {
      const candidate = Math.abs(rows[index].strike - preferredStrike);
      if (
        candidate < distance ||
        (candidate === distance && rows[index].strike < rows[selected].strike)
      ) {
        selected = index;
        distance = candidate;
      }
    }
    return selected;
  }

  const atm = rows.findIndex((row) => row.isAtm);
  if (atm >= 0) return atm;
  return Math.floor((rows.length - 1) / 2);
}

export function selectOptionChainPresentationWindow<
  T extends OptionChainPresentationRow,
>(
  rowsInput: readonly T[],
  options: {
    readonly expanded?: boolean;
    readonly preferredStrike?: number;
    readonly windowSize?: number;
  } = {},
): OptionChainPresentationWindow<T> {
  const rows = Array.isArray(rowsInput) ? rowsInput : [];
  const totalRows = rows.length;
  if (totalRows === 0) {
    return Object.freeze({
      rows: Object.freeze([]),
      totalRows: 0,
      firstVisibleIndex: 0,
      lastVisibleIndex: -1,
      hiddenBefore: 0,
      hiddenAfter: 0,
      expanded: false,
      focusStrike: null,
    });
  }

  const windowSize = requireWindowSize(
    options.windowSize ?? defaultOptionChainVisibleRows,
  );
  const expanded = options.expanded === true || totalRows <= windowSize;
  const focusIndex = nearestStrikeIndex(rows, options.preferredStrike);
  const focusStrike = rows[focusIndex].strike;

  if (expanded) {
    return Object.freeze({
      rows: Object.freeze([...rows]),
      totalRows,
      firstVisibleIndex: 0,
      lastVisibleIndex: totalRows - 1,
      hiddenBefore: 0,
      hiddenAfter: 0,
      expanded: true,
      focusStrike,
    });
  }

  const half = Math.floor(windowSize / 2);
  let start = Math.max(0, focusIndex - half);
  let endExclusive = Math.min(totalRows, start + windowSize);
  start = Math.max(0, endExclusive - windowSize);

  const visible = rows.slice(start, endExclusive);
  return Object.freeze({
    rows: Object.freeze(visible),
    totalRows,
    firstVisibleIndex: start,
    lastVisibleIndex: endExclusive - 1,
    hiddenBefore: start,
    hiddenAfter: totalRows - endExclusive,
    expanded: false,
    focusStrike,
  });
}
