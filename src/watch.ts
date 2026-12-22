/** A stock you want a buy target on, found by search. It may not be in Wealthfolio yet. */
export interface WatchItem {
  symbol: string;
  exchangeMic?: string;
  name?: string;
  currency?: string;
}

/** Identity of a watch item across searches. */
export const watchKey = (item: WatchItem) => `${item.symbol}@${item.exchangeMic ?? ""}`;

/**
 * Where a watched stock's buy plan lives until Wealthfolio knows its asset id.
 * Once it does, the plan moves to the asset's own key, so it follows the stock into the holdings.
 */
export const pendingId = (item: WatchItem) => `new:${watchKey(item)}`;

export const sameWatch = (a: WatchItem, b: WatchItem) => watchKey(a) === watchKey(b);

export function parseWatchList(raw: string | null): WatchItem[] {
  if (!raw) return [];
  const list = JSON.parse(raw) as WatchItem[];
  if (!Array.isArray(list)) throw new Error("Your watch list could not be read.");
  return list;
}
