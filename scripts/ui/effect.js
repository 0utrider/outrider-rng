/** What a strength setting does, for the Fate rows. Pure. */

/** Universal mode moves a d20's average by this much at strength 100 (see fate/nudge.js). */
const D20_SHIFT = 1.875;

export const d20Shift = (strength) => ((strength / 100) * D20_SHIFT).toFixed(1);

/**
 * "heavy", "extreme" or null. DC-aware flips that share of checks going the wrong way, so it shows
 * early; universal mode alone stays gentle and is only worth a word near the top.
 */
export function warningOf(strength, dcAware) {
  if (!dcAware) return strength >= 85 ? "heavy" : null;
  if (strength >= 85) return "extreme";
  return strength >= 60 ? "heavy" : null;
}
