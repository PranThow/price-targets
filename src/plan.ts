export interface Step {
  id: string;
  /** Share of the whole position, 0-100. */
  pct?: number;
  price?: number;
  sold?: boolean;
}

export interface Plan {
  mode: "single" | "steps";
  /** The one price of "single" mode. Kept when switching to steps, and back. */
  price?: number;
  steps: Step[];
  /** Pull-out price: sell whatever is left at or below it. Steps mode only. */
  exit?: number;
  note?: string;
  /** Shares held when the plan was made; step percentages are of this. */
  baseQty: number;
}

export interface Level {
  id: string;
  pct: number;
  price: number;
  sold: boolean;
}

export type Status =
  | { kind: "exit"; price: number }
  | { kind: "reached"; pct: number; price: number }
  | { kind: "waiting"; pct: number; price: number; gap: number }
  /** No steps left to sell, only the pull-out price to watch. */
  | { kind: "guard"; price: number; gap: number }
  | { kind: "done" }
  /** The holding has no market price to compare with. */
  | { kind: "unpriced" };

/** Formatter options that write "50%" and "11.5%" rather than "50.00%". */
export const percentDigits = (ratio: number) => ({ digits: Number.isInteger(+(ratio * 100).toFixed(1)) ? 0 : 1 });

const EPS = 1e-9;
const isPositive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** The filled-in sell levels, cheapest first. */
export function levels(plan: Plan): Level[] {
  if (plan.mode === "single")
    return isPositive(plan.price) ? [{ id: "single", pct: 100, price: plan.price, sold: false }] : [];
  return plan.steps
    .flatMap((s) =>
      isPositive(s.pct) && isPositive(s.price) ? [{ id: s.id, pct: s.pct, price: s.price, sold: !!s.sold }] : [],
    )
    .sort((a, b) => a.price - b.price);
}

export const exitPrice = (plan: Plan) =>
  plan.mode === "steps" && isPositive(plan.exit) ? plan.exit : undefined;

export function status(plan: Plan, price: number | undefined): Status {
  const open = levels(plan).filter((l) => !l.sold);
  const exit = exitPrice(plan);
  if (!open.length && exit === undefined) return { kind: "done" };
  if (!isPositive(price)) return { kind: "unpriced" };
  if (exit !== undefined && price <= exit) return { kind: "exit", price: exit };
  if (!open.length) return { kind: "guard", price: exit!, gap: exit! / price - 1 };
  const hit = open.filter((l) => price >= l.price);
  if (hit.length)
    return { kind: "reached", pct: hit.reduce((sum, l) => sum + l.pct, 0), price: hit[hit.length - 1].price };
  return { kind: "waiting", pct: open[0].pct, price: open[0].price, gap: open[0].price / price - 1 };
}

/**
 * The position the step percentages apply to. Once a step is sold the holding
 * has shrunk (or is about to), so the original size stays; until then buying
 * more grows the plan with it.
 * ponytail: a stock split needs the prices retyped; adjust from split activities if that bites.
 */
export const planShares = (plan: Pick<Plan, "mode" | "steps" | "baseQty">, held: number) =>
  plan.mode === "steps" && plan.steps.some((s) => s.sold) ? plan.baseQty : Math.max(plan.baseQty, held);

export const usedPct = (plan: Plan) => plan.steps.reduce((sum, s) => sum + (s.pct ?? 0), 0);

/** Why the plan cannot be saved, in words for the user. */
export function problem(plan: Plan): string | undefined {
  if (plan.mode === "single") return isPositive(plan.price) ? undefined : "Enter the price you want to sell at.";
  if (plan.steps.some((s) => isPositive(s.pct) !== isPositive(s.price)))
    return "Each step needs both a percentage and a price.";
  const all = levels(plan);
  const exit = exitPrice(plan);
  if (!all.length && exit === undefined) return "Add a step or a pull-out price.";
  if (usedPct(plan) > 100 + EPS) return `Your steps add up to ${+usedPct(plan).toFixed(2)}%. Keep it to 100% or less.`;
  const first = all.find((l) => !l.sold);
  if (exit !== undefined && first && exit >= first.price) return "The pull-out price has to be below your next step.";
  return undefined;
}

/** What is written to storage: blank steps dropped, order fixed, size pinned. */
export function finalize(draft: Plan, held: number): Plan {
  const steps = draft.steps
    .filter((s) => isPositive(s.pct) && isPositive(s.price))
    .sort((a, b) => a.price! - b.price!);
  const anySold = draft.mode === "steps" && steps.some((s) => s.sold);
  return { ...draft, steps, note: draft.note?.trim() || undefined, baseQty: anySold ? draft.baseQty : held };
}

export function parsePlan(raw: string | null): Plan | null {
  if (!raw) return null;
  const p = JSON.parse(raw) as Plan;
  if ((p.mode !== "single" && p.mode !== "steps") || !Array.isArray(p.steps) || !isPositive(p.baseQty))
    throw new Error("A saved sell plan could not be read.");
  return p;
}
