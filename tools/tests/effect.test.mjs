import assert from "node:assert/strict";
import test from "node:test";
import { d20Shift, warningOf } from "../../scripts/ui/effect.js";

test("the d20 average moves with strength", () => {
  assert.equal(d20Shift(0), "0.0");
  assert.equal(d20Shift(60), "1.1");
  assert.equal(d20Shift(100), "1.9");
});

test("DC-aware warns from 60, universal alone only near the top", () => {
  assert.equal(warningOf(55, true), null);
  assert.equal(warningOf(60, true), "heavy");
  assert.equal(warningOf(85, true), "extreme");
  assert.equal(warningOf(80, false), null);
  assert.equal(warningOf(85, false), "heavy");
});
