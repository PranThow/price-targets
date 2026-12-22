import assert from "node:assert/strict";
import { finalize, levels, parsePlan, planShares, problem, status, type Plan } from "./plan.ts";

const steps: Plan = {
  mode: "steps",
  steps: [
    { id: "b", pct: 25, price: 300 },
    { id: "a", pct: 50, price: 250 },
  ],
  exit: 180,
  baseQty: 20,
};
const single: Plan = { mode: "single", price: 250, steps: [], baseQty: 20 };

// Status: next step, one and several reached, pull-out, boundaries.
assert.deepEqual(status(steps, 200), { kind: "waiting", pct: 50, price: 250, gap: 0.25 });
assert.deepEqual(status(steps, 250), { kind: "reached", pct: 50, price: 250 });
assert.deepEqual(status(steps, 310), { kind: "reached", pct: 75, price: 300 });
assert.equal(status(steps, 180).kind, "exit");
assert.equal(status(steps, undefined).kind, "unpriced");
assert.deepEqual(status(single, 260), { kind: "reached", pct: 100, price: 250 });
// "One price" ignores steps and pull-out left over from the other mode.
assert.equal(status({ ...steps, mode: "single", price: 250 }, 100).kind, "waiting");

// Sold steps are skipped; the pull-out keeps guarding what is left.
const sold = (ids: string[], p = steps): Plan => ({
  ...p,
  steps: p.steps.map((s) => ({ ...s, sold: ids.includes(s.id) })),
});
assert.equal(status(sold(["a"]), 260).kind, "waiting");
assert.equal(status(sold(["a", "b"]), 260).kind, "guard");
assert.equal(status({ ...sold(["a", "b"]), exit: undefined }, 260).kind, "done");

// Sizes: percentages stay on the original position once selling starts.
assert.equal(planShares(steps, 30), 30);
assert.equal(planShares(steps, 10), 20);
assert.equal(planShares(sold(["a"]), 10), 20);
assert.equal(finalize(sold(["a"]), 10).baseQty, 20);
assert.equal(finalize(steps, 30).baseQty, 30);

// Validation.
assert.equal(problem(steps), undefined);
assert.match(problem({ ...steps, steps: [{ id: "a", pct: 110, price: 250 }] })!, /110%/);
assert.match(problem({ ...steps, exit: 250 })!, /below/);
assert.match(problem({ ...steps, steps: [{ id: "a", pct: 50 }] })!, /both/);
assert.ok(problem({ ...single, price: undefined }));
assert.ok(problem({ mode: "steps", steps: [{ id: "a" }], baseQty: 1 }));
assert.equal(problem({ mode: "steps", steps: [{ id: "a" }], exit: 5, baseQty: 1 }), undefined);

assert.deepEqual(levels(steps).map((l) => l.price), [250, 300]);
assert.deepEqual(parsePlan(JSON.stringify(steps)), steps);
assert.equal(parsePlan(null), null);
assert.throws(() => parsePlan("{}"));
console.log("plan: ok");
