/** Fate settings as one record. Pure. */
import { isNudged } from "./nudge.js";

export const MODES = ["blessed", "off", "cursed"];
export const APPLIES_TO = ["all", "d20", "non-d20"];
/** Who sees the tag on a blessed or cursed user's rolls. */
export const TAG_VIEWERS = ["off", "gm", "all"];
export const TITLE_MAX = 24;
export const DEFAULT_STRENGTH = 20;
export const LOG_KEEP = 500;

export const defaultState = () => ({
  v: 1,
  active: false,
  checkTypes: { attack: true, save: true, skill: true, perception: true, flat: true },
  appliesTo: "all",
  notify: true,
  tags: "off",
  titles: { blessed: "", cursed: "" },
  players: {},
});

export const playerFate = (raw) => ({
  mode: MODES.includes(raw?.mode) ? raw.mode : "off",
  strength: Number.isFinite(raw?.strength)
    ? Math.min(100, Math.max(0, Math.round(raw.strength / 5) * 5))
    : DEFAULT_STRENGTH,
});

/**
 * A tag title as plain text on one line: no control, invisible or direction characters, no backslash,
 * angle bracket, double quote or backtick, and TITLE_MAX characters at most. Empty means the default.
 */
export const cleanTitle = (raw) =>
  [...(typeof raw === "string" ? raw : "")
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/[\p{C}\\<>"`]/gu, "")
    .replace(/ {2,}/g, " ")
    .trim()]
    .slice(0, TITLE_MAX)
    .join("")
    .trim();

/** A stored or edited record, checked field by field. */
export function cleanState(raw) {
  const out = defaultState();
  if (!raw || typeof raw !== "object") return out;
  out.active = raw.active === true;
  out.notify = raw.notify !== false;
  if (APPLIES_TO.includes(raw.appliesTo)) out.appliesTo = raw.appliesTo;
  if (TAG_VIEWERS.includes(raw.tags)) out.tags = raw.tags;
  for (const mode of Object.keys(out.titles)) out.titles[mode] = cleanTitle(raw.titles?.[mode]);
  for (const key of Object.keys(out.checkTypes))
    if (typeof raw.checkTypes?.[key] === "boolean") out.checkTypes[key] = raw.checkTypes[key];
  for (const [id, fate] of Object.entries(raw.players ?? {})) out.players[id] = playerFate(fate);
  return out;
}

export const addToLog = (log, entry) => [...(Array.isArray(log) ? log : []), entry].slice(-LOG_KEEP);

export const REMIND_AFTER = 24 * 60 * 60 * 1000;

/** Whether nudges are in force and the GM was last here (`lastSeen`, unset if never) over a day ago. */
export const shouldRemind = (state, lastSeen, now) =>
  state.active && Object.values(state.players).some(isNudged) && !(now - lastSeen < REMIND_AFTER);
