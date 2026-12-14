/**
 * Fate in Foundry. Once a GM has set Fate up, every die a player rolls is asked of the active GM's
 * client, nudged or not, so the answers give nothing away. No GM, no key or no answer: the die rolls
 * as usual. Nothing about a nudge is written to the world.
 */
import { I18N, PACKAGE_ID, QUERY, QUERY_TIMEOUT, QUERY_USED } from "../constants.js";
import { recoverKey, registerHandover } from "./handover.js";
import { rollDice } from "./nudge.js";
import * as store from "./store.js";
import { createTickets } from "./tickets.js";

const pending = new Set(); // check contexts of pf2e rolls under way
const queues = new WeakMap(); // term -> values still to hand out
const declined = new WeakSet(); // terms the GM did not answer for
const tickets = createTickets();

let warned = false;

/** Tells this GM, once a session, that the Fate record cannot be opened in this browser. */
function warnLocked() {
  if (warned) return;
  warned = true;
  ui.notifications.warn(`${I18N}.Fate.Locked`, { localize: true });
}

/** At world load: a GM whose browser lacks the key hears of it before anyone rolls. */
export async function checkKey() {
  if (!game.user.isGM || !store.isSetUp()) return;
  await recoverKey();
  if ((await store.load()).status !== "ok") warnLocked();
}

/** The active GM's side: roll for one player. `record` logs what changed, once the dice are used. */
async function decide({ userId, faces, count, check }) {
  let { status, state } = await store.load();
  if (status === "locked" && (await recoverKey())) ({ status, state } = await store.load());
  if (status !== "ok") {
    if (status !== "new") warnLocked();
    return null;
  }
  const fate = state.active ? state.players[userId] : null;
  const { values, nudge } = rollDice({
    faces, count, check, fate, checkTypes: state.checkTypes, appliesTo: state.appliesTo,
  });
  const record = () => {
    if (!nudge) return;
    store.logNudge({
      ts: Date.now(), userId, faces, type: check?.type ?? null, mode: fate.mode, strength: fate.strength, ...nudge,
    });
    if (!state.notify) return;
    // Only the dice that changed: a pool can be a hundred long.
    const changed = nudge.from.map((v, i) => i).filter((i) => nudge.from[i] !== nudge.to[i]);
    ui.notifications.info(`${I18N}.Fate.Nudged`, {
      format: {
        player: game.users.get(userId)?.name ?? "?", faces,
        from: changed.map((i) => nudge.from[i]).join(", "), to: changed.map((i) => nudge.to[i]).join(", "),
      },
    });
  };
  return { values, record };
}

/** The server names the asking user; nothing in the request is trusted for that. */
async function onQuery(data, { user } = {}) {
  if (!game.users.activeGM?.isSelf) return null;
  const { faces, count, check } = data ?? {};
  if (!user || !Number.isInteger(faces) || faces < 2 || !(count >= 1 && count <= 100)) return null;
  const answer = await decide({ userId: user.id, faces, count, check });
  if (!answer) return null;
  // Every answer carries a ticket, changed or not.
  const ticket = foundry.utils.randomID();
  tickets.hold(ticket, user.id, answer.record);
  return { values: answer.values, ticket };
}

function onUsed({ ticket } = {}, { user } = {}) {
  return !!user && tickets.use(ticket, user.id);
}

/** The values to use, or null to leave the dice as they fell. */
async function ask(request) {
  const gm = game.users.activeGM;
  if (!gm) return null;
  try {
    if (gm.isSelf) {
      const answer = await decide({ ...request, userId: game.user.id });
      answer?.record();
      return answer?.values ?? null;
    }
    const reply = await gm.query(QUERY, request, { timeout: QUERY_TIMEOUT });
    if (!reply) return null;
    // Not waited for: the roll need not stand still for the GM's log.
    gm.query(QUERY_USED, { ticket: reply.ticket }, { timeout: QUERY_TIMEOUT * 4 }).catch(() => {});
    return reply.values;
  } catch {
    return null;
  }
}

/** Degree adjustments as {outcome: amount}. The system passes a list at roll time, a record on rerolls. */
function adjustmentsOf(context) {
  const list = context.dosAdjustments;
  if (!list) return {};
  const options = new Set(context.options ?? []);
  const records = Array.isArray(list)
    ? list.filter((a) => a.predicate?.test(new Set(a.options ?? options)) ?? true).map((a) => a.adjustments)
    : [list];
  const out = {};
  for (const record of records)
    for (const [outcome, data] of Object.entries(record ?? {})) if (data?.amount) out[outcome] = data.amount;
  return out;
}

/** DC and modifier of the pf2e check this term belongs to, if it is one. */
function checkOf(term) {
  const options = term._root?.options;
  if (term.faces !== 20 || term._root?.constructor?.name !== "CheckRoll") return null;
  for (const context of pending) {
    if (context.type !== options.type || (context.identifier ?? null) !== (options.identifier ?? null)) continue;
    if (typeof context.dc?.value !== "number") return null;
    return {
      type: options.type,
      dc: context.dc.value,
      modifier: options.totalModifier ?? 0,
      keep: term.modifiers.includes("kh") ? "kh" : term.modifiers.includes("kl") ? "kl" : null,
      adjustments: adjustmentsOf(context),
    };
  }
  return null;
}

/** Dice a player types in or rolls by hand are left alone. */
function manual(faces) {
  const method = game.settings.get("core", "diceConfiguration")?.[`d${faces}`];
  return !!method && method !== "mersenne";
}

async function onRoll(real, options = {}) {
  const result = await real(options);
  if (options.minimize || options.maximize || !Number.isInteger(result?.result)) return result;
  if (!(this instanceof foundry.dice.terms.Die) || !store.isSetUp() || manual(this.faces)) return result;
  if (declined.has(this)) return result;

  let queue = queues.get(this);
  if (!queue?.length) {
    const extra = options.reroll || options.explode;
    const count = extra ? 1 : Math.max(1, Math.abs(this.number) - this.results.length + 1);
    queue = await ask({ faces: this.faces, count: Math.min(100, count), check: checkOf(this) });
    if (!queue) {
      declined.add(this);
      return result;
    }
    queues.set(this, queue);
  }
  result.result = queue.shift();
  return result;
}

async function during(context, run) {
  pending.add(context);
  try {
    return await run();
  } finally {
    pending.delete(context);
  }
}

/** Wraps a method, through libWrapper when it is there. `handler` gets the original first. */
function wrap(owner, name, path, handler) {
  if (globalThis.libWrapper) return libWrapper.register(PACKAGE_ID, path, handler, "WRAPPER");
  const original = owner[name];
  owner[name] = function (...args) {
    return handler.call(this, original.bind(this), ...args);
  };
}

export function registerFate() {
  CONFIG.queries[QUERY] = onQuery;
  CONFIG.queries[QUERY_USED] = onUsed;
  registerHandover();
}

export function wrapDice() {
  wrap(foundry.dice.terms.DiceTerm.prototype, "roll", "foundry.dice.terms.DiceTerm.prototype.roll", onRoll);

  const Check = game.pf2e?.Check;
  if (!Check) return;
  wrap(Check, "roll", "game.pf2e.Check.roll", function (real, check, context = {}, ...rest) {
    return during(context, () => real(check, context, ...rest));
  });
  wrap(Check, "rerollFromMessage", "game.pf2e.Check.rerollFromMessage", function (real, message, ...rest) {
    const context = message?.flags?.[game.system.id]?.context ?? {};
    return during(context, () => real(message, ...rest));
  });
}
