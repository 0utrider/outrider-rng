/**
 * The module's settings pages, as data for the Outpost Panel, which draws them (scripts/lib/outpost-bridge.js).
 * Texts are OMRNG.Window.<key>.{Name,Hint}.
 *
 * The panel's search covers every module and matches from the first letter, so the Fate page is not
 * registered until the GM opens it from the General page, and it is taken away when the panel closes.
 * Fate's values are read from and written to the encrypted record, never a plain setting.
 */
import { DATA_ID, I18N, PACKAGE_ID } from "./constants.js";
import { recoverKey } from "./fate/handover.js";
import { APPLIES_TO, cleanTitle, defaultState, MODES, playerFate, TAG_VIEWERS, TITLE_MAX } from "./fate/state.js";
import * as fate from "./fate/store.js";
import { dicerCounting } from "./history/index.js";
import { FOLDER_ID } from "./macros.js";
import { d20Shift, warningOf } from "./ui/effect.js";
import { openHistory } from "./ui/history-window.js";
import { tagElement } from "./ui/tags.js";

const W = `${I18N}.Window`;
const T = (key, data) => (data ? game.i18n.format(`${W}.${key}`, data) : game.i18n.localize(`${W}.${key}`));
const esc = (s) => foundry.utils.escapeHTML(String(s));

const PRIMARY = ["attack", "save", "skill", "perception"];
const dcSystem = () => ["pf2e", "sf2e"].includes(game.system.id);

const field = (key, type, extra) => ({ key, type, label: `${W}.${key}.Name`, hint: `${W}.${key}.Hint`, ...extra });
const choices = (key, values) => values.map((v) => [v, `${W}.${key}.${v}`]);

// --- values in the Fate record ----------------------------------------------------------------------------

/** Where a sealed field's value sits in the record: [get, set], or null for a plain setting. */
function slot(key) {
  const [kind, name] = [key.slice(0, key.indexOf("-")), key.slice(key.indexOf("-") + 1)];
  if (["active", "notify", "appliesTo", "tags"].includes(key)) return [(s) => s[key], (s, v) => (s[key] = v)];
  if (kind === "check") return [(s) => s.checkTypes[name], (s, v) => (s.checkTypes[name] = v)];
  if (kind === "title") return [(s) => s.titles[name], (s, v) => (s.titles[name] = cleanTitle(v))];
  if (kind === "player") return [(s) => playerFate(s.players[name]), (s, v) => (s.players[name] = v)];
  return null;
}

const io = {
  read: (key) => {
    const at = slot(key);
    return at ? at[0](fate.peek() ?? defaultState()) : game.settings.get(DATA_ID, key);
  },
  defaultOf: (key) => {
    const at = slot(key);
    return at ? at[0](defaultState()) : game.settings.settings.get(`${DATA_ID}.${key}`).default;
  },
  /** The record is opened again for each field, so another GM's change to a different one is kept. */
  async write(key, value) {
    const at = slot(key);
    if (!at) return game.settings.set(DATA_ID, key, value);
    const { status: now, state } = await fate.load();
    if (now !== "ok" && now !== "new") throw new Error(T(`Banner.${now}`));
    at[1](state, value);
    await fate.save(state);
  },
  clear: (key) => io.write(key, io.defaultOf(key)),
};

// --- controls ---------------------------------------------------------------------------------------------

const dcAware = (form) => dcSystem() && PRIMARY.some((type) => form.value(`check-${type}`));

/** Blessed, Off or Cursed, how strong, and what that does. */
const playerField = (user) => {
  let describe = null; // of the row on screen
  const key = `player-${user.id}`;
  return {
    key,
    type: "custom",
    label: user.isGM ? `${user.name} (${T("GM")})` : user.name,
    defaultText: `${W}.Mode.off`,
    // Asked again after every edit, which is when the check switches may have changed the text.
    needs: (form) => {
      describe?.(form);
      return form.value("active");
    },
    render(element, { value, set, disabled, form }) {
      const off = disabled ? "disabled" : "";
      element.innerHTML = `<div class="om-rng-player">
        <div class="om-rng-segment" role="radiogroup" aria-label="${esc(user.name)}">${MODES.map((m) => `<label><input type="radio" name="${PACKAGE_ID}-${key}" value="${m}" ${m === value.mode ? "checked" : ""} ${off}><span>${esc(T(`Mode.${m}`))}</span></label>`).join("")}</div>
        <input type="range" min="0" max="100" step="5" value="${value.strength}" aria-label="${esc(`${user.name}: ${T("Strength")}`)}" ${off}>
        <output></output>
        <p class="om-rng-effect"></p><p class="om-rng-warning" hidden></p></div>`;
      const range = element.querySelector("input[type=range]");
      const read = () => ({ mode: element.querySelector("input[type=radio]:checked")?.value ?? "off", strength: Number(range.value) });
      describe = (now) => {
        const { mode, strength } = read();
        const checks = dcAware(now);
        range.disabled = disabled || mode === "off";
        element.querySelector("output").textContent = `${strength}%`;
        const shift = `${mode === "cursed" ? "-" : "+"}${d20Shift(strength)}`;
        element.querySelector(".om-rng-effect").textContent =
          mode === "off"
            ? T("Effect.off")
            : [checks && T(`Effect.dc.${mode}`, { strength }), T(checks ? "Effect.rest" : "Effect.universal", { shift })].filter(Boolean).join(" ");
        const level = mode === "off" ? null : warningOf(strength, checks);
        const warning = element.querySelector(".om-rng-warning");
        warning.hidden = !level;
        warning.textContent = level ? T(`Warning.${level}.${user.isGM ? "gm" : "player"}`) : "";
      };
      element.firstElementChild.addEventListener("input", () => {
        set(read());
        describe(form);
      });
      describe(form);
    },
  };
};

