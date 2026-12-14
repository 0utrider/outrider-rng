/** Fate settings as one record. Pure. */
export const MODES = ["blessed", "off", "cursed"];
export const APPLIES_TO = ["all", "d20", "non-d20"];
export const DEFAULT_STRENGTH = 20;
export const LOG_KEEP = 500;

export const defaultState = () => ({
  v: 1,
  active: false,
  checkTypes: { attack: true, save: true, skill: true, perception: true, flat: true },
  appliesTo: "all",
  notify: true,
  players: {},
});

export const playerFate = (raw) => ({
  mode: MODES.includes(raw?.mode) ? raw.mode : "off",
  strength: Number.isFinite(raw?.strength)
    ? Math.min(100, Math.max(0, Math.round(raw.strength / 5) * 5))
    : DEFAULT_STRENGTH,
});

/** A stored or edited record, checked field by field. */
export function cleanState(raw) {
  const out = defaultState();
  if (!raw || typeof raw !== "object") return out;
  out.active = raw.active === true;
  out.notify = raw.notify !== false;
  if (APPLIES_TO.includes(raw.appliesTo)) out.appliesTo = raw.appliesTo;
  for (const key of Object.keys(out.checkTypes))
    if (typeof raw.checkTypes?.[key] === "boolean") out.checkTypes[key] = raw.checkTypes[key];
  for (const [id, fate] of Object.entries(raw.players ?? {})) out.players[id] = playerFate(fate);
  return out;
}

export const addToLog = (log, entry) => [...(Array.isArray(log) ? log : []), entry].slice(-LOG_KEEP);
