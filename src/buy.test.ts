import assert from "node:assert/strict";
import { buyFinalize, buyProblem, buyStatus, parseBuyPlan, type BuyPlan } from "./buy.ts";

const plan: BuyPlan = {
  steps: [
    { id: "a", shares: 10, price: 90 },
    { id: "b", shares: 5, price: 80 },
  ],
  giveUp: 120,
};

// Buys trigger when the price falls to a level; the highest level fills first.
assert.deepEqual(buyStatus(plan, 100), { kind: "waiting", shares: 10, price: 90, gap: 100 / 90 - 1 });
assert.deepEqual(buyStatus(plan, 90), { kind: "reached", shares: 10, price: 90 });
assert.deepEqual(buyStatus(plan, 85), { kind: "reached", shares: 10, price: 90 });
assert.deepEqual(buyStatus(plan, 79), { kind: "reached", shares: 15, price: 90 });
assert.deepEqual(buyStatus(plan, 120), { kind: "give-up", price: 120 });
assert.equal(buyStatus(plan, undefined).kind, "unpriced");

// Bought steps are skipped; with all bought there is nothing left to watch.
const bought = { ...plan, steps: plan.steps.map((s) => ({ ...s, bought: true })) };
assert.equal(buyStatus(bought, 50).kind, "done");
assert.deepEqual(buyStatus({ ...plan, steps: [{ ...plan.steps[0], bought: true }, plan.steps[1]] }, 85).kind, "waiting");

// Validation and storage.
assert.equal(buyProblem(plan), undefined);
assert.match(buyProblem({ steps: [{ id: "a", shares: 5 }] })!, /both/);
assert.match(buyProblem({ steps: [] })!, /Add a buy/);
assert.match(buyProblem({ ...plan, giveUp: 90 })!, /above/);
assert.deepEqual(buyFinalize({ steps: [...plan.steps].reverse(), note: "  " }).steps.map((s) => s.price), [90, 80]);
assert.deepEqual(parseBuyPlan(JSON.stringify(plan)), plan);
assert.equal(parseBuyPlan(null), null);
assert.throws(() => parseBuyPlan("{}"));
console.log("buy: ok");