/** A title, with the tag as it will look beside it. */
const titleField = (mode) => ({
  ...field(`title-${mode}`, "custom"),
  hint: T(`title-${mode}.Hint`, { max: TITLE_MAX }),
  defaultText: `${I18N}.Tag.${mode}`,
  needs: (form) => form.value("tags") !== "off",
  render(element, { value, set, disabled, form }) {
    const root = document.createElement("div");
    root.className = "om-rng-title";
    const input = Object.assign(document.createElement("input"), {
      type: "text",
      value,
      maxLength: TITLE_MAX,
      placeholder: game.i18n.localize(`${I18N}.Tag.${mode}`),
      disabled,
      spellcheck: false,
    });
    input.setAttribute("aria-label", T(`title-${mode}.Name`));
    const preview = document.createElement("div");
    const show = () => preview.replaceChildren(tagElement({ mode, title: input.value, gmOnly: form.value("tags") !== "all" }));
    input.addEventListener("input", () => {
      set(cleanTitle(input.value));
      show();
    });
    input.addEventListener("change", () => (input.value = cleanTitle(input.value)));
    root.append(input, preview);
    element.append(root);
    show();
  },
});

// --- pages ------------------------------------------------------------------------------------------------

let outpost = null;
let openSettings = null;
let status = null; // of the Fate record while its page is there, else null
let panelForm = null;

/** Adds the Fate page, or draws it anew, and goes to it. */
async function showFate(form) {
  await recoverKey({ now: true });
  ({ status } = await fate.load());
  panelForm = form;
  outpost?.register(declaration());
  openSettings("fate");
}

function hideFate() {
  if (!status) return;
  status = null;
  panelForm = null;
  outpost?.register(declaration());
}

async function resetFate(form) {
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: T(status === "locked" ? "Key.StartOver" : "Key.Reset") },
    content: `<p>${esc(T("Key.ResetConfirm"))}</p>`,
    rejectClose: false,
  });
  if (!ok) return;
  await fate.reset();
  await showFate(form);
}

const general = () => ({
  id: "general",
  icon: "fa-solid fa-sliders",
  fields: [
    field("historyEnabled", "switch", {
      hint: [`${W}.historyEnabled.Hint`, ...(dicerCounting() ? [`${W}.historyEnabled.Dicer`] : [])],
    }),
    field("historyVisibility", "select", { options: choices("historyVisibility", ["all", "gm"]), needs: ["historyEnabled", true] }),
    field("remind", "switch"),
    field("open", "button", { buttonLabel: `${W}.open.Button`, icon: "fa-solid fa-hand-sparkles", onClick: showFate }),
  ],
});

const resetButton = (key, label) =>
  field(key, "button", { hint: `${W}.Key.ResetConfirm`, buttonLabel: `${W}.Key.${label}`, icon: "fa-solid fa-trash", onClick: resetFate, disabled: () => !fate.isSetUp() });

function fatePage() {
  const page = { id: "fate", icon: "fa-solid fa-hand-sparkles" };
  if (status !== "ok" && status !== "new") {
    // Starting over wipes the record, so only a full GM is offered it.
    const canReset = status === "locked" && game.user.role === CONST.USER_ROLES.GAMEMASTER;
    return {
      ...page,
      fields: [{ key: "fateClosed", type: "note", label: `${W}.Banner.Title`, hint: `${W}.Banner.${status}` }, ...(canReset ? [resetButton("startOver", "StartOver")] : [])],
    };
  }
  const users = [...game.users].sort((a, b) => b.isGM - a.isGM || a.name.localeCompare(b.name));
  return {
    ...page,
    groups: [
      { hint: `${W}.Intro`, fields: [field("active", "switch"), field("notify", "switch"), field("showNudges", "switch")] },
      { title: `${W}.Players.Title`, fields: users.map(playerField) },
      {
        title: `${W}.Tags.Title`,
        fields: [
          field("tags", "select", { options: choices("tags", TAG_VIEWERS), hint: [`${W}.tags.Hint`, `${W}.tags.Warning`] }),
          titleField("blessed"),
          titleField("cursed"),
        ],
      },
      ...(dcSystem()
        ? [{
            title: `${W}.Checks.Title`,
            hint: `${W}.Checks.Hint`,
            fields: [
              ...PRIMARY.map((type) => field(`check-${type}`, "switch")),
              field("check-flat", "switch", { needs: (form) => PRIMARY.some((type) => form.value(`check-${type}`)) }),
            ],
          }]
        : []),
      { fields: [field("appliesTo", "select", { options: choices("appliesTo", APPLIES_TO) }), resetButton("reset", "Reset")] },
    ],
  };
}

export function declaration() {
  const pages = status ? [general(), fatePage()] : [general()];
  return {
    schema: 1,
    id: DATA_ID,
    title: "RNG",
    image: `modules/${PACKAGE_ID}/assets/outrider-rng.webp`,
    sections: pages.map((page) => ({ ...page, gm: true, label: `${W}.Tab.${page.id}` })),
    footer: [{ label: `${I18N}.History.Title`, hint: `${W}.HistoryHint`, icon: "fa-solid fa-chart-column", onClick: () => openHistory() }],
    macros: { folder: FOLDER_ID },
    io,
    onClose: hideFate,
  };
}

/** `open` is what the bridge returned. */
export function watchPanel(open) {
  openSettings = open;
  Hooks.once("outriderOutpost.register", (api) => (outpost = api));
  // Another GM saved: an open Fate page shows it.
  Hooks.on("updateSetting", async (setting) => {
    if (!panelForm || setting.key !== `${DATA_ID}.vault`) return;
    await fate.load();
    panelForm?.refresh();
  });
}
