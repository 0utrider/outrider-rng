import assert from "node:assert/strict";
import { test } from "node:test";
import { createStatsRecorder } from "../../scripts/history/recorder.js";
import { d20sOf } from "../../scripts/history/stats.js";
import { statRows, summarize } from "../../scripts/history/summary.js";

const NOW = new Date(2026, 10, 17, 21, 0).getTime();
const message = (values, extra = {}) => ({
  isRoll: true,
  author: { id: "u1" },
  rolls: [{ dice: [{ faces: 20, results: values.map((result) => ({ result, active: true })) }] }],
  ...extra,
});

function setup({ enabled = true, gm = false } = {}) {
  const flags = {};
  let hidden = {};
  const user = {
    id: "u1",
    flags,
    update: async (changes) => {
      for (const [path, value] of Object.entries(changes)) {
        const [, scope, key] = path.split(".");
        (flags[scope] ??= {})[key] = value;
      }
    },
  };
  const recorder = createStatsRecorder({
    flagScope: "m",
    isEnabled: () => enabled,
    getHidden: () => hidden,
    setHidden: async (value) => void (hidden = value),
    currentUser: () => user,
    isActiveGM: () => gm,
    schedule: () => 1,
    cancel: () => {},
  });
  return { recorder, user, hidden: () => hidden };
}

test("dropped dice are not counted", () => {
  const rolls = [{ dice: [{ faces: 20, results: [{ result: 17 }, { result: 4, active: false }] }] }];
  assert.deepEqual(d20sOf(rolls), [17]);
});

test("a public roll goes to the author's flag, a hidden one to the GM's record", async () => {
  const own = setup();
  own.recorder.onCreate(message([20, 3]), NOW);
  await own.recorder.flush();
  const [row] = statRows([own.user], "all", { now: NOW, flagScope: "m" });
  assert.equal(row.sum.n, 2);
  assert.equal(row.sum.twenties, 1);

  const gm = setup({ gm: true });
  gm.recorder.onCreate(message([9], { blind: true, isContentVisible: true }), NOW);
  await gm.recorder.flush();
  assert.equal(summarize(gm.hidden().u1, "all", { now: NOW }).n, 1);
  assert.equal(statRows([gm.user], "all", { now: NOW, flagScope: "m" }).length, 0);
});

test("another player's self roll is kept, and a GM's flagged test roll is not", async () => {
  const gm = setup({ gm: true });
  gm.recorder.onCreate(message([7], { whisper: ["u1"], isContentVisible: false }), NOW);
  for (const scope of ["m", "dicer"])
    gm.recorder.onCreate(message([20], { author: { id: "u1", isGM: true }, flags: { [scope]: { noStats: true } } }), NOW);
  await gm.recorder.flush();
  assert.equal(summarize(gm.hidden().u1, "all", { now: NOW }).n, 1);
  assert.equal(statRows([gm.user], "all", { now: NOW, flagScope: "m" }).length, 0);
});

test("nothing is recorded while history is off", async () => {
  const off = setup({ enabled: false });
  off.recorder.onCreate(message([12]), NOW);
  await off.recorder.flush();
  assert.equal(statRows([off.user], "all", { now: NOW, flagScope: "m" }).length, 0);
});
