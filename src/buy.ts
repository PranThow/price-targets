/** A buy target: buy these shares once the price falls to each step. */
export interface BuyStep {
  id: string;
  shares?: number;
  price?: number;
  bought?: boolean;
}

export interface BuyPlan {
  steps: BuyStep[];
  /** Stop buying if the price climbs to this. */
  giveUp?: number;
  note?: string;
}

export interface BuyLevel {
  id: string;
  shares: number;
  price: number;
  bought: boolean;
}

export type BuyStatus =
  | { kind: "give-up"; price: number }
  | { kind: "reached"; shares: number; price: number }
  | { kind: "waiting"; shares: number; price: number; gap: number }
  | { kind: "done" }
  | { kind: "unpriced" };

const EPS = 1e-9;
const isPositive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** The filled-in buy levels, highest price first: the first one reached is the next to fill. */
export function buyLevels(plan: BuyPlan): BuyLevel[] {
  return plan.steps
    .flatMap((s) =>
      isPositive(s.shares) && isPositive(s.price)
        ? [{ id: s.id, shares: s.shares, price: s.price, bought: !!s.bought }]
        : [],
    )
    .sort((a, b) => b.price - a.price);
}

export const buyGiveUp = (plan: BuyPlan) => (isPositive(plan.giveUp) ? plan.giveUp : undefined);

export function buyStatus(plan: BuyPlan, price: number | undefined): BuyStatus {
  const open = buyLevels(plan).filter((l) => !l.bought);
  const giveUp = buyGiveUp(plan);
  if (!open.length) return { kind: "done" };
  if (!isPositive(price)) return { kind: "unpriced" };
  if (giveUp !== undefined && price >= giveUp) return { kind: "give-up", price: giveUp };
  const hit = open.filter((l) => price <= l.price);
  if (hit.length)
    return { kind: "reached", shares: hit.reduce((sum, l) => sum + l.shares, 0), price: hit[0].price };
  return { kind: "waiting", shares: open[0].shares, price: open[0].price, gap: price / open[0].price - 1 };
}

/** Why the buy plan cannot be saved, in words for the user. */
export function buyProblem(plan: BuyPlan): string | undefined {
  if (plan.steps.some((s) => isPositive(s.shares) !== isPositive(s.price)))
    return "Each buy needs both a number of shares and a price.";
  const levels = buyLevels(plan);
  if (!levels.length) return "Add a buy at a price.";
  const top = levels[0].price;
  if (isPositive(plan.giveUp) && plan.giveUp <= top + EPS)
    return "The give-up price has to be above your highest buy price.";
  return undefined;
}

/** What is written to storage: blank steps dropped, highest price first. */
export function buyFinalize(draft: BuyPlan): BuyPlan {
  const steps = draft.steps
    .filter((s) => isPositive(s.shares) && isPositive(s.price))
    .sort((a, b) => b.price! - a.price!);
  return { ...draft, steps, note: draft.note?.trim() || undefined };
}

export function parseBuyPlan(raw: string | null): BuyPlan | null {
  if (!raw) return null;
  const p = JSON.parse(raw) as BuyPlan;
  if (!Array.isArray(p.steps)) throw new Error("A saved buy target could not be read.");
  return p;
}
