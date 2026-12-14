/** Fate: what a die comes up as. Pure, no Foundry globals. */
import { u01 } from "../core/random.js";

const OUTCOMES = ["criticalFailure", "failure", "success", "criticalSuccess"];

/** Check roll types that carry their own switch. Flat checks follow while any of the others is on. */
export const CHECK_TYPES = {
  "attack-roll": "attack",
  "saving-throw": "save",
  "skill-check": "skill",
  "perception-check": "perception",
  "flat-check": "flat",
};
const PRIMARY = ["attack", "save", "skill", "perception"];

export function checkEnabled(type, checkTypes) {
  const key = CHECK_TYPES[type];
  if (!key || !checkTypes?.[key]) return false;
  return key !== "flat" || PRIMARY.some((k) => checkTypes[k]);
}

const face = (faces, rand) => Math.floor(rand() * faces) + 1;
const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const clamp = (n) => Math.min(3, Math.max(0, n));

/**
 * pf2e degree of success, 0 (critical failure) to 3 (critical success). `adjustments` is the merged
 * record of the roll's degree adjustments: {all | outcome name: amount}, an amount being a step
 * (-2 to 2) or an outcome name. "all" wins over a named outcome, as in the system.
 */
export function degreeOf(natural, modifier, dc, adjustments = {}) {
  const total = natural + modifier;
  let d = total >= dc + 10 ? 3 : total >= dc ? 2 : total > dc - 10 ? 1 : 0;
  if (natural === 20) d = clamp(d + 1);
  if (natural === 1) d = clamp(d - 1);
  for (const key of ["all", ...OUTCOMES]) {
    const amount = adjustments[key];
    if (!amount) continue;
    if (key !== "all" && OUTCOMES.indexOf(key) !== d) continue;
    if ((d === 3 && amount === 1) || (d === 0 && amount === -1)) continue;
    return typeof amount === "string" ? OUTCOMES.indexOf(amount) : clamp(d + amount);
  }
  return d;
}

const keptIndex = (values, keep) =>
  values.length < 2 || !keep
    ? 0
    : values.reduce((best, v, i) => ((keep === "kh" ? v > values[best] : v < values[best]) ? i : best), 0);

/**
 * A d20 check with a DC that would go the wrong way gets, at `strength` percent, naturals that give
 * the wanted outcome. Returns the new values, or null to keep the rolled ones.
 */
function nudgeCheck(values, { dc, modifier = 0, keep = null, adjustments }, fate, rand) {
  const wantGood = fate.mode === "blessed";
  const right = (n) => degreeOf(n, modifier, dc, adjustments) >= 2 === wantGood;
  const kept = keptIndex(values, keep);
  if (right(values[kept]) || rand() >= fate.strength / 100) return null;

  // With two dice the other one must stay on its side of the kept one.
  const other = values.length > 1 && keep ? values[1 - kept] : null;
  const fits = (n) => other === null || (keep === "kh" ? n >= other : n <= other);
  const from = (lo, hi, accept) => {
    const out = [];
    for (let n = lo; n <= hi; n++) if (right(n) && accept(n)) out.push(n);
    return out;
  };
  // Stay off natural 1 and 20 unless nothing else gives the outcome.
  const candidates = (accept) => {
    const middle = from(2, 19, accept);
    return middle.length ? middle : from(1, 20, accept);
  };

  const out = [...values];
  const one = candidates(fits);
  if (one.length) {
    out[kept] = pick(one, rand);
    return out;
  }
  const any = other === null ? [] : candidates(() => true);
  if (!any.length) return null;
  const a = pick(any, rand);
  const b = pick(any, rand);
  out[kept] = keep === "kh" ? Math.max(a, b) : Math.min(a, b);
  out[1 - kept] = keep === "kh" ? Math.min(a, b) : Math.max(a, b);
  return out;
}

/** Universal mode applies to these dice. */
const applies = (faces, appliesTo) =>
  appliesTo === "d20" ? faces === 20 : appliesTo === "non-d20" ? faces !== 20 : true;

/** A die in the low (blessed) or high (cursed) quarter is rolled once more at `strength` percent. */
function nudgeDie(value, faces, fate, rand) {
  const band = Math.floor(faces / 4);
  const inBand = fate.mode === "blessed" ? value <= band : value > faces - band;
  if (!band || !inBand || rand() >= fate.strength / 100) return null;
  return face(faces, rand);
}

export const isNudged = (fate) => !!fate && fate.mode !== "off" && fate.strength > 0;

/**
 * Rolls `count` dice of `faces` for one player.
 * Returns {values, nudge}: nudge is null, or {from, to} holding every value before and after.
 */
export function rollDice({ faces, count, check = null, fate = null, checkTypes, appliesTo = "all" }, rand = u01) {
  const rolled = Array.from({ length: count }, () => face(faces, rand));
  let values = rolled;
  if (isNudged(fate)) {
    if (check && faces === 20 && Number.isFinite(check.dc)) {
      if (checkEnabled(check.type, checkTypes)) values = nudgeCheck(rolled, check, fate, rand) ?? rolled;
    } else if (applies(faces, appliesTo)) {
      values = rolled.map((v) => nudgeDie(v, faces, fate, rand) ?? v);
    }
  }
  const changed = values.some((v, i) => v !== rolled[i]);
  return { values, nudge: changed ? { from: rolled, to: values } : null };
}
