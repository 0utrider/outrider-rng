/**
 * The module's macros as world documents in Outrider's Mods / RNG, so they are in the Macros tab
 * without opening the compendium. Players get Observer. The shared library fills one flat folder;
 * this module is trying a folder of its own.
 */
import { DATA_ID, PACKAGE_ID } from "./constants.js";
import { BRAND_COLOR, getOrCreateSharedRoot, SHARED_MODS_FOLDER_IDS } from "./lib/outrider-mods.js";

const FOLDER_ID = "outridersModsRNG";

const ourPack = () => game.packs.find((p) => p.metadata.packageName === PACKAGE_ID && p.metadata.type === "Macro");
const sourceOf = (macro) => macro.flags[DATA_ID]?.syncedFrom;
const copies = () => new Map(game.macros.filter(sourceOf).map((m) => [sourceOf(m), m]));

/** Never placed, its folder deleted, or in the flat root. A folder the GM picked is left alone. */
const adrift = (macro) => !macro.folder || macro.folder.id === SHARED_MODS_FOLDER_IDS.Macro;

/** True if a macro is missing or out of place, whatever version was synced last. */
export function macrosNeedSync() {
  const pack = ourPack();
  if (!pack) return false;
  const folder = game.folders.get(FOLDER_ID);
  if (folder && !folder.folder) return true;
  const have = copies();
  return pack.index.some((entry) => !have.has(entry._id) || adrift(have.get(entry._id)));
}

async function ownFolder() {
  const root = await getOrCreateSharedRoot("Macro");
  const folder = game.folders.get(FOLDER_ID);
  if (!folder) {
    await Folder.implementation.create(
      { _id: FOLDER_ID, name: "RNG", type: "Macro", folder: root, color: BRAND_COLOR, sorting: "a" },
      { keepId: true },
    );
  } else if (!folder.folder) await folder.update({ folder: root });
  return FOLDER_ID;
}

/**
 * Creates or updates a world copy of each macro in the pack. Name, image and command follow the
 * pack. Ownership is set when the copy is made and left to the GM after that.
 */
export async function syncMacros() {
  const pack = ourPack();
  if (!pack) return;
  const folder = await ownFolder();
  const have = copies();
  for (const source of await pack.getDocuments()) {
    // The pack names the module's own files by the release id; point them at this install.
    const img = source.img?.replace(`modules/${DATA_ID}/`, `modules/${PACKAGE_ID}/`);
    const data = { name: source.name, img, command: source.command };
    const current = have.get(source.id);
    if (!current) {
      await Macro.implementation.create({
        ...data,
        type: source.type,
        scope: source.scope,
        sort: source.sort,
        folder,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
        flags: { [DATA_ID]: { syncedFrom: source.id } },
      });
    } else if (adrift(current)) await current.update({ ...data, folder });
    else if (Object.keys(data).some((key) => current[key] !== data[key])) await current.update(data);
  }
}
