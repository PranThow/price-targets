import type { AddonContext } from "@wealthfolio/addon-sdk";
import {
  AnimatedToggleGroup,
  Button,
  Card,
  Icons,
  Page,
  PageContent,
  PageHeader,
  Skeleton,
  TickerAvatar,
  cn,
  useAmountFormatting,
  useNumberFormatting,
} from "@wealthfolio/ui";
import { type ReactNode, useState } from "react";
import { buyGiveUp, buyLevels, buyStatus } from "./buy";
import { BuyEditor } from "./buy-editor";
import { type Position, useAddWatch, useLastMode, usePositions } from "./data";
import { Editor } from "./editor";
import { exitPrice, levels, percentDigits, status } from "./plan";
import { Track } from "./track";
import { WatchSearch } from "./watch-search";
import { pendingId } from "./watch";

const ROW =
  "hover:bg-muted/50 focus-visible:ring-ring border-border/60 flex w-full cursor-pointer items-start gap-2.5 px-3 py-3.5 text-start transition-colors outline-none not-first:border-t focus-visible:ring-2 focus-visible:ring-inset";

type Side = "sell" | "buy";
const SIDES = [
  { value: "sell" as const, label: "Sell" },
  { value: "buy" as const, label: "Buy" },
];

export function SellTargetsPage({ ctx }: { ctx: AddonContext }) {
  const { data: positions, isError, error, refetch } = usePositions(ctx);
  const lastMode = useLastMode(ctx);
  const [side, setSide] = useState<Side>("sell");
  const [editing, setEditing] = useState<{ side: Side; id: string }>();
  const [searching, setSearching] = useState(false);
  const addWatch = useAddWatch(ctx);
  const editingPosition = positions?.find((p) => p.id === editing?.id);

  // Each side sorts into the same three sections: act now, closest first, not set yet.
  const act: Position[] = [];
  const waiting: { position: Position; gap: number }[] = [];
  const unplanned: Position[] = [];
  for (const position of positions ?? []) {
    // Searched stocks only have buy targets, so they stay off the sell list.
    if (side === "sell" && position.watching) continue;
    if (side === "sell") {
      if (!position.plan) {
        unplanned.push(position);
        continue;
      }
      const s = status(position.plan, position.price);
      if (s.kind === "reached" || s.kind === "exit") act.push(position);
      else waiting.push({ position, gap: "gap" in s ? Math.abs(s.gap) : Infinity });
    } else {
      if (!position.buy) {
        unplanned.push(position);
        continue;
      }
      const s = buyStatus(position.buy, position.price);
      if (s.kind === "reached" || s.kind === "give-up") act.push(position);
      else waiting.push({ position, gap: "gap" in s ? Math.abs(s.gap) : Infinity });
    }
  }
  waiting.sort((a, b) => a.gap - b.gap);

  const row = (position: Position) => (
    <button
      key={position.id}
      type="button"
      className={ROW}
      onClick={() => setEditing({ side, id: position.id })}
    >
      <TickerAvatar symbol={position.symbol} className="size-8 shrink-0" />
      {side === "sell" ? <SellRowText position={position} /> : <BuyRowText position={position} />}
    </button>
  );

  return (
    <Page>
      <PageHeader
        heading="Targets"
        actions={
          <AnimatedToggleGroup
            aria-label="Sell or buy targets"
            items={SIDES}
            value={side}
            onValueChange={setSide}
            size="sm"
          />
        }
      />
      <PageContent>
        {isError ? (
          <Card className="space-y-3 p-4">
            <p className="text-sm">Your holdings or saved targets couldn't be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
            <details className="text-xs">
              <summary className="text-muted-foreground cursor-pointer">Advanced: error details</summary>
              <pre className="bg-muted mt-2 max-h-64 overflow-auto rounded-md p-2 font-mono break-all whitespace-pre-wrap">
                {errorDetails(error)}
              </pre>
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => void navigator.clipboard?.writeText(errorDetails(error))}
              >
                Copy details
              </Button>
            </details>
          </Card>
        ) : !positions ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : positions.length === 0 ? (
          <Card className="p-4">
            <p className="text-sm">Nothing to plan yet. Stocks you add to Wealthfolio show up here.</p>
          </Card>
        ) : (
          <>
            {side === "buy" && (
              <Button variant="outline" className="w-full" onClick={() => setSearching(true)}>
                <Icons.Plus className="size-4" />
                Find a stock to set a buy target on
              </Button>
            )}
            <Section title={side === "sell" ? "Time to act" : "Time to buy"}>{act.map(row)}</Section>
            <Section title="Closest first">{waiting.map((w) => row(w.position))}</Section>
            <Section title="No target yet">{unplanned.map(row)}</Section>
          </>
        )}
      </PageContent>
      {searching && (
        <WatchSearch
          ctx={ctx}
          onClose={() => setSearching(false)}
          onPick={(item, result) => {
            const id = result.isExisting && result.existingAssetId ? result.existingAssetId : pendingId(item);
            setSearching(false);
            setSide("buy");
            void addWatch.mutateAsync(item).then(() => setEditing({ side: "buy", id }));
          }}
        />
      )}
      {editingPosition && editing?.side === "sell" && (
        <Editor
          key={`sell-${editingPosition.id}`}
          ctx={ctx}
          position={editingPosition}
          defaultMode={lastMode}
          onClose={() => setEditing(undefined)}
        />
      )}
      {editingPosition && editing?.side === "buy" && (
        <BuyEditor
          key={`buy-${editingPosition.id}`}
          ctx={ctx}
          position={editingPosition}
          onClose={() => setEditing(undefined)}
        />
      )}
    </Page>
  );
}

