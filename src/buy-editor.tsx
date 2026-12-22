import type { AddonContext } from "@wealthfolio/addon-sdk";
import {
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
import { type BuyPlan, type BuyStep, buyFinalize, buyLevels, buyProblem } from "./buy";
import { type Position, useRemoveWatch, useSaveBuyPlan } from "./data";
import { percentDigits } from "./plan";
import { Track } from "./track";

let nextId = 0;
const newStep = (shares?: number, price?: number): BuyStep => ({ id: `${Date.now()}-${nextId++}`, shares, price });

interface BuyEditorProps {
  ctx: AddonContext;
  position: Position;
  onClose: () => void;
}

export function BuyEditor({ ctx, position, onClose }: BuyEditorProps) {
  const { symbol, name, currency, shares, price, avgCost, unit, buy: saved, watch, watching, tracked } = position;
  const isMobile = useIsMobile();
  const { formatPrice, formatAmount } = useAmountFormatting();
  const { formatPercent: formatRatio, formatQuantity } = useNumberFormatting();
  const formatPercent = (ratio: number) => formatRatio(ratio, percentDigits(ratio));
  const save = useSaveBuyPlan(ctx);
  const removeWatch = useRemoveWatch(ctx);
  const [initial] = useState<BuyPlan>(() => saved ?? { steps: [newStep(10)] });
  const [draft, setDraft] = useState(initial);
  const [showProblem, setShowProblem] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const dirty = draft !== initial;
  const issue = buyProblem(draft);
  const patch = (change: Partial<BuyPlan>) => setDraft((d) => ({ ...d, ...change }));
  const patchStep = (id: string, change: Partial<BuyStep>) =>
    setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? { ...s, ...change } : s)) }));

  const money = (value: number) => formatAmount(value, currency);
  const signed = (ratio: number) => `${ratio >= 0 ? "+" : ""}${formatPercent(ratio)}`;
  const fromNow = (target: number) => (price ? `${signed(target / price - 1)} from now` : undefined);
  const facts = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" · ");

  const open = buyLevels(draft).filter((l) => !l.bought);
  const openShares = open.reduce((sum, l) => sum + l.shares, 0);
  const cost = open.reduce((sum, l) => sum + l.shares * l.price * unit, 0);
  const giveUp = draft.giveUp && draft.giveUp > 0 ? draft.giveUp : undefined;

  const submit = async (plan: BuyPlan | null) => {
    if (plan && issue) return setShowProblem(true);
    try {
      await save.mutateAsync({ id: position.id, plan: plan && buyFinalize(plan) });
      onClose();
    } catch {
      // useSaveBuyPlan already told the user; keep the sheet and what they typed.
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
          {watching && !tracked && (
            <p className="text-muted-foreground rounded-xl border p-3 text-sm">
              {symbol} isn't in Wealthfolio yet, so there's no price to compare against. Your target is saved and
              starts working once the stock is added.
            </p>
          )}

          <div className="space-y-3">
            <ul className="divide-border divide-y rounded-2xl border">
              {draft.steps.map((step, i) => (
                <li key={step.id} className="p-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant={step.bought ? "default" : "outline"}
                      size="icon"
                      className="shrink-0 rounded-full"
                      aria-pressed={!!step.bought}
                      aria-label={`Buy ${i + 1} done`}
                      onClick={() => patchStep(step.id, { bought: !step.bought })}
                    >
                      <Icons.Check className={cn("size-4", !step.bought && "opacity-25")} />
                    </Button>
                    <MoneyInput
                      aria-label={`Buy ${i + 1} shares`}
                      value={step.shares}
                      onValueChange={(value) => patchStep(step.id, { shares: value })}
                      maxDecimalPlaces={4}
                      placeholder="Shares"
                      className="w-24 px-2 text-center text-base tabular-nums"
                    />
                    <span className="text-muted-foreground shrink-0 text-sm">shares at</span>
                    <MoneyInput
                      aria-label={`Buy ${i + 1} price in ${currency}`}
                      value={step.price}
                      onValueChange={(value) => patchStep(step.id, { price: value })}
                      placeholder="Price"
                      className="min-w-0 flex-1 text-base tabular-nums"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground -me-2 shrink-0"
                      aria-label={`Remove buy ${i + 1}`}
                      onClick={() => patch({ steps: draft.steps.filter((s) => s.id !== step.id) })}
                    >
                      <Icons.X className="size-4" />
                    </Button>
                  </div>
                  {!!step.shares && !!step.price && (
                    <p className="text-muted-foreground mt-1.5 ps-13 text-xs tabular-nums">
                      {facts(
                        money(step.shares * step.price * unit),
                        step.bought ? "bought" : price && price <= step.price ? "reached, tick once bought" : fromNow(step.price),
                      )}
                    </p>
                  )}
                </li>
              ))}
              <li className="flex items-center justify-between gap-2 py-1 ps-3 pe-4">
                <Button variant="ghost" className="-ms-1" onClick={() => patch({ steps: [...draft.steps, newStep(10)] })}>
                  <Icons.Plus className="size-4" />
                  Add buy
                </Button>
                {open.length > 0 && (
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {formatQuantity(+openShares.toFixed(4))} shares · {money(cost)}
                  </span>
                )}
              </li>
            </ul>

            <label className="flex items-center gap-3 rounded-2xl border p-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Give up above</span>
                <span className="text-muted-foreground block text-xs tabular-nums">
                  {(giveUp && fromNow(giveUp)) || "Stop buying if the price climbs this far"}
                </span>
              </span>
              <MoneyInput
                aria-label={`Give-up price in ${currency}`}
                value={draft.giveUp}
                onValueChange={(value) => patch({ giveUp: value })}
                placeholder="Optional"
                className="w-32 text-base tabular-nums"
              />
            </label>

            <Track
              marks={buyLevels(draft).map((l) => ({ id: l.id, price: l.price, done: l.bought }))}
              exit={giveUp}
              price={price}
            />
          </div>

          <Textarea
            aria-label="Note"
            value={draft.note ?? ""}
            onChange={(e) => patch({ note: e.target.value })}
            placeholder="Why these prices? Paste your research here."
            rows={2}
            className="text-base"
          />

          <div className="flex justify-between gap-2">
            {!watching ? (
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
            ) : (
              <span />
            )}
            {watch && (
              <Button
                variant="ghost"
                className="text-muted-foreground -me-3"
                disabled={removeWatch.isPending}
                onClick={() => {
                  removeWatch.mutate({ item: watch, id: position.id });
                  onClose();
                }}
              >
                Stop watching
              </Button>
            )}
            {saved && !watch && (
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
