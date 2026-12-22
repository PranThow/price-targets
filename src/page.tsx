import type { AddonContext } from "@wealthfolio/addon-sdk";
import {
  Button,
  Card,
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
import { type Position, useLastMode, usePositions } from "./data";
import { Editor } from "./editor";
import { percentDigits, status } from "./plan";
import { Track } from "./track";

const ROW =
  "hover:bg-muted/50 focus-visible:ring-ring border-border/60 flex w-full cursor-pointer items-start gap-2.5 px-3 py-3.5 text-start transition-colors outline-none not-first:border-t focus-visible:ring-2 focus-visible:ring-inset";

export function SellTargetsPage({ ctx }: { ctx: AddonContext }) {
  const { data: positions, isError, refetch } = usePositions(ctx);
  const lastMode = useLastMode(ctx);
  const [editingId, setEditingId] = useState<string>();
  const editing = positions?.find((p) => p.id === editingId);

  const act: Position[] = [];
  const waiting: { position: Position; gap: number }[] = [];
  const unplanned: Position[] = [];
  for (const position of positions ?? []) {
    if (!position.plan) {
      unplanned.push(position);
      continue;
    }
    const s = status(position.plan, position.price);
    if (s.kind === "reached" || s.kind === "exit") act.push(position);
    else waiting.push({ position, gap: "gap" in s ? Math.abs(s.gap) : Infinity });
  }
  waiting.sort((a, b) => a.gap - b.gap);

  const row = (position: Position) => (
    <button key={position.id} type="button" className={ROW} onClick={() => setEditingId(position.id)}>
      <TickerAvatar symbol={position.symbol} className="size-8 shrink-0" />
      <RowText position={position} />
    </button>
  );

  return (
    <Page>
      <PageHeader heading="Sell targets" />
      <PageContent>
        {isError ? (
          <Card className="space-y-3 p-4">
            <p className="text-sm">Your holdings or saved sell plans couldn't be loaded.</p>
            <Button variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          </Card>
        ) : !positions ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : positions.length === 0 ? (
          <Card className="p-4">
            <p className="text-sm">Nothing to plan yet. Stocks you add to Wealthfolio show up here.</p>
          </Card>
        ) : (
          <>
            <Section title="Time to act">{act.map(row)}</Section>
            <Section title="Closest first">{waiting.map((w) => row(w.position))}</Section>
            <Section title="No target yet">{unplanned.map(row)}</Section>
          </>
        )}
      </PageContent>
      {editing && (
        <Editor
          key={editing.id}
          ctx={ctx}
          position={editing}
          defaultMode={lastMode}
          onClose={() => setEditingId(undefined)}
        />
      )}
    </Page>
  );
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

// Prices and percentages only. The host does not tell addons when balances are
// hidden, so share counts and amounts stay inside the editor.
function RowText({ position }: { position: Position }) {
  const { formatPrice } = useAmountFormatting();
  const { formatPercent: formatRatio } = useNumberFormatting();
  const formatPercent = (ratio: number) => formatRatio(ratio, percentDigits(ratio));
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
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className="min-w-0 flex-1 truncate">{position.symbol}</span>
        <span className="shrink-0 tabular-nums">{price ? money(price) : "—"}</span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-xs">
        <span className="text-muted-foreground min-w-0 flex-1 truncate tabular-nums">{line}</span>
        <span className="shrink-0 tabular-nums">{end}</span>
      </div>
      {plan && (
        <div className="mt-2.5">
          <Track plan={plan} price={price} avgCost={position.avgCost} />
        </div>
      )}
    </div>
  );
}

const Tag = ({ className, children }: { className: string; children: ReactNode }) => (
  <span className={cn("rounded-md px-1.5 py-0.5 font-medium", className)}>{children}</span>
);
