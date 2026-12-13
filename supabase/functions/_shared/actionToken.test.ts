// Run with: node --test supabase/functions/_shared/actionToken.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { actionsFor, createActionToken, isKnownAction, readActionToken } from "./actionToken.ts";

const secret = "a-long-enough-cron-secret";
const now = Date.parse("2026-12-14T00:00:00Z");
const claim = { k: "task" as const, u: "user-1", i: "task-1", due: "2026-12-15T16:59:00.000Z", x: now + 1000 };

test("a token reads back as the claim it was made from", async () => {
  const token = await createActionToken(claim, secret);
  assert.deepEqual(await readActionToken(token, secret, now), claim);
});

test("an expired token is refused", async () => {
  const token = await createActionToken(claim, secret);
  assert.equal(await readActionToken(token, secret, now + 2000), null);
});

test("a token is refused under another secret, or after any change", async () => {
  const token = await createActionToken(claim, secret);
  assert.equal(await readActionToken(token, "another-secret-entirely", now), null);
  const [body, signature] = token.split(".");
  // A different body with the old signature.
  const forged = Buffer.from(JSON.stringify({ ...claim, i: "task-2" })).toString("base64url");
  assert.equal(await readActionToken(`${forged}.${signature}`, secret, now), null);
  assert.equal(await readActionToken(`${body}.${signature}x`, secret, now), null);
  assert.equal(await readActionToken(`${body}`, secret, now), null);
  assert.equal(await readActionToken(`${token}.more`, secret, now), null);
  assert.equal(await readActionToken(undefined, secret, now), null);
  assert.equal(await readActionToken(token, "", now), null);
});

test("a habit claim needs a real date", async () => {
  const good = await createActionToken({ k: "habit", u: "u", i: "h", date: "2026-12-14", x: now + 1000 }, secret);
  assert.equal((await readActionToken(good, secret, now))?.k, "habit");
  const bad = await createActionToken({ k: "habit", u: "u", i: "h", date: "tomorrow", x: now + 1000 }, secret);
  assert.equal(await readActionToken(bad, secret, now), null);
});

test("only the buttons a record kind shows are accepted", () => {
  assert.equal(isKnownAction("task", "tomorrow"), true);
  assert.equal(isKnownAction("habit", "tomorrow"), false);
  assert.equal(isKnownAction("task", "delete"), false);
  assert.equal(actionsFor("habit").length, 1);
});
