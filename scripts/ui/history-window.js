// Roll history: window.
// Adapted from Dicer by Roi Horowitz (https://github.com/roileaf/dicer), GPL v3.

/**
 * Each player's d20 luck over Today, the last 30 days or all time, with the spread of the picked
 * player's d20s against a fair die, their longest run of 15+ and latest 20 and 1. A player sees only
 * their own record, or nothing if the GM keeps history to themselves. The GM sees everyone's, can add
 * the blind and private rolls their own client kept, and list what Fate changed. A player clears their
 * own record; the GM clears anyone's, all, or starts a new session (Today then counts from now).
 * While Dicer's Roll stats are on, only a GM with Fate on gets this window; everyone else gets Dicer's.
 */
import { DATA_ID, I18N, PACKAGE_ID } from "../constants.js";
import * as history from "../history/index.js";
import { luckOf, sessionFrom } from "../history/summary.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const SCOPES = ["session", "month", "all"];
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const NUDGES_SHOWN = 50;

const loc = (key) => game.i18n.localize(`${I18N}.History.${key}`);
const fmt = (key, data) => game.i18n.format(`${I18N}.History.${key}`, data);

function h(tag, attrs = {}, kids = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === undefined || v === null) continue;
    if (k === "text") el.textContent = v;
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids);
  return el;
}

const icon = (name) => h("i", { class: `fa-solid ${name}` });

/** The player with the best average among non-GMs with enough d20s to judge, or null. */
function luckiest(rows) {
  let best = null;
  for (const r of rows)
    if (!r.user.isGM && luckOf(r.sum) !== "few" && (!best || r.sum.avg > best.sum.avg)) best = r;
  return best;
}

const metric = (label, value) =>
  h("div", { class: "om-rng-stats-metric" }, [h("span", { text: label }), h("strong", { text: String(value) })]);

const moment = (value, label) =>
  label === null ? "-" : label ? fmt("MomentOn", { value, label }) : fmt("MomentPlain", { value });

function luckPill(sum) {
  const luck = luckOf(sum);
  return h("span", {
    class: `om-rng-stats-luck is-${luck}`,
    text: loc(`Luck.${luck}`),
    "data-tooltip": luck === "few" ? loc("Luck.fewHint") : null,
  });
}

/** The spread of d20s: neutral bars, the 20 green and the 1 red. */
function chart(sum) {
  const fair = sum.n / 20;
  const top = Math.max(...sum.counts, fair) * 1.15 || 1;
  const bars = sum.counts.map((c, i) =>
    h("div", {
      class: `om-rng-stats-bar${i === 19 ? " is-twenty" : i === 0 ? " is-one" : ""}`,
      style: `height:${Math.max((c / top) * 100, 1)}%`,
      "data-tooltip": `${i + 1}: ${c}`,
    }),
  );
  const line = h("div", { class: "om-rng-stats-fair", style: `bottom:${(fair / top) * 100}%` });
  return [
    h("div", { class: "om-rng-stats-chart" }, [...bars, line]),
    h("div", { class: "om-rng-stats-axis" }, sum.counts.map((_, i) => h("span", { text: String(i + 1) }))),
  ];
}

function toolbar(state, { canBlind }) {
  const scopes = h(
    "div",
    { class: "om-rng-stats-scopes", role: "radiogroup" },
    SCOPES.map((s) =>
      h("button", {
        type: "button",
        class: s === state.scope ? "active" : null,
        role: "radio",
        "aria-checked": String(s === state.scope),
        "data-scope": s,
        text: loc(`Scope.${s}`),
      }),
    ),
  );
  const tools = [];
  if (game.user.isGM) {
    if (canBlind)
      tools.push(
        h("label", { class: "om-rng-stats-blind", "data-tooltip": loc("BlindHint") }, [
          h("input", { type: "checkbox", "data-blind": "", checked: state.blind }),
          loc("Blind"),
        ]),
      );
    for (const [action, name, key] of [
      ["session", "fa-flag-checkered", "NewSession"],
      ["clearAll", "fa-trash", "ClearAll"],
    ])
      tools.push(
        h("button", { type: "button", "data-do": action, "data-tooltip": loc(`${key}Hint`) }, [
          icon(name),
          ` ${loc(key)}`,
        ]),
      );
  }
  return h("div", { class: "om-rng-stats-bar-row" }, [
    scopes,
    h("span", { class: "om-rng-stats-spacer" }),
    ...tools,
  ]);
}

