import assert from "node:assert/strict";
import { parseWatchList, pendingId, sameWatch, watchKey } from "./watch.ts";

const shop = { symbol: "SHOP", exchangeMic: "XTSE", name: "Shopify", currency: "CAD" };
assert.equal(watchKey(shop), "SHOP@XTSE");
assert.equal(watchKey({ symbol: "AAPL" }), "AAPL@");
assert.equal(pendingId(shop), "new:SHOP@XTSE");
assert.ok(sameWatch(shop, { symbol: "SHOP", exchangeMic: "XTSE" }));
assert.ok(!sameWatch(shop, { symbol: "SHOP", exchangeMic: "XNAS" }));
assert.deepEqual(parseWatchList(null), []);
assert.deepEqual(parseWatchList(JSON.stringify([shop])), [shop]);
assert.throws(() => parseWatchList("{}"));
console.log("watch: ok");
