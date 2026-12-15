import assert from "node:assert/strict";
import test from "node:test";
import { defaultState } from "../../scripts/fate/state.js";
import { save } from "../../scripts/fate/store.js";
import { dicerWindow } from "../../scripts/history/index.js";

class Dicer {}

function world({ dicer = true, isGM = false, fate = false, enabled = true } = {}) {
  const settings = { historyEnabled: enabled, vault: {}, keys: {} };
  globalThis.game = {
    user: { isGM },
    world: { id: "w" },
    modules: new Map(dicer ? [["dicer", { active: true }]] : []),
    settings: {
      settings: new Map([["dicer.rollStats", {}]]),
      menus: new Map([["dicer.rollStatsWindow", { type: Dicer }]]),
      get: (scope, key) => (scope === "dicer" ? true : settings[key]),
      set: async (_scope, key, value) => (settings[key] = value),
    },
  };
  return fate ? save({ ...defaultState(), active: true }) : null;
}

test("without Dicer, our window", async () => {
  await world({ dicer: false });
  assert.equal(await dicerWindow(), null);
});

test("a player gets Dicer's window", async () => {
  await world();
  assert.equal(await dicerWindow(), Dicer);
});

test("a GM without Fate gets Dicer's window", async () => {
  await world({ isGM: true });
  assert.equal(await dicerWindow(), Dicer);
});

test("a GM with Fate on gets ours", async () => {
  await world({ isGM: true, fate: true });
  assert.equal(await dicerWindow(), null);
});

test("a GM with Fate on but our history off gets Dicer's", async () => {
  await world({ isGM: true, fate: true, enabled: false });
  assert.equal(await dicerWindow(), Dicer);
});
