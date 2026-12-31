/**
 * Where Fate lives, on a GM client: the record encrypted in a world setting, the key and the nudge log
 * in this browser only. Client settings are shared by every world on a host, so both are per world.
 */
import { DATA_ID } from "../constants.js";
import { addToLog, cleanState, defaultState } from "./state.js";
import { available, newKey, open, seal } from "./vault.js";

const get = (key) => game.settings.get(DATA_ID, key);
const set = (key, value) => game.settings.set(DATA_ID, key, value);
const mine = (key) => get(key)?.[game.world.id];
const setMine = (key, value) => set(key, { ...get(key), [game.world.id]: value });

export const isSetUp = () => !!get("vault")?.data;

let cache = null; // {data, state}

/** {status: "new" | "ok" | "locked" | "unavailable", state} */
export async function load() {
  if (!available()) return { status: "unavailable", state: null };
  const blob = get("vault");
  if (!blob?.data) return { status: "new", state: defaultState() };
  const key = mine("keys");
  if (!key) return { status: "locked", state: null };
  if (cache?.data !== blob.data) {
    try {
      cache = { data: blob.data, state: cleanState(await open(blob, key)) };
    } catch {
      return { status: "locked", state: null };
    }
  }
  return { status: "ok", state: structuredClone(cache.state) };
}

/** The record as last opened in this browser, or null. For callers that cannot wait. */
export const peek = () => (cache ? structuredClone(cache.state) : null);

export async function save(state) {
  const { status } = await load();
  if (status !== "new" && status !== "ok") throw new Error(`${DATA_ID} | Fate is ${status}`);
  let key = mine("keys");
  if (!key) await setMine("keys", (key = newKey()));
  await set("vault", await seal(cleanState(state), key));
  await load();
}

export const exportKey = () => mine("keys") ?? null;

/** Stores the key only if it opens this world's record. */
export async function importKey(text) {
  const key = String(text ?? "").trim();
  try {
    await open(get("vault"), key);
  } catch {
    return false;
  }
  await setMine("keys", key);
  return true;
}

/** New key, everyone off. */
export async function reset() {
  const key = newKey();
  await setMine("keys", key);
  await set("vault", await seal(defaultState(), key));
  await load();
}

export const nudges = () => mine("nudges") ?? [];
export const clearNudges = () => setMine("nudges", []);

let writing = Promise.resolve();
function append(key, entry) {
  writing = writing
    .then(() => setMine(key, addToLog(mine(key), entry)))
    .catch((err) => console.warn(`${DATA_ID} | Could not log a roll`, err));
  return writing;
}
export const logNudge = (entry) => append("nudges", entry);

/** Roll messages by a blessed or cursed user, as [message id, mode, strength]. */
export const logTag = (id, mode, strength) => append("tagged", [id, mode, strength]);
export const tagFor = (id) => (mine("tagged") ?? []).find((entry) => entry[0] === id) ?? null;
