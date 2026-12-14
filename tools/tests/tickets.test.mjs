import assert from "node:assert/strict";
import { test } from "node:test";
import { createTickets } from "../../scripts/fate/tickets.js";

test("a held change runs once, for its own user", () => {
  const tickets = createTickets();
  let ran = 0;
  tickets.hold("a", "player", () => ran++);
  assert.equal(tickets.use("a", "other"), false);
  assert.equal(tickets.use("a", "player"), true);
  assert.equal(tickets.use("a", "player"), false);
  assert.equal(ran, 1);
});

test("an unconfirmed change expires", async () => {
  const tickets = createTickets(5);
  let ran = 0;
  tickets.hold("a", "player", () => ran++);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(tickets.use("a", "player"), false);
  assert.equal(ran, 0);
});
