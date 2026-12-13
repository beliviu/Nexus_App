// Signed, short-lived tokens for the buttons on a push notification.
//
// A notification button runs in the service worker, which has no login. The
// reminder carries a token that says "this user may do this one thing to this
// one record until it expires"; reminder-action checks it and does just that.
// The token travels inside the encrypted push payload.

export type ActionClaim =
  | { k: "task"; u: string; i: string; due: string; x: number }
  | { k: "habit"; u: string; i: string; date: string; x: number };

export const tokenLifetimeMs = 24 * 60 * 60 * 1000;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

async function sign(secret: string, body: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  // The prefix keeps a token from being valid for any other use of the secret.
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`nexus-reminder-action:${body}`)));
}

export async function createActionToken(claim: ActionClaim, secret: string) {
  const body = toBase64Url(encoder.encode(JSON.stringify(claim)));
  return `${body}.${toBase64Url(await sign(secret, body))}`;
}

export async function readActionToken(token: unknown, secret: string, now = Date.now()): Promise<ActionClaim | null> {
  if (typeof token !== "string" || token.length > 2000 || !secret) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;
  let given: Uint8Array;
  try {
    given = fromBase64Url(signature);
  } catch {
    return null;
  }
  const expected = await sign(secret, body);
  if (given.length !== expected.length) return null;
  let difference = 0;
  expected.forEach((byte, index) => { difference |= byte ^ given[index]; });
  if (difference !== 0) return null;
  try {
    const claim = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as ActionClaim;
    if (typeof claim.u !== "string" || typeof claim.i !== "string" || typeof claim.x !== "number") return null;
    if (claim.x < now) return null;
    if (claim.k === "task" && typeof claim.due === "string") return claim;
    if (claim.k === "habit" && /^\d{4}-\d{2}-\d{2}$/.test(claim.date)) return claim;
    return null;
  } catch {
    return null;
  }
}

// The buttons each kind of record gets, in the order shown.
export function actionsFor(kind: ActionClaim["k"]) {
  return kind === "task"
    ? [{ action: "done", title: "✅ Done" }, { action: "tomorrow", title: "⏰ Tomorrow" }]
    : [{ action: "done", title: "✅ Done today" }];
}

export function isKnownAction(kind: ActionClaim["k"], action: unknown) {
  return typeof action === "string" && actionsFor(kind).some((item) => item.action === action);
}
