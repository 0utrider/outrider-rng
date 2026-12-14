import { DATA_ID, I18N, PACKAGE_ID } from "./constants.js";
import { SettingsWindow } from "./ui/settings-window.js";

/** Keyed by setting name. None is listed by Foundry itself: the settings window shows them. */
const SETTINGS = {
  syncedVersion: { scope: "world", type: String, default: "" },
  historyEnabled: { scope: "world", type: Boolean, default: true },
  historyVisibility: { scope: "world", type: String, default: "all" },
  historySession: { scope: "world", type: Number, default: 0 },
  historyHidden: { scope: "client", type: Object, default: {} },
  showNudges: { scope: "client", type: Boolean, default: false },
  // Fate. Neutral names: players can list world setting keys.
  vault: { scope: "world", type: Object, default: {} },
  keys: { scope: "client", type: Object, default: {} },
  nudges: { scope: "client", type: Object, default: {} },
};

export function registerSettings() {
  for (const [key, data] of Object.entries(SETTINGS)) game.settings.register(DATA_ID, key, { ...data, config: false });
  // Under the installed id, so Foundry lists it under the module's name in a dev build too.
  game.settings.registerMenu(PACKAGE_ID, "settings", {
    name: `${I18N}.Window.Menu.Name`,
    label: `${I18N}.Window.Menu.Label`,
    hint: `${I18N}.Window.Menu.Hint`,
    icon: "fa-solid fa-dice-d20",
    type: SettingsWindow,
    restricted: true,
  });
}
