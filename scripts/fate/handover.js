/**
 * A full GM without the key asks another one for it. The request and the answer pass only between
 * those two clients, and nothing is written to the world. The server names the asker, so a player or
 * assistant who calls this gets nothing.
 */
import { PACKAGE_ID, QUERY_TIMEOUT } from "../constants.js";
import * as store from "./store.js";

const KEY_QUERY = `${PACKAGE_ID}.key`;
const RETRY_AFTER = 30_000;

const isFullGM = (user) => user?.role === CONST.USER_ROLES.GAMEMASTER;

async function onKeyQuery(_data, { user } = {}) {
  if (!isFullGM(user) || !isFullGM(game.user) || (await store.load()).status !== "ok") return null;
  return store.exportKey();
}

let asked = -Infinity;
let asking = null;

/** True if this browser was locked and now holds the key. `now` skips the wait between attempts. */
export async function recoverKey({ now = false } = {}) {
  if (asking) return asking;
  if (!isFullGM(game.user) || (!now && Date.now() - asked < RETRY_AFTER)) return false;
  asking = (async () => {
    if ((await store.load()).status !== "locked") return false;
    asked = Date.now();
    for (const other of game.users.filter((u) => u.active && !u.isSelf && isFullGM(u))) {
      try {
        const key = await other.query(KEY_QUERY, {}, { timeout: QUERY_TIMEOUT * 4 });
        if (key && (await store.importKey(key))) return true;
      } catch {
        // Not ready or gone: the next one, or the next attempt.
      }
    }
    return false;
  })();
  try {
    return await asking;
  } finally {
    asking = null;
  }
}

export function registerHandover() {
  CONFIG.queries[KEY_QUERY] = onKeyQuery;
}
