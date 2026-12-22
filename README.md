<div align="center">

<img src="assets/icon.svg" alt="Price Targets icon" width="112">

# Price Targets

**Decide your prices before the market decides for you.**

Plan the price you want to **sell** at and the price you want to **buy** at, for every holding in [Wealthfolio](https://wealthfolio.app).

[![Version](https://img.shields.io/badge/version-1.1.0-2f855a)](manifest.json)
[![Wealthfolio](https://img.shields.io/badge/Wealthfolio-3.14%2B-1f6feb)](https://wealthfolio.app)
![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)

</div>

## Why

You already know what you'd sell at, and what you'd buy at, when you're calm.
Price Targets writes those numbers down next to the holding, then tells you
when the price gets there, so you act on the plan instead of the mood of the day.

## Features

|   | Sell targets | Buy targets |
| - | ------------ | ----------- |
| **One price** | Sell everything at one price | Buy a fixed number of shares at one price |
| **In steps** | Sell 50% here, 25% there | Buy in tranches as the price falls |
| **Safety net** | Pull-out price: sell what's left if it falls this far | Give-up price: stop buying if it climbs this far |
| **Tracking** | Price bar shows where you are between every mark | Same bar, with bought steps greyed out |
| **Notes** | Paste the research behind each plan | Same |

- **Closest first.** Holdings sort by how near their next target is, and anything that reached a target jumps to **Time to act**.
- **Quick prices.** Set a sell price from +10%, +25%, +50% or +100% of today's price.
- **Cost in view.** See what a buy costs and what a sell returns, against your average cost.
- **One screen, two sides.** Flip **Sell / Buy** at the top, like the Dashboard toggle.
- **Find any stock.** Search listed stocks on the Buy side and set a target before you own them.
- **Synced.** Plans live in Wealthfolio's own database and sync to your paired devices with Wealthfolio Connect.

## Install

Requires **Wealthfolio 3.14** or newer.

1. Download `sell-targets-1.1.0-int6.zip` from the [latest release](../../releases/latest), or build it with the steps below.
2. In Wealthfolio, open **Settings > Addons > +** and pick the zip.
3. Pin the addon to put it in the bottom bar. On a phone, save the zip to Files first.

Upgrading from **Sell Targets 1.0**? Install the new zip over it. Your sell plans
stay where they are.

## How it works

- **Sell plans** and **buy plans** are separate per holding. Turning a sell plan
  off never touches its buy plan, and the other way round.
- Each plan is compared with the price Wealthfolio last recorded. Nothing is
  sent anywhere; the addon only reads your holdings and their prices.
- Steps fill in price order: the highest buy or the lowest sell goes first.

## Limits

- **Stocks you don't hold** get buy targets from search, but Wealthfolio can
  only price stocks it already tracks. Until a new stock is added to Wealthfolio,
  its target is saved and shown as "no price yet". Once it's there, the target
  starts working on its own.
- Nothing alerts you while Wealthfolio is closed, and the addon never places orders.
- After a stock split, retype your prices.
- Uninstalling the addon deletes its plans. Updating it does not.

## Build

```sh
npm install
npm run bundle      # type-check, test, build, and pack the zip
```

`npm test` runs the plan and buy-target logic checks. The zip lands next to
`manifest.json`.

## Contributing

Issues and pull requests are welcome. Keep the logic in `src/plan.ts` and
`src/buy.ts` pure so it stays covered by the plain Node checks in `src/*.test.ts`.

## License

MIT
