/** Roll history in Foundry: what gets recorded, and what a window may show. */
import { DATA_ID } from "../constants.js";
import * as store from "../fate/store.js";
import { createStatsRecorder, FLAG } from "./recorder.js";
import { sessionFrom, statRows } from "./summary.js";

const get = (key) => game.settings.get(DATA_ID, key);
const set = (key, value) => game.settings.set(DATA_ID, key, value);
const hidden = () => get("historyHidden")?.[game.world.id] ?? {};
const setHidden = (value) => set("historyHidden", { ...get("historyHidden"), [game.world.id]: value });

/** Dicer counting rolls itself: its window is the one to open. Ours keeps recording, for Fate. */
export function dicerCounting() {
  return !!game.modules.get("dicer")?.active
    && game.settings.settings.has("dicer.rollStats")
    && game.settings.get("dicer", "rollStats") !== false;
}

const isEnabled = () => get("historyEnabled");

/**
 * Dicer's Roll stats window class, or null to open ours. Ours is for when Dicer is not counting,
 * and for a GM with Fate on, who needs to see what it changed.
 */
export async function dicerWindow() {
  if (!dicerCounting()) return null;
  if (game.user.isGM && get("historyEnabled") && (await store.load()).state?.active) return null;
  return game.settings.menus.get("dicer.rollStatsWindow")?.type ?? null;
}

export const canView = () => game.user.isGM || get("historyVisibility") === "all";

/** "off" | "hidden" | "ok" */
export function status() {
  if (!get("historyEnabled")) return "off";
  return canView() ? "ok" : "hidden";
}

/** Rows for "session", "month" or "all": a GM's cover everyone, a player's only their own. `blind` adds the rolls only this GM saw. */
export function rows(scope, { blind = false } = {}) {
  if (!canView()) return [];
  const now = Date.now();
  return statRows(game.user.isGM ? game.users : [game.user], scope, {
    now,
    from: sessionFrom(now, get("historySession")),
    flagScope: DATA_ID,
    hidden: blind && game.user.isGM ? hidden() : null,
  });
}

/** Fate's changes, for the GM who has asked to see them. */
export const nudges = () => (game.user.isGM && get("showNudges") ? store.nudges() : []);

const forget = (user) => user.update({ [`flags.${DATA_ID}.-=${FLAG}`]: null });

export const newSession = () => set("historySession", Date.now());

/** A player clears their own record, the GM anyone's. */
export async function clear(user) {
  if (!game.user.isGM && user.id !== game.user.id) return;
  await forget(user);
  if (!game.user.isGM) return;
  const all = { ...hidden() };
  delete all[user.id];
  await setHidden(all);
}

export async function clearAll() {
  if (!game.user.isGM) return;
  for (const user of game.users) await forget(user);
  await setHidden({});
  await store.clearNudges();
}

export function registerHistory() {
  const recorder = createStatsRecorder({
    flagScope: DATA_ID,
    isEnabled,
    getHidden: hidden,
    setHidden,
    currentUser: () => game.user,
    isActiveGM: () => !!game.users.activeGM?.isSelf,
  });
  Hooks.on("createChatMessage", (message) => recorder.onCreate(message));
}