/** The error text, with its stack, for copying into a bug report. */
function errorDetails(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}\n${error.stack ?? ""}`;
  try {
    return JSON.stringify(error, null, 2) ?? String(error);
  } catch {
    return String(error);
  }
}

function Section({ title, children }: { title: string; children: ReactNode[] }) {
  if (!children.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-muted-foreground px-3 text-sm font-medium">{title}</h2>
      <Card className="gap-0 overflow-hidden p-0">{children}</Card>
    </section>
  );
}

const usePercent = () => {
  const { formatPercent: formatRatio } = useNumberFormatting();
  return (ratio: number) => formatRatio(ratio, percentDigits(ratio));
};

// Prices and percentages only. The host does not tell addons when balances are
// hidden, so share counts and amounts stay inside the editor.
function SellRowText({ position }: { position: Position }) {
  const { formatPrice } = useAmountFormatting();
  const formatPercent = usePercent();
  const { plan, price, currency } = position;
  const money = (value: number) => formatPrice(value, currency);

  let line = position.name ?? "";
  let end: ReactNode = <span className="font-medium">Set target</span>;
  if (plan) {
    const s = status(plan, price);
    const sell = (pct: number) => (pct >= 100 ? "Sell all" : `Sell ${formatPercent(pct / 100)}`);
    switch (s.kind) {
      case "waiting":
        line = `${sell(s.pct)} at ${money(s.price)}`;
        end = <span className="text-muted-foreground">{formatPercent(s.gap)} to go</span>;
        break;
      case "guard":
        line = `Pull out at ${money(s.price)}`;
        end = <span className="text-muted-foreground">{formatPercent(-s.gap)} above</span>;
        break;
      case "reached":
        line = `${sell(s.pct)}, target was ${money(s.price)}`;
        end = <Tag className="bg-gain-subtle text-gain-subtle-foreground">Reached</Tag>;
        break;
      case "exit":
        line = `Fell to your ${money(s.price)} pull-out price`;
        end = <Tag className="bg-loss-subtle text-loss-subtle-foreground">Pull out</Tag>;
        break;
      case "done":
        line = "Every step sold";
        end = null;
        break;
      case "unpriced":
        line = "Waiting for a market price";
        end = null;
    }
  }

  return (
    <RowFrame position={position} line={line} end={end}>
      {plan && (
        <Track
          marks={levels(plan).map((l) => ({ id: l.id, price: l.price, done: l.sold }))}
          exit={exitPrice(plan)}
          price={price}
          avgCost={position.avgCost}
        />
      )}
    </RowFrame>
  );
}

function BuyRowText({ position }: { position: Position }) {
  const { formatPrice } = useAmountFormatting();
  const { formatQuantity } = useNumberFormatting();
  const formatPercent = usePercent();
  const { buy, price, currency } = position;
  const money = (value: number) => formatPrice(value, currency);

  let line = position.name ?? "";
  let end: ReactNode = <span className="font-medium">Set target</span>;
  if (buy) {
    const s = buyStatus(buy, price);
    switch (s.kind) {
      case "waiting":
        // Waiting means the price is still above the next buy, so the gap is how far it must fall.
        line = `Buy ${formatQuantity(s.shares)} shares at ${money(s.price)}`;
        end = <span className="text-muted-foreground">{formatPercent(s.gap)} to fall</span>;
        break;
      case "reached":
        line = `Buy ${formatQuantity(s.shares)} shares, target was ${money(s.price)}`;
        end = <Tag className="bg-gain-subtle text-gain-subtle-foreground">Buy now</Tag>;
        break;
      case "give-up":
        line = `Stop buying above ${money(s.price)}`;
        end = <Tag className="bg-loss-subtle text-loss-subtle-foreground">Give up</Tag>;
        break;
      case "done":
        line = "Every buy done";
        end = null;
        break;
      case "unpriced":
        line = position.watching && !position.tracked ? "Not in Wealthfolio yet, so no price" : "Waiting for a market price";
        end = null;
    }
  }

  return (
    <RowFrame position={position} line={line} end={end}>
      {buy && (
        <Track
          marks={buyLevels(buy).map((l) => ({ id: l.id, price: l.price, done: l.bought }))}
          exit={buyGiveUp(buy)}
          price={price}
        />
      )}
    </RowFrame>
  );
}

function RowFrame({
  position,
  line,
  end,
  children,
}: {
  position: Position;
  line: string;
  end: ReactNode;
  children: ReactNode;
}) {
  const { formatPrice } = useAmountFormatting();
  const { price, currency } = position;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className="min-w-0 flex-1 truncate">{position.symbol}</span>
        <span className="shrink-0 tabular-nums">{price ? formatPrice(price, currency) : "—"}</span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-xs">
        <span className="text-muted-foreground min-w-0 flex-1 truncate tabular-nums">{line}</span>
        <span className="shrink-0 tabular-nums">{end}</span>
      </div>
      {children && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

const Tag = ({ className, children }: { className: string; children: ReactNode }) => (
  <span className={cn("rounded-md px-1.5 py-0.5 font-medium", className)}>{children}</span>
);
