/**
 * Once a day at most, tells a GM who holds the key that nudges are still set. The wording gives
 * nothing away on a shared screen, and the settings window opens on its General tab.
 */
import { DATA_ID, I18N } from "../constants.js";
import { shouldRemind } from "../fate/state.js";
import * as fate from "../fate/store.js";
import { SettingsWindow } from "./settings-window.js";

const t = (key) => game.i18n.localize(`${I18N}.Reminder.${key}`);

export async function remindGM() {
  if (!game.user.isGM) return;
  const { status, state } = await fate.load();
  if (status !== "ok") return;

  const seen = game.settings.get(DATA_ID, "lastSeen");
  const last = seen[game.world.id];
  await game.settings.set(DATA_ID, "lastSeen", { ...seen, [game.world.id]: Date.now() });

  // Someone who has left the world is nudged no longer.
  const players = Object.fromEntries(Object.entries(state.players).filter(([id]) => game.users.has(id)));
  if (!game.settings.get(DATA_ID, "remind") || !shouldRemind({ ...state, players }, last, Date.now())) return;

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: t("Title"), icon: "fa-solid fa-dice-d20" },
    content: `<p>${t("Text")}</p>`,
    buttons: [
      { action: "open", label: t("Open"), icon: "fa-solid fa-sliders", default: true },
      { action: "never", label: t("Never"), icon: "fa-solid fa-bell-slash" },
      { action: "later", label: t("Later"), icon: "fa-solid fa-xmark" },
    ],
    rejectClose: false,
  });
  if (choice === "open") new SettingsWindow().render({ force: true });
  if (choice === "never") await game.settings.set(DATA_ID, "remind", false);
}
