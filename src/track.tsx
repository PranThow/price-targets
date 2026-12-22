import { cn } from "@wealthfolio/ui";

export interface TrackMark {
  id: string;
  price: number;
  /** Filled in already: drawn grey. */
  done?: boolean;
}

/**
 * Today's price between a plan's marks, with the give-up or pull-out price in red.
 * Decorative: the text beside it says the same.
 */
export function Track({
  marks,
  exit,
  price,
  avgCost,
}: {
  marks: TrackMark[];
  exit?: number;
  price?: number;
  avgCost?: number;
}) {
  if (!price || (!marks.length && exit === undefined)) return null;

  const points = [price, ...marks.map((m) => m.price), ...(exit !== undefined ? [exit] : []), ...(avgCost ? [avgCost] : [])];
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const at = (value: number) => `${hi > lo ? ((value - lo) / (hi - lo)) * 100 : 50}%`;

  return (
    <div aria-hidden className="relative mx-1.5 h-3">
      <div className="bg-muted absolute inset-x-0 top-1 h-1 rounded-full" />
      <div className="bg-foreground/25 absolute start-0 top-1 h-1 rounded-full" style={{ width: at(price) }} />
      {exit !== undefined && <Mark at={at(exit)} className="bg-loss" />}
      {marks.map((m) => (
        <Mark key={m.id} at={at(m.price)} className={m.done ? "bg-muted-foreground" : "bg-gain"} />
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
