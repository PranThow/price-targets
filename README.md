# Sell Targets

A Wealthfolio addon for planning the prices you want to sell at.

- **One price**: one big box, sell everything at that price.
- **In steps**: sell 50% here, 25% there, plus a pull-out price for whatever is left.

New plans open in whichever mode you saved last. Holdings that reached a target move to the top.
Plans live in Wealthfolio's own database and sync to your paired devices with Wealthfolio Connect.
Uninstalling the addon deletes them; updating it does not.

## Install

Wealthfolio 3.14 or newer: Settings > Addons > + (install from file), pick `sell-targets-1.0.0.zip`.
On a phone, save the zip to Files first. Pin the addon to put it in the bottom bar.

## Limits

- Nothing alerts you while the addon is closed, and it never places orders.
- After a stock split, retype your prices.

## Build

    npm install
    npm run bundle