function table(rows, selected) {
  const head = h(
    "div",
    { class: "om-rng-stats-row is-head" },
    ["Player", "D20s", "Average", "Twenties", "Ones", "Luck"]
      .map((k) => h("span", { text: loc(`Col.${k}`) }))
      .concat(h("span")),
  );
  const list = rows.map((r) => {
    const canClear = game.user.isGM || r.user.id === game.user.id;
    const title = fmt("ClearOne", { name: r.user.name });
    return h(
      "div",
      {
        class: `om-rng-stats-row${r === selected ? " active" : ""}`,
        "data-user": r.user.id,
        role: "button",
        tabindex: "0",
      },
      [
        h("span", { class: "om-rng-stats-who" }, [
          h("span", { class: "om-rng-stats-dot", style: `background:${r.user.color?.css ?? "#888"}` }),
          h("span", { class: "om-rng-stats-name", text: r.user.name }),
        ]),
        h("span", { text: String(r.sum.n) }),
        h("span", { text: r.sum.avg.toFixed(1) }),
        h("span", { text: String(r.sum.twenties) }),
        h("span", { text: String(r.sum.ones) }),
        luckPill(r.sum),
        canClear
          ? h(
              "button",
              {
                type: "button",
                class: "om-rng-stats-clear",
                "data-clear": r.user.id,
                "aria-label": title,
                "data-tooltip": title,
              },
              [icon("fa-eraser")],
            )
          : h("span"),
      ],
    );
  });
  return h("div", { class: "om-rng-stats-table" }, [head, ...list]);
}

function detail({ user, sum }) {
  const facts = [
    [loc("Run"), sum.run ? fmt("RunValue", { n: sum.run }) : "-"],
    [loc("Worst"), moment(1, sum.worst)],
    [loc("Best"), moment(20, sum.best)],
  ].map(([label, value]) => h("div", {}, [h("span", { text: label }), h("div", { text: value })]));
  return h("div", { class: "om-rng-stats-detail" }, [
    h("div", { class: "om-rng-stats-detail-head" }, [
      h("strong", { text: user.name }),
      h("span", { text: loc("ChartHint") }),
    ]),
    ...chart(sum),
    h("div", { class: "om-rng-stats-facts" }, facts),
  ]);
}

/** What Fate changed in the scope, newest first. */
function nudgeList(scope) {
  const now = Date.now();
  const from =
    scope === "session"
      ? sessionFrom(now, game.settings.get(DATA_ID, "historySession"))
      : scope === "month"
        ? now - MONTH_MS
        : 0;
  const entries = history.nudges().filter((e) => e.ts >= from).slice(-NUDGES_SHOWN).reverse();
  const items = entries.map((e) => {
    // a roll of many dice is one entry: only the dice that changed are worth listing
    const changed = e.from.map((value, i) => i).filter((i) => e.from[i] !== e.to[i]);
    return h("li", {
      text: fmt("Nudges.Entry", {
        time: new Date(e.ts).toLocaleString(game.i18n.lang, { dateStyle: "short", timeStyle: "short" }),
        player: game.users.get(e.userId)?.name ?? "?",
        faces: e.faces,
        from: changed.map((i) => e.from[i]).join(", "),
        to: changed.map((i) => e.to[i]).join(", "),
        mode: game.i18n.localize(`${I18N}.Window.Mode.${e.mode}`),
        strength: e.strength,
      }),
    });
  });
  return [
    h("h4", { class: "om-rng-stats-nudges-head", text: loc("Nudges.Title") }),
    items.length ? h("ul", { class: "om-rng-stats-nudges" }, items) : h("p", { text: loc("Nudges.None") }),
  ];
}

function build(state) {
  const status = history.status();
  const root = (kids) => h("div", { class: "om-rng-stats" }, kids);
  if (status === "hidden") return root([h("p", { class: "om-rng-stats-empty", text: loc("Hidden") })]);

  const total = (rows) => rows.reduce((a, r) => a + r.sum.n, 0);
  const isGM = game.user.isGM;
  const canBlind = isGM && total(history.rows("all", { blind: true })) > total(history.rows("all"));
  const rows = history.rows(state.scope, { blind: canBlind && state.blind });
  const kids = [toolbar(state, { canBlind })];
  // Nothing new is counted, but what was kept stays readable.
  if (status !== "ok") kids.push(h("p", { class: "om-rng-stats-notice", text: loc("Off") }));

  if (!rows.length) kids.push(h("p", { class: "om-rng-stats-empty", text: loc(`Empty.${state.scope}`) }));
  else {
    const sum = (key) => rows.reduce((a, r) => a + r.sum[key], 0);
    const selected = rows.find((r) => r.user.id === state.selected) ?? rows[0];
    kids.push(
      h("div", { class: "om-rng-stats-metrics" }, [
        metric(loc("Rolled"), total(rows)),
        metric(loc("Twenties"), sum("twenties")),
        metric(loc("Ones"), sum("ones")),
        ...(isGM ? [metric(loc("Luckiest"), luckiest(rows)?.user.name ?? "-")] : []),
      ]),
      table(rows, selected),
      detail(selected),
    );
  }
  if (isGM && game.settings.get(DATA_ID, "showNudges")) kids.push(...nudgeList(state.scope));
  return root(kids);
}

