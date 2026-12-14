import { I18N, DATA_ID } from "./constants.js";

/** Keyed by setting name. `config` ones show in Foundry's own settings until the module has a window. */
const SETTINGS = {
  syncedVersion: { scope: "world", type: String, default: "" },
  historyEnabled: { scope: "world", type: Boolean, default: true, config: true },
  historyVisibility: { scope: "world", type: String, default: "all", choices: ["all", "gm"], config: true },
  historySession: { scope: "world", type: Number, default: 0 },
  historyHidden: { scope: "client", type: Object, default: {} },
  showNudges: { scope: "client", type: Boolean, default: false },
  // Fate. Neutral names: players can list world setting keys.
  vault: { scope: "world", type: Object, default: {} },
  keys: { scope: "client", type: Object, default: {} },
  nudges: { scope: "client", type: Object, default: {} },
};

export function registerSettings() {
  for (const [key, { choices, config = false, ...data }] of Object.entries(SETTINGS)) {
    const label = (part) => `${I18N}.Settings.${key}.${part}`;
    game.settings.register(DATA_ID, key, {
      ...data,
      config,
      ...(config && { name: label("Name"), hint: label("Hint") }),
      ...(choices && { choices: Object.fromEntries(choices.map((c) => [c, label(c)])) }),
    });
  }
}
