import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AddonContext, Holding } from "@wealthfolio/addon-sdk";
import { useEffect } from "react";
import { type BuyPlan, parseBuyPlan } from "./buy";
import { parsePlan, type Plan } from "./plan";
import { parseWatchList, pendingId, sameWatch, type WatchItem } from "./watch";

export interface Position {
  id: string;
  symbol: string;
  name?: string;
  currency: string;
  shares: number;
  price?: number;
  avgCost?: number;
  /** Money received per share at a price of 1: contract size, minor units. */
  unit: number;
  plan: Plan | null;
  buy: BuyPlan | null;
  /** Searched, not held: the buy target is set before the stock is in Wealthfolio. */
  watching: boolean;
  /** The stock is in Wealthfolio, so it has a price, but you don't hold any. */
  tracked: boolean;
  /** The search result a watched stock came from, to stop watching it. */
  watch?: WatchItem;
}

const POSITIONS = ["sell-targets", "positions"];
const MODE = ["sell-targets", "mode"];
const WATCH_KEY = "watch";
// One key per holding, so edits to different stocks on two devices never collide when they sync.
const planKey = (assetId: string) => `plan.${assetId}`;
// Buy targets have their own keys, so sell plans saved before they existed still load unchanged.
// The host only accepts [A-Za-z0-9_.:-] in keys, so a watched stock's "@" becomes "_".
const buyKey = (assetId: string) => `buy.${assetId.replace(/[^A-Za-z0-9_.:-]/g, "_")}`;

function toPosition(h: Holding, plan: Plan | null, buy: BuyPlan | null): Position {
  const price = h.price || undefined;
  const value = h.marketValue?.local;
  const unit =
    price && value
      ? value / (h.quantity * price)
      : ((h as Holding & { contractMultiplier?: number }).contractMultiplier ?? 1);
  const cost = h.costBasis?.local;
  return {
    id: h.instrument!.id,
    symbol: h.instrument!.symbol,
    name: h.instrument!.name ?? undefined,
    currency: h.localCurrency,
    shares: h.quantity,
    price,
    avgCost: cost ? cost / h.quantity / unit : undefined,
    unit,
    plan,
    buy,
    watching: false,
    tracked: true,
  };
}

/** Last recorded close for an asset Wealthfolio already tracks. */
async function lastClose(ctx: AddonContext, assetId: string): Promise<number | undefined> {
  const quotes = await ctx.api.quotes.getHistory(assetId);
  if (!quotes.length) return undefined;
  return quotes.reduce((latest, q) => (q.timestamp > latest.timestamp ? q : latest)).close;
}

/** Moves a buy plan from a pending key to the asset's key, once the asset exists. Never overwrites. */
async function adoptPlan(ctx: AddonContext, from: string, to: string) {
  if (from === to) return;
  const old = await ctx.api.storage.get(buyKey(from));
  if (!old || (await ctx.api.storage.get(buyKey(to)))) return;
  await ctx.api.storage.set(buyKey(to), old);
  await ctx.api.storage.delete(buyKey(from));
}

/**
 * A searched stock, priced if Wealthfolio already tracks it. Returns null when it is
 * already a holding, since that row is shown with the holdings.
 */
async function resolveWatch(ctx: AddonContext, item: WatchItem, heldIds: Set<string>): Promise<Position | null> {
  let assetId: string | undefined;
  let currency = item.currency ?? "USD";
  let price: number | undefined;
  try {
    const hits = await ctx.api.market.searchTicker(item.symbol);
    const hit =
      hits.find((h) => h.symbol === item.symbol && (h.exchangeMic ?? "") === (item.exchangeMic ?? "")) ??
      hits.find((h) => h.symbol === item.symbol);
    if (hit?.currency) currency = hit.currency;
    if (hit?.isExisting && hit.existingAssetId) assetId = hit.existingAssetId;
  } catch {
    // Offline or provider down: keep the row, without a price.
  }
  const id = assetId ?? pendingId(item);
  await adoptPlan(ctx, pendingId(item), id);
  if (assetId && heldIds.has(assetId)) return null;
  if (assetId) {
    try {
      price = await lastClose(ctx, assetId);
    } catch {
      // No quotes yet: the row still shows its target.
    }
  }
  return {
    id,
    symbol: item.symbol,
    name: item.name,
    currency,
    shares: 0,
    price,
    unit: 1,
    plan: null,
    buy: parseBuyPlan(await ctx.api.storage.get(buyKey(id))),
    watching: true,
    tracked: !!assetId,
    watch: item,
  };
}

/** A watched stock whose lookup failed: still listed, so it can be edited or stopped. */
function unresolvedWatch(item: WatchItem): Position {
  return {
    id: pendingId(item),
    symbol: item.symbol,
    name: item.name,
    currency: item.currency ?? "USD",
    shares: 0,
    unit: 1,
    plan: null,
    buy: null,
    watching: true,
    tracked: false,
    watch: item,
  };
}

