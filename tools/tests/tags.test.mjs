import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanState, cleanTitle, TITLE_MAX } from "../../scripts/fate/state.js";

test("a title keeps ordinary text, accents, apostrophes and emoji", () => {
  for (const title of ["Pharasma's Favor", "Élan & Glück", "Lucky 🍀", "幸運"]) assert.equal(cleanTitle(title), title);
});

test("a title loses markup, escapes, control and invisible characters", () => {
  assert.equal(cleanTitle('<b>"Hi"</b>`'), "bHi/b");
  assert.equal(cleanTitle("a\\b\u0000\u001b[31m"), "ab[31m");
  assert.equal(cleanTitle("\u202Eevil\u200B\uFEFF"), "evil");
  assert.equal(cleanTitle("  two\n\t lines "), "two lines");
  assert.equal(cleanTitle("\uD800"), "");
});

test("a title is cut to length without splitting a character", () => {
  assert.equal([...cleanTitle("🍀".repeat(99))].length, TITLE_MAX);
  assert.equal(cleanTitle(`${"a".repeat(TITLE_MAX - 1)} b`), "a".repeat(TITLE_MAX - 1));
});

test("anything but text is no title", () => {
  for (const raw of [null, undefined, 7, {}, ["x"]]) assert.equal(cleanTitle(raw), "");
});

test("tags are off unless a stored record says otherwise", () => {
  assert.equal(cleanState({}).tags, "off");
  assert.equal(cleanState({ tags: "players" }).tags, "off");
  assert.equal(cleanState({ tags: "gm" }).tags, "gm");
  assert.deepEqual(cleanState({ titles: { blessed: "<i>", other: "x" } }).titles, { blessed: "i", cursed: "" });
});
