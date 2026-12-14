/**
 * The settings window, GM only, laid out like the other Outrider modules: search, a tab for each
 * section, nothing stored until Save, changed fields marked, a reset on every field and Reset
 * Defaults for the form. The key buttons act at once.
 */
import { DATA_ID, I18N, PACKAGE_ID } from "../constants.js";
import { APPLIES_TO, MODES, defaultState, playerFate } from "../fate/state.js";
import * as fate from "../fate/store.js";
import { dicerCounting } from "../history/index.js";
import { d20Shift, warningOf } from "./effect.js";

const { ApplicationV2, DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;

const CSS = "om-rng";
const OUTPOST_URL = "https://0utrider.github.io/outpost/";
const PRIMARY = ["attack", "save", "skill", "perception"];

const t = (key, data) =>
  data ? game.i18n.format(`${I18N}.Window.${key}`, data) : game.i18n.localize(`${I18N}.Window.${key}`);

const dcSystem = () => ["pf2e", "sf2e"].includes(game.system.id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A field held by one of the module's settings. */
const setting = (key, extra = {}) => ({
  key,
  label: `${key}.Name`,
  hint: `${key}.Hint`,
  stored: () => game.settings.get(DATA_ID, key),
  fallback: () => game.settings.settings.get(`${DATA_ID}.${key}`).default,
  ...extra,
});

/** A field held in the encrypted Fate record: `get` reads it, `set` writes it into a state. */
const sealed = (key, get, set, extra = {}) => ({
  key,
  label: `${key}.Name`,
  hint: `${key}.Hint`,
  sealed: true,
  stored: (state) => get(state),
  fallback: () => get(defaultState()),
  set,
  ...extra,
});

const checkField = (type) =>
  sealed(`check-${type}`, (s) => s.checkTypes[type], (s, v) => (s.checkTypes[type] = v), { group: "checks" });

/** The GMs first, then the players. */
const users = () => [...game.users].sort((a, b) => b.isGM - a.isGM || a.name.localeCompare(b.name));

const playerField = (user) =>
  sealed(
    `player-${user.id}`,
    (s) => playerFate(s.players[user.id]),
    (s, v) => (s.players[user.id] = v),
    { user },
  );

function sections(status) {
  const open = status === "ok" || status === "new";
  return [
    {
      id: "general",
      icon: "fa-solid fa-sliders",
      fields: [
        setting("historyEnabled"),
        setting("historyVisibility", { choices: ["all", "gm"] }),
        setting("showNudges"),
      ],
    },
    {
      id: "fate",
      icon: "fa-solid fa-hand-sparkles",
      fields: !open
        ? []
        : [
            sealed("active", (s) => s.active, (s, v) => (s.active = v)),
            sealed("notify", (s) => s.notify, (s, v) => (s.notify = v)),
            ...(dcSystem() ? [...PRIMARY, "flat"].map(checkField) : []),
            sealed("appliesTo", (s) => s.appliesTo, (s, v) => (s.appliesTo = v), { choices: APPLIES_TO }),
            ...users().map(playerField),
          ],
    },
  ];
}

export class SettingsWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${PACKAGE_ID}-settings`,
    tag: "form",
    classes: [`${CSS}-settings`],
    window: { title: `${I18N}.Window.Title`, icon: "fa-solid fa-dice-d20", resizable: true },
    position: { width: 860, height: 620 },
    form: { handler: SettingsWindow.#onSubmit, closeOnSubmit: false, submitOnChange: false },
    actions: {
      // not "tab": that name is Foundry's own tab action
      pickTab: SettingsWindow.#onTab,
      reset: SettingsWindow.#onReset,
      resetAll: SettingsWindow.#onResetAll,
      copyKey: SettingsWindow.#onCopyKey,
      importKey: SettingsWindow.#onImportKey,
      resetFate: SettingsWindow.#onResetFate,
      openOutpost: SettingsWindow.#onOpenOutpost,
    },
  };

  static PARTS = {
    body: { template: `modules/${PACKAGE_ID}/templates/settings.hbs`, scrollable: [`.${CSS}-set-panels`] },
  };

  #tab = "general";
  #query = "";
  #fields = new Map(); // key -> field, as drawn
  #base = new Map(); // key -> what the field held when it was drawn

  async _prepareContext() {
    const { status, state } = await fate.load();
    const list = sections(status);
    this.#fields = new Map(list.flatMap((s) => s.fields).map((f) => [f.key, f]));

    const row = (f) => {
      const value = f.stored(state);
      if (f.user) {
        return {
          key: f.key,
          isPlayer: true,
          label: f.user.name,
          color: f.user.color.css,
          tag: f.user.isGM ? t("GM") : "",
          strength: value.strength,
          modes: MODES.map((m) => ({ value: m, label: t(`Mode.${m}`), checked: m === value.mode })),
        };
      }
      return {
        key: f.key,
        label: t(f.label),
        hint: t(f.hint),
        note: f.key === "historyEnabled" && dicerCounting() ? t("historyEnabled.Dicer") : "",
        isSwitch: !f.choices,
        checked: value === true,
        options: f.choices?.map((c) => ({ value: c, label: t(`${f.key}.${c}`), selected: c === value })),
      };
    };

    return {
      query: this.#query,
      tabs: list.map((s) => {
        const isFate = s.id === "fate";
        const rows = (filter) => s.fields.filter(filter).map(row);
        return {
          id: s.id,
          icon: s.icon,
          label: t(`Tab.${s.id}`),
          active: s.id === this.#tab,
          isFate,
          banner: isFate && !["ok", "new"].includes(status) ? t(`Banner.${status}`) : "",
          locked: status === "locked",
          keys: isFate && status === "ok",
          groups: [
            { rows: rows((f) => !f.group && !f.user) },
            { title: t("Checks.Title"), hint: t("Checks.Hint"), rows: rows((f) => f.group === "checks") },
            { title: t("Players.Title"), rows: rows((f) => f.user) },
          ].filter((g) => g.rows.length),
        };
      }),
    };
  }

  /** The wheel never edits a value: it scrolls the window instead. */
  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.element.addEventListener(
      "wheel",
      (event) => {
        if (!event.target.closest?.("select, input[type=range]")) return;
        event.stopImmediatePropagation();
        event.target.blur?.();
      },
      { capture: true, passive: true },
    );
    for (const name of ["input", "change"]) {
      this.element.addEventListener(name, (event) => {
        const row = event.target.closest("[data-row]");
        if (row) this.#refresh();
      });
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.#base.clear();
    for (const f of this.#fields.values()) this.#base.set(f.key, this.#read(f));
    this.element.querySelector(`.${CSS}-set-search`)?.addEventListener("input", (event) => {
      this.#query = event.currentTarget.value;
      this.#filter();
    });
    this.#refresh();
    this.#filter();
  }

  #row(key) {
    return this.element.querySelector(`[data-row="${key}"]`);
  }

  /** The value a field shows now, in the shape it is stored in. */
  #read(f) {
    const row = this.#row(f.key);
    if (f.user) {
      return {
        mode: row.querySelector("input[type=radio]:checked")?.value ?? "off",
        strength: Number(row.querySelector("input[type=range]").value),
      };
    }
    if (f.choices) return row.querySelector("select").value;
    return row.querySelector("input[type=checkbox]").checked;
  }

  #write(f, value) {
    const row = this.#row(f.key);
    if (f.user) {
      for (const radio of row.querySelectorAll("input[type=radio]")) radio.checked = radio.value === value.mode;
      row.querySelector("input[type=range]").value = value.strength;
    } else if (f.choices) row.querySelector("select").value = value;
    else row.querySelector("input[type=checkbox]").checked = value === true;
  }

  /** Changed marks, reset buttons, the players' effect text and the flat check switch. */
  #refresh() {
    const on = (type) => this.#fields.has(`check-${type}`) && this.#read(this.#fields.get(`check-${type}`));
    const anyCheck = PRIMARY.some(on);
    this.#row("check-flat")?.classList.toggle("is-unused", !anyCheck);
    const dcAware = dcSystem() && anyCheck;

    for (const f of this.#fields.values()) {
      const row = this.#row(f.key);
      const value = this.#read(f);
      row.classList.toggle("is-changed", !same(value, this.#base.get(f.key)));
      row.querySelector(`.${CSS}-set-reset-field`).disabled = same(value, f.fallback());
      if (f.user) this.#describe(row, f.user, value, dcAware);
    }
  }

  #describe(row, user, { mode, strength }, dcAware) {
    const off = mode === "off";
    row.querySelector("input[type=range]").disabled = off;
    row.querySelector("output").textContent = `${strength}%`;
    row.querySelector(`.${CSS}-meter span`).style.width = off ? "0" : `${strength}%`;

    const sign = mode === "cursed" ? "−" : "+";
    const lines = [];
    if (off) lines.push(t("Effect.off"));
    else {
      if (dcAware) lines.push(t(`Effect.dc.${mode}`, { strength }));
      lines.push(t(dcAware ? "Effect.rest" : "Effect.universal", { shift: `${sign}${d20Shift(strength)}` }));
    }
    const level = off ? null : warningOf(strength, dcAware);
    row.querySelector(`.${CSS}-effect`).textContent = lines.join(" ");
    const warning = row.querySelector(`.${CSS}-warning`);
    warning.hidden = !level;
    warning.textContent = level ? t(`Warning.${level}.${user.isGM ? "gm" : "player"}`) : "";
    row.dataset.mode = mode;
    row.dataset.level = level ?? "";
  }

  /** Search shows matching rows from every tab. */
  #filter() {
    const words = this.#query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    this.element.classList.toggle(`${CSS}-searching`, words.length > 0);
    for (const row of this.element.querySelectorAll(`.${CSS}-set-row`)) {
      const text = row.querySelector(`.${CSS}-set-text`).textContent.toLocaleLowerCase();
      row.hidden = words.length > 0 && !words.every((w) => text.includes(w));
    }
    for (const box of this.element.querySelectorAll(`.${CSS}-set-group, .${CSS}-set-panel`)) {
      box.classList.toggle("has-match", !!box.querySelector(`.${CSS}-set-row:not([hidden])`));
    }
  }

  /** Tabs switch in place, so the form keeps what was set on the other tab. */
  static #onTab(_event, target) {
    this.#tab = target.dataset.tab;
    for (const el of this.element.querySelectorAll("[data-tab]")) el.classList.toggle("active", el.dataset.tab === this.#tab);
    for (const el of this.element.querySelectorAll("[data-panel]")) el.classList.toggle("active", el.dataset.panel === this.#tab);
  }

  static #onReset(_event, target) {
    const f = this.#fields.get(target.dataset.key);
    if (!f) return;
    this.#write(f, f.fallback());
    this.#refresh();
  }

  /** Every field back to its default. Form only: nothing is stored until Save. */
  static #onResetAll() {
    for (const f of this.#fields.values()) this.#write(f, f.fallback());
    this.#refresh();
  }

  static async #onCopyKey() {
    const ok = await DialogV2.confirm({
      window: { title: t("Key.Copy") },
      content: `<p>${t("Key.CopyConfirm")}</p>`,
      rejectClose: false,
    });
    const key = ok ? fate.exportKey() : null;
    if (!key) return;
    await game.clipboard.copyPlainText(key);
    ui.notifications.info(t("Key.Copied"));
  }

  static async #onImportKey() {
    const text = await DialogV2.prompt({
      window: { title: t("Key.Import") },
      content: `<p>${t("Key.ImportHint")}</p><input type="password" name="key" autocomplete="off" autofocus>`,
      ok: { callback: (_event, button) => button.form.elements.key.value },
      rejectClose: false,
    });
    if (!text) return;
    if (!(await fate.importKey(text))) return ui.notifications.error(t("Key.Wrong"));
    ui.notifications.info(t("Key.Imported"));
    await this.render();
  }

  static async #onResetFate() {
    const ok = await DialogV2.confirm({
      window: { title: t("Key.Reset") },
      content: `<p>${t("Key.ResetConfirm")}</p>`,
      rejectClose: false,
    });
    if (!ok) return;
    await fate.reset();
    await this.render();
  }

  static #onOpenOutpost() {
    window.open(OUTPOST_URL, "_blank", "noopener,noreferrer");
  }

  /**
   * Saves what changed since the window was drawn, and nothing else. The Fate record is read again
   * first, so another GM's change to a different field is kept, and it is only created once a Fate
   * field changes.
   */
  static async #onSubmit() {
    const changed = [...this.#fields.values()].filter((f) => !same(this.#read(f), this.#base.get(f.key)));
    if (!changed.length) return;
    const values = changed.map((f) => [f, this.#read(f)]);
    const secret = values.filter(([f]) => f.sealed);
    if (secret.length) {
      const { status, state } = await fate.load();
      if (status !== "ok" && status !== "new") return ui.notifications.error(t(`Banner.${status}`));
      for (const [f, value] of secret) f.set(state, value);
      await fate.save(state);
    }
    for (const [f, value] of values) if (!f.sealed) await game.settings.set(DATA_ID, f.key, value);
    ui.notifications.info(t("Saved"));
    await this.render();
  }
}
