export interface BrowserConnectionPreference {
  readonly saveData?: boolean;
}

export interface BrowserNavigatorPreference {
  readonly connection?: BrowserConnectionPreference;
}

/**
 * Reads only the browser's explicit Data Saver preference.
 * Missing/unsupported connection metadata is treated as normal network mode.
 */
export function browserSaveDataEnabled(navigatorLike: unknown): boolean {
  if (navigatorLike === null || typeof navigatorLike !== "object") return false;
  const connection = (navigatorLike as BrowserNavigatorPreference).connection;
  return connection?.saveData === true;
}
