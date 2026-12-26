import { test } from "node:test";
import assert from "node:assert/strict";
import { trace, matches, intervals } from "../web/model.mjs";
test("steady light has no edges", () =>
  assert.equal(trace([[121], [126], [122]], 0).flat, true));
test("a partial first cycle does not count", () => {
  const signal = trace(
    Array.from({ length: 190 }, (_, i) => [i % 50 < 15 ? 241 : 4]),
    0,
  );
  assert.deepEqual(signal.up, [5, 10, 15]);
  assert.equal(signal.median, 5);
  assert(matches(intervals(signal), [1.5, 3.5]));
  assert(!matches(intervals(signal), [1, 2]));
});
test("a new two-flash group may start on either bright interval", () => {
  const given = [
    [1, 5],
    [2, 3],
    [1, 5],
    [2, 3],
  ];
  assert(matches(given, [2, 3, 1, 5]));
  assert(!matches(given.slice(1), [2, 3, 1, 5]));
  assert(!matches(given, undefined));
  assert(!matches(given, [1, 2, 3]));
});
