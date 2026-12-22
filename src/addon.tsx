import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AddonContext, AddonEnableFunction } from "@wealthfolio/addon-sdk";
import "./addon.css";
import { SellTargetsPage } from "./page";

let ctx: AddonContext | undefined;

const Route = () => (
  <QueryClientProvider client={ctx!.api.query.getClient() as QueryClient}>
    <SellTargetsPage ctx={ctx!} />
  </QueryClientProvider>
);

const enable: AddonEnableFunction = (context) => {
  ctx = context;
  context.router.add({ id: "sell-targets", path: "/addons/sell-targets", component: Route });
  context.onDisable(() => {
    ctx = undefined;
  });
};

export default enable;
