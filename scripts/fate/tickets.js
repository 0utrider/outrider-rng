/**
 * Changes the GM holds until the player's client says it used the answer. An answer that arrives
 * too late is never confirmed, so it is never logged or announced.
 */
export function createTickets(ttl = 10_000) {
  const held = new Map();
  return {
    hold(id, userId, commit) {
      held.set(id, { userId, commit });
      const timer = setTimeout(() => held.delete(id), ttl);
      timer.unref?.();
    },
    /** Runs the held change once, and only for the user it was answered to. */
    use(id, userId) {
      const entry = held.get(id);
      if (!entry || entry.userId !== userId) return false;
      held.delete(id);
      entry.commit();
      return true;
    },
  };
}
