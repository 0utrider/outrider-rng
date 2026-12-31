import { DATA_ID, I18N, PACKAGE_ID } from "./constants.js";
import { openHistory } from "./ui/history-window.js";

/** Keyed by setting name. None is listed by Foundry itself: the Outpost Panel shows them (settings-declaration.js). */
const SETTINGS = {
  syncedVersion: { scope: "world", type: String, default: "" },
  historyEnabled: { scope: "world", type: Boolean, default: true },
  historyVisibility: { scope: "world", type: String, default: "all" },
  historySession: { scope: "world", type: Number, default: 0 },
  historyHidden: { scope: "client", type: Object, default: {} },
  showNudges: { scope: "client", type: Boolean, default: false },
  remind: { scope: "client", type: Boolean, default: true },
  lastSeen: { scope: "client", type: Object, default: {} },
  // Fate. Neutral names: players can list world setting keys.
  vault: { scope: "world", type: Object, default: {} },
  keys: { scope: "client", type: Object, default: {} },
  nudges: { scope: "client", type: Object, default: {} },
  tagged: { scope: "client", type: Object, default: {} },
};

/** A menu entry opens whichever history window applies, so it draws none of its own. */
class HistoryMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    await openHistory();
    return this;
  }
}

export function registerSettings() {
  for (const [key, data] of Object.entries(SETTINGS)) game.settings.register(DATA_ID, key, { ...data, config: false });
  // Under the installed id, so Foundry lists it under the module's name in a dev build too.
  game.settings.registerMenu(PACKAGE_ID, "history", {
    name: `${I18N}.History.Menu.Name`,
    label: `${I18N}.History.Menu.Label`,
    hint: `${I18N}.History.Menu.Hint`,
    icon: "fa-solid fa-chart-column",
    type: HistoryMenu,
    restricted: false,
  });
}
