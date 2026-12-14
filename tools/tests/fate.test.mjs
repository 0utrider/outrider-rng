import assert from "node:assert/strict";
import { test } from "node:test";
import { checkEnabled, degreeOf, rollDice } from "../../scripts/fate/nudge.js";
import { addToLog, cleanState, LOG_KEEP, REMIND_AFTER, shouldRemind } from "../../scripts/fate/state.js";
import { newKey, open, seal } from "../../scripts/fate/vault.js";

const types = cleanState({}).checkTypes;
const check = (dc, extra = {}) => ({ type: "attack-roll", dc, modifier: 0, ...extra });
const run = (n, request) => Array.from({ length: n }, () => rollDice({ faces: 20, count: 1, checkTypes: types, ...request }));
const blessed = { mode: "blessed", strength: 100 };
const cursed = { mode: "cursed", strength: 100 };

test("degree of success, with natural steps and adjustments", () => {
  assert.equal(degreeOf(10, 0, 10), 2);
  assert.equal(degreeOf(20, 0, 25), 2);
  assert.equal(degreeOf(1, 30, 10), 2);
  assert.equal(degreeOf(10, 0, 10, { success: 1 }), 3);
  assert.equal(degreeOf(9, 0, 10, { all: -1 }), 0);
  assert.equal(degreeOf(9, 0, 10, { failure: "success" }), 2);
  assert.equal(degreeOf(20, 10, 10, { all: 1 }), 3);
});

test("off, or zero strength, never changes a die", () => {
  for (const fate of [null, { mode: "off", strength: 100 }, { mode: "blessed", strength: 0 }])
    assert.ok(run(200, { fate, check: check(15) }).every((r) => r.nudge === null));
});

test("full strength always lands the wanted side, off natural 1 and 20 where it can", () => {
  for (const r of run(500, { fate: blessed, check: check(15) })) assert.ok(r.values[0] >= 15);
  for (const r of run(500, { fate: cursed, check: check(15) })) assert.ok(r.values[0] < 15);
  for (const r of run(500, { fate: blessed, check: check(15) }))
    if (r.nudge) assert.ok(r.values[0] <= 19);
  for (const r of run(200, { fate: blessed, check: check(21) })) assert.equal(r.values[0], 20);
});

test("fortune and misfortune: the kept die gives the wanted outcome", () => {
  for (const keep of ["kh", "kl"])
    for (const fate of [blessed, cursed])
      for (const r of run(500, { fate, count: 2, check: check(12, { keep }) })) {
        const kept = keep === "kh" ? Math.max(...r.values) : Math.min(...r.values);
        assert.equal(kept >= 12, fate.mode === "blessed");
      }
});

test("a check type that is off is left alone, and flat checks need another type", () => {
  const off = { ...types, attack: false };
  assert.ok(run(200, { fate: blessed, check: check(15), checkTypes: off }).every((r) => r.nudge === null));
  assert.equal(checkEnabled("flat-check", types), true);
  assert.equal(checkEnabled("flat-check", { flat: true }), false);
});

test("universal mode: band, applies to, and dice with no band", () => {
  const low = run(20000, { fate: blessed }).filter((r) => r.values[0] <= 5).length / 20000;
  assert.ok(low > 0.04 && low < 0.085, String(low));
  assert.ok(run(300, { fate: blessed, appliesTo: "non-d20" }).every((r) => r.nudge === null));
  assert.ok(Array.from({ length: 300 }, () => rollDice({ faces: 3, count: 1, fate: blessed })).every((r) => !r.nudge));
});

test("state is cleaned and the log is capped", () => {
  const s = cleanState({ active: 1, appliesTo: "x", players: { a: { mode: "blessed", strength: 143 }, b: {} } });
  assert.equal(s.active, false);
  assert.equal(s.appliesTo, "all");
  assert.deepEqual(s.players, { a: { mode: "blessed", strength: 100 }, b: { mode: "off", strength: 20 } });
  assert.equal(addToLog(Array(LOG_KEEP).fill(0), 1).length, LOG_KEEP);
});

test("vault opens with its own key only", async () => {
  const key = newKey();
  const blob = await seal({ a: 1 }, key);
  assert.deepEqual(await open(blob, key), { a: 1 });
  await assert.rejects(open(blob, newKey()));
  assert.notEqual((await seal({ a: 1 }, key)).data, blob.data);
});

test("the reminder needs nudges in force and a day away", () => {
  const now = 10 * REMIND_AFTER;
  const state = cleanState({ active: true, players: { a: { mode: "cursed", strength: 5 } } });
  assert.equal(shouldRemind(state, undefined, now), true);
  assert.equal(shouldRemind(state, now - REMIND_AFTER, now), true);
  assert.equal(shouldRemind(state, now - 1000, now), false);
  assert.equal(shouldRemind({ ...state, active: false }, undefined, now), false);
  assert.equal(shouldRemind(cleanState({ active: true, players: { a: { mode: "off" } } }), undefined, now), false);
});
