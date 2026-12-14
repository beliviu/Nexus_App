import { test } from "node:test";
import assert from "node:assert/strict";
import { callModel, converse, modelChain, timeLeft, withFallback } from "./gemini.ts";

const answer = (parts: unknown[], usage = { promptTokenCount: 10, candidatesTokenCount: 5 }) => ({
  ok: true,
  status: 200,
  body: { candidates: [{ content: { role: "model", parts } }], usageMetadata: usage },
});
const failed = (status: number) => ({ ok: false, status, body: { error: { message: "no" } } });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

test("the chain is the main model, then the backup, without repeats", () => {
  assert.deepEqual(modelChain("gemini-3.5-flash-lite"), ["gemini-3.5-flash-lite", "gemini-3.8-flash"]);
  assert.deepEqual(modelChain("a", "b"), ["a", "b"]);
  assert.deepEqual(modelChain("gemini-3.8-flash"), ["gemini-3.8-flash"]);
  assert.deepEqual(modelChain("a", "not a model!"), ["a", "gemini-3.8-flash"]);
});

test("a server error is tried once more on the same model", async () => {
  const seen: number[] = [];
  const result = await callModel({
    apiKey: "k",
    model: "m",
    request: {},
    timeoutMs: 1000,
    wait: async () => {},
    fetcher: async () => {
      seen.push(1);
      return seen.length === 1 ? reply(503, {}) : reply(200, { candidates: [] });
    },
  });
  assert.equal(seen.length, 2);
  assert.equal(result.status, 200);
});

test("a quota error is not repeated on the same model", async () => {
  let calls = 0;
  const result = await callModel({
    apiKey: "k",
    model: "m",
    request: {},
    timeoutMs: 1000,
    wait: async () => {},
    fetcher: async () => (calls++, reply(429, {})),
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, false);
});

test("the backup model answers when the main one is out of quota, gone or silent", async () => {
  for (const first of [failed(429), failed(404), answer([])]) {
    const asked: string[] = [];
    const result = await withFallback(["main", "backup"], async (model) => {
      asked.push(model);
      return model === "main" ? first : answer([{ text: "hai" }]);
    });
    assert.deepEqual(asked, ["main", "backup"]);
    assert.equal(result.model, "backup");
    assert.equal(result.ok, true);
  }
});

test("a network failure moves on to the backup, and is thrown when nothing works", async () => {
  const result = await withFallback(["main", "backup"], async (model) => {
    if (model === "main") throw new Error("timeout");
    return answer([{ text: "hai" }]);
  });
  assert.equal(result.model, "backup");
  await assert.rejects(withFallback(["main"], async () => { throw new Error("timeout"); }), /timeout/);
});

test("a request the provider rejects as wrong is not sent to the backup", async () => {
  const asked: string[] = [];
  const result = await withFallback(["main", "backup"], async (model) => (asked.push(model), failed(400)));
  assert.deepEqual(asked, ["main"]);
  assert.equal(result.status, 400);
});

test("when both fail, the last failure is reported", async () => {
  const result = await withFallback(["main", "backup"], async (model) => failed(model === "main" ? 429 : 503));
  assert.equal(result.status, 503);
});

const declarations = [{ name: "search_records" }, { name: "propose_task" }];
const lookupCall = { functionCall: { id: "c1", name: "search_records", args: { type: "task" } }, thoughtSignature: "sig" };

test("a lookup is run and its result goes back to the model", async () => {
  const turns: unknown[][] = [];
  const result = await converse({
    contents: [{ role: "user", parts: [{ text: "kemaren ngapain?" }] }],
    declarations,
    lookupName: "search_records",
    lookup: async (args) => ({ rows: [args.type] }),
    call: async (contents) => {
      turns.push(contents);
      return turns.length === 1 ? answer([lookupCall]) : answer([{ text: "kemaren lu..." }]);
    },
  });
  assert.equal(turns.length, 2);
  // The model's own turn is sent back untouched, signature included.
  assert.deepEqual(turns[1][1], { role: "model", parts: [lookupCall] });
  assert.deepEqual(turns[1][2], {
    role: "user",
    parts: [{ functionResponse: { id: "c1", name: "search_records", response: { rows: ["task"] } } }],
  });
  assert.deepEqual(result.usage, { promptTokenCount: 20, candidatesTokenCount: 10 });
});

test("the last call offers no lookup, so an answer has to come", async () => {
  const offered: string[][] = [];
  await converse({
    contents: [],
    declarations,
    lookupName: "search_records",
    maxCalls: 3,
    lookup: async () => ({}),
    call: async (_contents, tools) => {
      offered.push(tools.map((tool) => tool.name));
      return answer([lookupCall]);
    },
  });
  assert.equal(offered.length, 3);
  assert.deepEqual(offered[2], ["propose_task"]);
});

test("other calls made beside a lookup are asked for again, and a failed lookup is told", async () => {
  let second: unknown;
  let count = 0;
  await converse({
    contents: [],
    declarations,
    lookupName: "search_records",
    lookup: async () => { throw new Error("db down"); },
    call: async (contents) => {
      if (++count === 1) return answer([lookupCall, { functionCall: { name: "propose_task", args: {} } }]);
      second = contents[1];
      return answer([{ text: "ok" }]);
    },
  });
  const parts = (second as { parts: Array<{ functionResponse: { name: string; response: { error?: string } } }> }).parts;
  assert.match(parts[0].functionResponse.response.error ?? "", /could not/i);
  assert.match(parts[1].functionResponse.response.error ?? "", /again/i);
});

test("the next call waits no longer than the time that is left", () => {
  assert.equal(timeLeft(100_000, 30_000, 0), 30_000);
  assert.equal(timeLeft(20_000, 30_000, 0), 20_000);
  assert.throws(() => timeLeft(2_000, 30_000, 0), /No time left/);
});

test("when the lookup is the only tool, the last call keeps it but forbids calling", async () => {
  const seen: Array<[string[], boolean]> = [];
  await converse({
    contents: [],
    declarations: [{ name: "search_records" }],
    lookupName: "search_records",
    maxCalls: 2,
    lookup: async () => ({}),
    call: async (_contents, tools, noCalls) => (seen.push([tools.map((tool) => tool.name), noCalls]), answer([lookupCall])),
  });
  assert.deepEqual(seen, [[["search_records"], false], [["search_records"], true]]);
});
