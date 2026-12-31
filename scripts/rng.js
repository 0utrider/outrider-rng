import { DATA_ID, PACKAGE_ID } from "./constants.js";
import { u01 } from "./core/random.js";
import { checkKey, registerFate, wrapDice } from "./fate/dice.js";
import { recoverKey } from "./fate/handover.js";
import * as fate from "./fate/store.js";
import * as history from "./history/index.js";
import { connectOutpost } from "./lib/outpost-bridge.js";
import { packsNeedPlacement, supported, syncModulePacks } from "./lib/outrider-mods.js";
import { macrosNeedSync, syncMacros } from "./macros.js";
import { registerSettings } from "./settings.js";
import { declaration, watchPanel } from "./settings-declaration.js";
import { openHistory } from "./ui/history-window.js";
import { remindGM } from "./ui/reminder.js";
import { registerTags } from "./ui/tags.js";

/** The dev build stays out of the way while the stable module is on. */
const standDown = () => PACKAGE_ID !== DATA_ID && !!game.modules.get(DATA_ID)?.active;

const openSettings = connectOutpost({
  declaration: () => (standDown() ? null : declaration()),
  packageId: PACKAGE_ID,
  name: "Outrider's RNG",
  icon: "fa-solid fa-dice-d20",
  gmOnly: true,
  menuKey: "settings",
});
watchPanel(openSettings);

Hooks.once("init", () => {
  if (standDown()) return;
  console.log("Outrider's RNG | Replace Foundry's RNG with crypto.getRandomValues");

  CONFIG.Dice.randomUniform = u01;

  // Choosing "Mersenne Twister" in Dice Configuration calls it directly, past randomUniform.
  const mersenne = CONFIG.Dice.fulfillment?.methods?.mersenne;
  if (mersenne) mersenne.handler = (term) => term.randomFace();

  registerSettings();
  registerFate();
  registerTags();
});

/** The pack goes directly in "Outrider's Mods", the macros in "Outrider's Mods / RNG". */
async function syncWorldContent() {
  await syncModulePacks(PACKAGE_ID, { folderNames: ["RNG", "Outrider's RNG"] });
  await syncMacros();
}

Hooks.once("ready", () => {
  if (standDown()) {
    ui.notifications.error(`${PACKAGE_ID} is not loaded while ${DATA_ID} is active. Disable one of them.`, { permanent: true });
    return;
  }
  game.modules.get(PACKAGE_ID).api = { syncWorldContent, history, fate, openHistory, openSettings };
  wrapDice();
  history.registerHistory();
  checkKey().then(() => remindGM(openSettings));

  // Another GM may arrive with the key. Give their world a moment to load.
  Hooks.on("userConnected", (user, connected) => {
    if (connected && user.isGM && !user.isSelf) setTimeout(() => recoverKey({ now: true }), 10_000);
  });
});

// Version-gated, with self-heal: runs on install, on update, and on any reload where the pack
// or a macro has lost its folder (e.g. the GM deleted "Outrider's Mods"). Active GM only.
Hooks.once("ready", async () => {
  if (standDown() || !supported() || !game.users.activeGM?.isSelf) return;
  const version = game.modules.get(PACKAGE_ID).version;
  const updated = game.settings.get(DATA_ID, "syncedVersion") !== version;
  if (!updated && !packsNeedPlacement(PACKAGE_ID) && !macrosNeedSync()) return;
  try {
    await syncWorldContent();
    await game.settings.set(DATA_ID, "syncedVersion", version);
  } catch (err) {
    console.warn(`${PACKAGE_ID} | World content sync failed`, err);
  }
});
