import type { AddonContext } from "@wealthfolio/addon-sdk";
import {
  AnimatedToggleGroup,
  Button,
  Icons,
  MoneyInput,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Textarea,
  TickerAvatar,
  cn,
  useAmountFormatting,
  useIsMobile,
  useNumberFormatting,
} from "@wealthfolio/ui";
import { useState } from "react";
import { type Position, useSavePlan } from "./data";
import { type Plan, type Step, exitPrice, finalize, levels, percentDigits, planShares, problem, usedPct } from "./plan";
import { Track } from "./track";

const MODES = [
  { value: "single" as const, label: "One price" },
  { value: "steps" as const, label: "In steps" },
];
const QUICK_GAINS = [0.1, 0.25, 0.5, 1];

let nextId = 0;
const newStep = (pct?: number, price?: number): Step => ({ id: `${Date.now()}-${nextId++}`, pct, price });

const withMode = (plan: Plan, mode: Plan["mode"]): Plan => ({
  ...plan,
  mode,
  // First time in steps: start from the price already typed.
  steps: mode === "steps" && !plan.steps.length ? [newStep(50, plan.price), newStep(25)] : plan.steps,
});

interface EditorProps {
  ctx: AddonContext;
  position: Position;
  defaultMode: Plan["mode"];
  onClose: () => void;
}

