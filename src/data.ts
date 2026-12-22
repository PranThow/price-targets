import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AddonContext, Holding } from "@wealthfolio/addon-sdk";
import { useEffect } from "react";
import { parsePlan, type Plan } from "./plan";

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
}

const POSITIONS = ["sell-targets", "positions"];
const MODE = ["sell-targets", "mode"];
// One key per holding, so edits to different stocks on two devices never collide when they sync.
const planKey = (assetId: string) => `plan.${assetId}`;

function toPosition(h: Holding, plan: Plan | null): Position {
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
  };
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
        held.map(async (h) => toPosition(h, parsePlan(await ctx.api.storage.get(planKey(h.instrument!.id))))),
      );
      return positions.sort((a, b) => a.symbol.localeCompare(b.symbol));
    },
  });
}

/** The mode last saved, which a new plan starts in. */
export const useLastMode = (ctx: AddonContext) =>
  useQuery({
    queryKey: MODE,
    queryFn: async (): Promise<Plan["mode"]> => ((await ctx.api.storage.get("mode")) === "steps" ? "steps" : "single"),
  }).data ?? "single";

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
    onError: () => ctx.api.toast.error("Your sell plan wasn't saved. Try again."),
  });
}