/** The reason an action failed, in words, so the toast says what went wrong. */
function reason(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function usePositions(ctx: AddonContext) {
  const client = useQueryClient();
  useEffect(() => {
    const off = ctx.api.events.portfolio.onUpdateComplete(() => {
      void client.invalidateQueries({ queryKey: POSITIONS });
    });
    return () => void off.then((unlisten) => unlisten());
  }, [ctx, client]);

  return useQuery({
    queryKey: POSITIONS,
    queryFn: async () => {
      const held = (await ctx.api.portfolio.getHoldings({ type: "all" })).filter(
        (h) => h.holdingType === "security" && h.instrument && h.quantity > 0,
      );
      // A failed read fails the page: showing "no target" would invite overwriting the plan.
      const positions = await Promise.all(
        held.map(async (h) => {
          const id = h.instrument!.id;
          const [plan, buy] = await Promise.all([ctx.api.storage.get(planKey(id)), ctx.api.storage.get(buyKey(id))]);
          return toPosition(h, parsePlan(plan), parseBuyPlan(buy));
        }),
      );
      const heldIds = new Set(positions.map((p) => p.id));
      // The watch list is extra: if it can't be read or priced, holdings and sell plans still load.
      let watch: WatchItem[] = [];
      try {
        watch = parseWatchList(await ctx.api.storage.get(WATCH_KEY));
      } catch {
        watch = [];
      }
      const watching = (
        await Promise.all(
          watch.map((item) =>
            resolveWatch(ctx, item, heldIds).catch((error: unknown) => {
              console.error("Price Targets: could not load watched stock", item, error);
              return unresolvedWatch(item);
            }),
          ),
        )
      ).filter((p): p is Position => p !== null);
      return [...positions, ...watching].sort((a, b) => a.symbol.localeCompare(b.symbol));
    },
  });
}

/** The mode last saved, which a new plan starts in. */
export const useLastMode = (ctx: AddonContext) =>
  useQuery({
    queryKey: MODE,
    queryFn: async (): Promise<Plan["mode"]> => ((await ctx.api.storage.get("mode")) === "steps" ? "steps" : "single"),
  }).data ?? "single";

export function useAddWatch(ctx: AddonContext) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (item: WatchItem) => {
      const list = parseWatchList(await ctx.api.storage.get(WATCH_KEY));
      if (list.some((w) => sameWatch(w, item))) return;
      await ctx.api.storage.set(WATCH_KEY, JSON.stringify([...list, item]));
    },
    onSuccess: () => client.invalidateQueries({ queryKey: POSITIONS }),
    onError: (error, item) => ctx.api.toast.error(`Couldn't add ${item.symbol} to your watch list: ${reason(error)}`),
  });
}

export function useRemoveWatch(ctx: AddonContext) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ item, id }: { item: WatchItem; id: string }) => {
      const list = parseWatchList(await ctx.api.storage.get(WATCH_KEY));
      await ctx.api.storage.set(WATCH_KEY, JSON.stringify(list.filter((w) => !sameWatch(w, item))));
      // Only delete a target that exists: deleting a missing key can fail, and it isn't needed.
      if (await ctx.api.storage.get(buyKey(id))) await ctx.api.storage.delete(buyKey(id));
    },
    onSuccess: () => client.invalidateQueries({ queryKey: POSITIONS }),
    onError: (error, { item }) => ctx.api.toast.error(`Couldn't stop watching ${item.symbol}: ${reason(error)}`),
  });
}

export function useSaveBuyPlan(ctx: AddonContext) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, plan }: { id: string; plan: BuyPlan | null }) => {
      if (!plan) return ctx.api.storage.delete(buyKey(id));
      await ctx.api.storage.set(buyKey(id), JSON.stringify(plan));
    },
    onSuccess: (_result, { id, plan }) => {
      client.setQueryData<Position[]>(POSITIONS, (all) => all?.map((p) => (p.id === id ? { ...p, buy: plan } : p)));
    },
    onError: (error, { id }) => ctx.api.toast.error(`Your buy target for ${id} wasn't saved: ${reason(error)}`),
  });
}

export function useSavePlan(ctx: AddonContext) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, plan }: { id: string; plan: Plan | null }) => {
      if (!plan) return ctx.api.storage.delete(planKey(id));
      await ctx.api.storage.set(planKey(id), JSON.stringify(plan));
      await ctx.api.storage.set("mode", plan.mode);
    },
    onSuccess: (_result, { id, plan }) => {
      client.setQueryData<Position[]>(POSITIONS, (all) => all?.map((p) => (p.id === id ? { ...p, plan } : p)));
      if (plan) client.setQueryData(MODE, plan.mode);
    },
    onError: (error, { id }) => ctx.api.toast.error(`Your sell plan for ${id} wasn't saved: ${reason(error)}`),
  });
}
