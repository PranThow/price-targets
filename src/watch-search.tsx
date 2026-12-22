import type { AddonContext, SymbolSearchResult } from "@wealthfolio/addon-sdk";
import {
  Badge,
  Icons,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  TickerAvatar,
  useIsMobile,
} from "@wealthfolio/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { WatchItem } from "./watch";

/** Search any listed stock and pick one to set a buy target on. */
export function WatchSearch({
  ctx,
  onPick,
  onClose,
}: {
  ctx: AddonContext;
  onPick: (item: WatchItem, result: SymbolSearchResult) => void;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  // Wait for a pause in typing so each keystroke doesn't hit the provider.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim().toUpperCase()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, isFetching, isError } = useQuery({
    queryKey: ["sell-targets", "search", query],
    queryFn: () => ctx.api.market.searchTicker(query),
    enabled: query.length >= 2,
    staleTime: 5 * 60_000,
  });

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={isMobile ? "bottom" : "inline-end"}
        // Full screen on phones: a bottom sheet is what the keyboard pushes around.
        className={isMobile ? "inset-0 h-dvh max-h-none w-full rounded-none" : "sm:max-w-md"}
      >
        <div className="space-y-4 px-5 pt-5 pe-16">
          <div>
            <SheetTitle className="text-lg font-semibold">Find a stock</SheetTitle>
            <SheetDescription className="text-muted-foreground text-sm">
              Search any listed stock to set a buy target on it.
            </SheetDescription>
          </div>
          <Input
            // Opening the keyboard by itself is what shifts the screen on phones.
            autoFocus={!isMobile}
            aria-label="Search stocks"
            placeholder="Ticker or company name"
            value={text}
            onChange={(e) => setText(e.target.value.toUpperCase())}
          />
        </div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {query.length < 2 && <li className="text-muted-foreground px-2 text-sm">Type at least two letters.</li>}
          {isError && <li className="text-destructive px-2 text-sm">Search failed. Check your connection and try again.</li>}
          {query.length >= 2 && !isError && !data && isFetching && (
            <li className="text-muted-foreground px-2 text-sm">Searching…</li>
          )}
          {data?.length === 0 && <li className="text-muted-foreground px-2 text-sm">No stocks match “{query}”.</li>}
          {data?.map((result) => (
            <li key={`${result.symbol}-${result.exchangeMic ?? result.exchange}`}>
              <button
                type="button"
                className="hover:bg-muted/50 focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-start outline-none focus-visible:ring-2"
                onClick={() =>
                  onPick(
                    {
                      symbol: result.symbol,
                      exchangeMic: result.exchangeMic,
                      name: result.longName || result.shortName || undefined,
                      currency: result.currency,
                    },
                    result,
                  )
                }
              >
                <TickerAvatar symbol={result.symbol} className="size-8 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{result.symbol}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {result.longName || result.shortName} · {result.exchangeName || result.exchange}
                  </span>
                </span>
                {result.isExisting ? (
                  <Badge variant="secondary">In Wealthfolio</Badge>
                ) : (
                  <Icons.Plus className="text-muted-foreground size-4 shrink-0" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