const confirm = (content) =>
  DialogV2.confirm({
    window: { title: loc("ClearTitle") },
    content: `<p>${foundry.utils.escapeHTML(content)}</p>`,
    rejectClose: false,
    modal: true,
  });

export class HistoryWindow extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${PACKAGE_ID}-history`,
    classes: ["om-rng-history"],
    window: { title: `${I18N}.History.Title`, icon: "fa-solid fa-chart-column", resizable: true },
    position: { width: 600, height: "auto" },
  };

  #state = { scope: "session", selected: null, blind: false };
  #hooks = [];
  #timer = null;

  async _renderHTML() {
    return build(this.#state);
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
    result.addEventListener("click", (event) => this.#onClick(event));
    result.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key) || !event.target.matches?.(".om-rng-stats-row[data-user]")) return;
      event.preventDefault();
      this.#pick(event.target.dataset.user);
    });
    result.addEventListener("change", (event) => {
      if (!event.target.matches?.("[data-blind]")) return;
      this.#state.blind = event.target.checked;
      this.render();
    });
  }

  _onFirstRender(...args) {
    super._onFirstRender?.(...args);
    // Another client's roll or Clear lands in a user flag or a world setting: redraw, coalesced.
    const soon = () => {
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => this.rendered && this.render(), 300);
    };
    // Block bodies: a listener that returns false can stop the others.
    const onSetting = (s) => {
      if (s?.key?.startsWith(`${DATA_ID}.history`)) soon();
    };
    const on = (name, fn) => this.#hooks.push([name, Hooks.on(name, fn)]);
    on("updateUser", (_user, changes) => {
      if (changes?.flags?.[DATA_ID]) soon();
    });
    on("createSetting", onSetting);
    on("updateSetting", onSetting);
    on("clientSettingChanged", (key) => {
      if ([`${DATA_ID}.historyHidden`, `${DATA_ID}.nudges`, `${DATA_ID}.showNudges`].includes(key)) soon();
    });
  }

  _onClose(...args) {
    super._onClose?.(...args);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
    this.#hooks = [];
    clearTimeout(this.#timer);
  }

  #pick(id) {
    this.#state.selected = id;
    this.render();
  }

  async #onClick(event) {
    const t = event.target;
    const scope = t.closest?.("[data-scope]")?.dataset.scope;
    if (scope) {
      this.#state.scope = scope;
      return this.render();
    }
    const clear = t.closest?.("[data-clear]")?.dataset.clear;
    if (clear) return this.#clearOne(clear);
    const action = t.closest?.("[data-do]")?.dataset.do;
    if (action === "session") return this.#newSession();
    if (action === "clearAll") return this.#clearAll();
    const row = t.closest?.(".om-rng-stats-row[data-user]");
    if (row) this.#pick(row.dataset.user);
  }

  /** Runs a clear, saying so if it fails, and redraws. */
  async #clear(run) {
    try {
      await run();
    } catch (err) {
      console.warn(`${PACKAGE_ID} | Cannot clear roll history`, err);
      ui.notifications.warn(loc("ClearFailed"));
    }
    this.render();
  }

  async #clearOne(id) {
    const user = game.users.get(id);
    if (!user || !(game.user.isGM || user.id === game.user.id)) return;
    const key = user.id === game.user.id && !game.user.isGM ? "ClearMineConfirm" : "ClearOneConfirm";
    if (await confirm(fmt(key, { name: user.name }))) await this.#clear(() => history.clear(user));
  }

  async #clearAll() {
    if (game.user.isGM && (await confirm(loc("ClearAllConfirm")))) await this.#clear(() => history.clearAll());
  }

  async #newSession() {
    if (!game.user.isGM) return;
    await history.newSession();
    this.#state.scope = "session";
    ui.notifications.info(loc("NewSessionDone"));
    this.render();
  }
}

let app = null;

/** Opens roll history, ours or Dicer's, or brings it forward. */
export async function openHistory() {
  const Dicer = await history.dicerWindow();
  if (Dicer) return new Dicer().render(true);
  if (!app?.rendered) app = new HistoryWindow();
  return app.render({ force: true });
}
