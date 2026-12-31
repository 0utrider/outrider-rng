/**
 * The Blessed and Cursed tags on roll messages. For GMs only, a tag comes from a list kept in the GM's
 * browser, so nothing about it is sent to anyone. For everyone, the active GM writes the tag on the
 * message: which one it is and its title, never the strength.
 */
import { DATA_ID, I18N } from "../constants.js";
import { isNudged } from "../fate/nudge.js";
import { cleanTitle } from "../fate/state.js";
import * as store from "../fate/store.js";

const FLAG = "tag";
const CLASS = "om-rng-tags";
const MODES = ["blessed", "cursed"];

/** The tag's element. The title only ever becomes text, never HTML. */
export function tagElement({ mode, title, gmOnly = false, strength = null }) {
  const row = document.createElement("div");
  row.className = CLASS;
  const tag = document.createElement("span");
  tag.className = `om-rng-fate is-${mode}${gmOnly ? " is-gm" : ""}`;
  tag.textContent = cleanTitle(title) || game.i18n.localize(`${I18N}.Tag.${mode}`);
  if (Number.isFinite(strength)) tag.dataset.tooltip = game.i18n.format(`${I18N}.Tag.Strength`, { strength });
  row.append(tag);
  return row;
}

/** What to show on a message for this user, or null. */
function tagOf(message, state) {
  if (!message.isContentVisible) return null;
  const [, mode, strength] = (game.user.isGM && store.tagFor(message.id)) || [];
  const shared = message.flags?.[DATA_ID]?.[FLAG];
  if (MODES.includes(shared?.mode)) return { mode: shared.mode, title: shared.title, strength };
  if (!MODES.includes(mode) || !state || state.tags === "off") return null;
  return { mode, title: state.titles[mode], strength, gmOnly: true };
}

function draw(message, html, state) {
  html.querySelector(`.${CLASS}`)?.remove();
  const tag = tagOf(message, state);
  if (!tag) return;
  const content = html.querySelector(".message-content");
  if (content) content.before(tagElement(tag));
  else html.append(tagElement(tag));
}

/** Every place a message is on screen: the log, a pop-out, a notification. */
const shown = (id = null) => document.querySelectorAll(id ? `.chat-message[data-message-id="${id}"]` : ".chat-message[data-message-id]");

function redraw(id) {
  for (const html of shown(id)) {
    const message = game.messages.get(html.dataset.messageId);
    if (message) draw(message, html, store.peek());
  }
}

async function onCreate(message) {
  if (!game.user.isGM || !store.isSetUp() || !message.isRoll || !message.rolls.some((r) => r.dice.length)) return;
  const { state } = await store.load();
  if (!state?.active || state.tags === "off") return;
  const fate = state.players[message.author?.id];
  if (!isNudged(fate)) return;
  await store.logTag(message.id, fate.mode, fate.strength);
  if (state.tags !== "all") return redraw(message.id);
  if (game.users.activeGM?.isSelf) await message.setFlag(DATA_ID, FLAG, { mode: fate.mode, title: state.titles[fate.mode] });
}

export function registerTags() {
  Hooks.on("renderChatMessageHTML", (message, html) => draw(message, html, store.peek()));
  Hooks.on("createChatMessage", (message) =>
    onCreate(message).catch((err) => console.warn(`${DATA_ID} | Could not tag a roll`, err)),
  );
  // Another choice or title, here or by another GM: the GM's own tags follow.
  for (const name of ["createSetting", "updateSetting"]) {
    Hooks.on(name, async (setting) => {
      if (setting.key !== `${DATA_ID}.vault` || !game.user.isGM) return;
      await store.load();
      redraw();
    });
  }
  // The log can be drawn before the record is opened.
  Hooks.once("ready", async () => {
    if (!game.user.isGM || !store.isSetUp()) return;
    await store.load();
    redraw();
  });
}
