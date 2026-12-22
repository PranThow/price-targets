import { cn } from "@wealthfolio/ui";
import { exitPrice, levels, type Plan } from "./plan";

/** Where today's price sits between the pull-out price and the sell steps. Decorative: the text beside it says the same. */
export function Track({ plan, price, avgCost }: { plan: Plan; price?: number; avgCost?: number }) {
  const marks = levels(plan);
  const exit = exitPrice(plan);
  if (!price || (!marks.length && exit === undefined)) return null;

  const start = exit ?? Math.min(avgCost ?? price, price, ...marks.map((m) => m.price));
  const lo = Math.min(start, price);
  const hi = Math.max(price, ...marks.map((m) => m.price));
  const at = (value: number) => `${hi > lo ? ((value - lo) / (hi - lo)) * 100 : 50}%`;

  return (
    <div aria-hidden className="relative mx-1.5 h-3">
      <div className="bg-muted absolute inset-x-0 top-1 h-1 rounded-full" />
      <div className="bg-foreground/25 absolute start-0 top-1 h-1 rounded-full" style={{ width: at(price) }} />
      {exit !== undefined && <Mark at={at(exit)} className="bg-loss" />}
      {marks.map((m) => (
        <Mark key={m.id} at={at(m.price)} className={m.sold ? "bg-muted-foreground" : "bg-gain"} />
      ))}
      <div
        className="border-background bg-foreground absolute top-0 size-3 -translate-x-1/2 rounded-full border-2 transition-[inset-inline-start] duration-200 rtl:translate-x-1/2"
        style={{ insetInlineStart: at(price) }}
      />
    </div>
  );
}

const Mark = ({ at, className }: { at: string; className: string }) => (
  <div
    className={cn(
      "absolute top-0 h-3 w-1 -translate-x-1/2 rounded-full transition-[inset-inline-start] duration-200 rtl:translate-x-1/2",
      className,
    )}
    style={{ insetInlineStart: at }}
  />
);