export function Editor({ ctx, position, defaultMode, onClose }: EditorProps) {
  const { symbol, name, currency, shares, price, avgCost, unit, plan: saved } = position;
  const isMobile = useIsMobile();
  const { formatPrice, formatAmount } = useAmountFormatting();
  const { formatPercent: formatRatio, formatQuantity } = useNumberFormatting();
  const formatPercent = (ratio: number) => formatRatio(ratio, percentDigits(ratio));
  const save = useSavePlan(ctx);
  const [initial] = useState<Plan>(() => {
    const plan = saved ?? withMode({ mode: "single", steps: [], baseQty: shares }, defaultMode);
    return { ...plan, baseQty: planShares(plan, shares) };
  });
  const [draft, setDraft] = useState(initial);
  const [showProblem, setShowProblem] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const dirty = draft !== initial;
  const issue = problem(draft);
  const total = planShares(draft, shares);
  const patch = (change: Partial<Plan>) => setDraft((d) => ({ ...d, ...change }));
  const patchStep = (id: string, change: Partial<Step>) =>
    setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? { ...s, ...change } : s)) }));

  const money = (value: number) => formatAmount(value, currency);
  const signed = (ratio: number) => `${ratio >= 0 ? "+" : ""}${formatPercent(ratio)}`;
  const fromNow = (target: number) => (price ? `${signed(target / price - 1)} from now` : undefined);
  const stepShares = (pct: number) => (total * pct) / 100;
  const facts = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" · ");

  const open = levels(draft).filter((l) => !l.sold);
  const openShares = open.reduce((sum, l) => sum + stepShares(l.pct), 0);
  const proceeds = open.reduce((sum, l) => sum + stepShares(l.pct) * l.price * unit, 0);
  const gain = avgCost && openShares ? proceeds / (openShares * avgCost * unit) - 1 : undefined;
  const outcome = open.length
    ? facts(money(proceeds), gain !== undefined && `${signed(gain)} on cost`)
    : undefined;
  const keptPct = 100 - usedPct(draft);
  const exit = exitPrice(draft);

  const submit = async (plan: Plan | null) => {
    if (plan && issue) return setShowProblem(true);
    try {
      await save.mutateAsync({ id: position.id, plan: plan && finalize(plan, shares) });
      onClose();
    } catch {
      // useSavePlan already told the user; keep the sheet and what they typed.
    }
  };

  return (
    <Sheet
      open
      onOpenChange={(isOpen, details) => {
        // A stray tap beside the sheet must not throw typed prices away.
        if (isOpen || (dirty && details.reason === "outside-press")) return;
        onClose();
      }}
    >
      <SheetContent
        side={isMobile ? "bottom" : "inline-end"}
        className={cn("flex flex-col gap-0 p-0", isMobile ? "mx-1 max-h-[92%] rounded-t-4xl" : "sm:max-w-md")}
      >
        <div className="flex items-center gap-3 px-5 pt-5 pe-16 pb-4">
          <TickerAvatar symbol={symbol} className="size-10 shrink-0" />
          <div className="min-w-0">
            <SheetTitle className="truncate text-lg font-semibold">{symbol}</SheetTitle>
            <SheetDescription className="text-muted-foreground truncate text-sm">{name}</SheetDescription>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-5">
          <dl className="flex justify-between gap-3 text-sm">
            <Fact label="Price now" value={price ? formatPrice(price, currency) : "—"} />
            <Fact label="Average cost" value={avgCost ? formatPrice(avgCost, currency) : "—"} />
            <Fact label="Shares" value={formatQuantity(shares)} />
          </dl>

          <AnimatedToggleGroup
            aria-label="How to sell"
            items={MODES}
            value={draft.mode}
            onValueChange={(mode) => {
              setShowProblem(false);
              setDraft((d) => withMode(d, mode));
            }}
            size="md"
            className="flex w-full [&>button]:flex-1"
          />

          {draft.mode === "single" ? (
            <div className="space-y-4 text-center">
              <label className="block">
                <span className="text-muted-foreground text-sm">Sell everything at ({currency})</span>
                <MoneyInput
                  value={draft.price}
                  onValueChange={(value) => patch({ price: value })}
                  autoFocus={!saved}
                  data-testid="single-price"
                  className="mt-2 h-20 rounded-2xl text-center text-4xl font-semibold tabular-nums md:text-4xl"
                />
              </label>
              {price && (
                <div className="grid grid-cols-4 gap-2" role="group" aria-label="Set from today's price">
                  {QUICK_GAINS.map((up) => (
                    <Button
                      key={up}
                      variant="outline"
                      className="px-0 tabular-nums"
                      onClick={() => patch({ price: Number((price * (1 + up)).toPrecision(5)) })}
                    >
                      {signed(up)}
                    </Button>
                  ))}
                </div>
              )}
              {outcome && (
                <p className="text-muted-foreground text-sm tabular-nums">
                  {facts(fromNow(open[0].price), outcome)}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <ul className="divide-border divide-y rounded-2xl border">
                {draft.steps.map((step, i) => (
                  <li key={step.id} className="p-3">
                    <div className="flex items-center gap-2">
                      <Button
                        variant={step.sold ? "default" : "outline"}
                        size="icon"
                        className="shrink-0 rounded-full"
                        aria-pressed={!!step.sold}
                        aria-label={`Step ${i + 1} sold`}
                        onClick={() => patchStep(step.id, { sold: !step.sold })}
                      >
                        <Icons.Check className={cn("size-4", !step.sold && "opacity-25")} />
                      </Button>
                      <MoneyInput
                        aria-label={`Step ${i + 1} percentage of your shares`}
                        value={step.pct}
                        onValueChange={(pct) => patchStep(step.id, { pct })}
                        maxDecimalPlaces={2}
                        placeholder="25"
                        className="w-16 px-2 text-center text-base tabular-nums"
                      />
                      <span className="text-muted-foreground shrink-0 text-sm">% at</span>
                      <MoneyInput
                        aria-label={`Step ${i + 1} price in ${currency}`}
                        value={step.price}
                        onValueChange={(value) => patchStep(step.id, { price: value })}
                        placeholder="Price"
                        className="min-w-0 flex-1 text-base tabular-nums"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground -me-2 shrink-0"
                        aria-label={`Remove step ${i + 1}`}
                        onClick={() => patch({ steps: draft.steps.filter((s) => s.id !== step.id) })}
                      >
                        <Icons.X className="size-4" />
                      </Button>
                    </div>
                    {!!step.pct && !!step.price && (
                      <p className="text-muted-foreground mt-1.5 ps-13 text-xs tabular-nums">
                        {facts(
                          `${formatQuantity(+stepShares(step.pct).toFixed(4))} shares`,
                          money(stepShares(step.pct) * step.price * unit),
                          step.sold ? "sold" : price && price >= step.price ? "reached, tick once sold" : fromNow(step.price),
                        )}
                      </p>
                    )}
                  </li>
                ))}
                <li className="flex items-center justify-between gap-2 py-1 ps-3 pe-4">
                  <Button
                    variant="ghost"
                    className="-ms-1"
                    disabled={keptPct <= 0}
                    onClick={() => patch({ steps: [...draft.steps, newStep(Math.min(25, +keptPct.toFixed(2)))] })}
                  >
                    <Icons.Plus className="size-4" />
                    Add step
                  </Button>
                  <span className={cn("text-sm tabular-nums", keptPct < 0 ? "text-destructive" : "text-muted-foreground")}>
                    {keptPct < 0 ? `${formatPercent(-keptPct / 100)} too much` : `Keep ${formatPercent(keptPct / 100)}`}
                  </span>
                </li>
              </ul>

              <label className="flex items-center gap-3 rounded-2xl border p-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Pull out at</span>
                  <span className="text-muted-foreground block text-xs tabular-nums">
                    {(exit && fromNow(exit)) || "Sell what's left if it falls this far"}
                  </span>
                </span>
                <MoneyInput
                  aria-label={`Pull-out price in ${currency}`}
                  value={draft.exit}
                  onValueChange={(value) => patch({ exit: value })}
                  placeholder="Optional"
                  className="w-32 text-base tabular-nums"
                />
              </label>

              <Track
                marks={levels(draft).map((l) => ({ id: l.id, price: l.price, done: l.sold }))}
                exit={exit}
                price={price}
                avgCost={avgCost}
              />
              {outcome && (
                <p className="text-muted-foreground text-center text-sm tabular-nums">
                  Left to sell: {outcome}
                </p>
              )}
            </div>
          )}

          <Textarea
            aria-label="Note"
            value={draft.note ?? ""}
            onChange={(e) => patch({ note: e.target.value })}
            placeholder="Why these prices? Paste your research here."
            rows={2}
            className="text-base"
          />

          <div className="flex justify-between gap-2">
            <Button
              variant="ghost"
              className="-ms-3"
              // Leaving would drop unsaved prices.
              disabled={dirty}
              onClick={() => void ctx.api.navigation.navigate(`/holdings/${encodeURIComponent(position.id)}`)}
            >
              View holding
              <Icons.ArrowRight className="size-4 rtl:rotate-180" />
            </Button>
            {saved && (
              <Button
                variant="ghost"
                className="text-destructive -me-3"
                disabled={save.isPending}
                onClick={() => (confirmRemove ? void submit(null) : setConfirmRemove(true))}
              >
                {confirmRemove ? "Tap again to remove" : "Remove"}
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-2 border-t px-5 py-4">
          {showProblem && issue && (
            <p role="alert" className="text-destructive text-sm">
              {issue}
            </p>
          )}
          <Button className="h-12 w-full text-base" disabled={save.isPending} onClick={() => void submit(draft)}>
            Save
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="font-medium tabular-nums">{value}</dd>
  </div>
);
