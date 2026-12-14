// Talking to Gemini for both the app's assistant and the Telegram bot: one
// more try for a passing fault, a backup model, and the loop that lets the
// model look records up before it answers. No database and no secrets here.

// Its free daily allowance is small (20), which is enough for a backup.
export const backupModel = "gemini-3.8-flash";
const validModel = /^[A-Za-z0-9._-]{1,100}$/;

export function modelChain(primary: string, fallback?: string | null) {
  const backup = fallback && validModel.test(fallback) ? fallback : backupModel;
  return primary === backup ? [primary] : [primary, backup];
}

// Reading a provider body means reaching into untyped JSON.
// deno-lint-ignore no-explicit-any
export type GeminiResult = { ok: boolean; status: number; body: any; model?: string };

type CallOptions = {
  apiKey: string;
  model: string;
  request: unknown;
  timeoutMs: number;
  fetcher?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
};

// Server faults come back fast and often pass within a second. A timeout is
// not repeated: it would double the wait, and the backup model is next.
const passing = new Set([500, 502, 503, 504]);

export async function callModel({ apiKey, model, request, timeoutMs, fetcher = fetch, wait }: CallOptions): Promise<GeminiResult> {
  const pause = wait ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; ; attempt++) {
    const response = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    const body = await response.json().catch(() => null);
    if (attempt === 1 && passing.has(response.status)) {
      await pause(1000);
      continue;
    }
    return { ok: response.ok, status: response.status, body, model };
  }
}

const hasAnswer = (result: GeminiResult) => {
  const candidate = result.body?.candidates?.[0];
  // A cut-off or garbled reply still tells the caller why; only silence counts.
  return Boolean(candidate?.content?.parts?.length) || ["MAX_TOKENS", "MALFORMED_FUNCTION_CALL"].includes(candidate?.finishReason);
};

// Worth asking another model: out of quota, unavailable, slow or broken. A
// request that is itself wrong would be just as wrong there.
const moveOn = (status: number) => status === 404 || status === 408 || status === 429 || status >= 500;

// Runs the whole turn on the first model that manages it. A turn is never
// split across two models, whose function-call signatures do not mix.
export async function withFallback<T extends GeminiResult>(models: string[], attempt: (model: string) => Promise<T>): Promise<T> {
  let last: T | null = null;
  let thrown: unknown = null;
  for (const model of models) {
    try {
      const result = { ...(await attempt(model)), model };
      if (result.ok ? hasAnswer(result) : !moveOn(result.status)) return result;
      last = result;
    } catch (error) {
      thrown = error;
    }
  }
  if (last) return last;
  throw thrown;
}

type Declaration = { name: string };
type Args = Record<string, unknown>;
type Content = { role: string; parts: unknown[] };
type Call = { functionCall?: { id?: string; name?: string; args?: Args } };

type ConverseOptions<D extends Declaration> = {
  contents: Content[];
  declarations: D[];
  lookupName: string;
  lookup: (args: Args) => Promise<unknown>;
  // `noCalls` asks for an answer in words only (function calling mode NONE).
  call: (contents: Content[], declarations: D[], noCalls: boolean) => Promise<GeminiResult>;
  maxCalls?: number;
};

// Ask; if the model wants records, fetch them and ask again. The usage returned
// is the sum of every call, null when the provider did not report it.
export async function converse<D extends Declaration>({ contents, declarations, lookupName, lookup, call, maxCalls = 3 }: ConverseOptions<D>) {
  let turns = contents;
  let input = 0;
  let output = 0;
  let counted = true;
  for (let number = 1; ; number++) {
    const last = number >= maxCalls;
    // Dropping every tool while the history holds calls is not safe, so a lone
    // lookup stays declared and is only switched off.
    const others = declarations.filter((item) => item.name !== lookupName);
    const result = await call(turns, last && others.length ? others : declarations, last && !others.length);
    const usage = result.body?.usageMetadata;
    if (Number.isInteger(usage?.promptTokenCount)) input += usage.promptTokenCount;
    else counted = false;
    if (Number.isInteger(usage?.candidatesTokenCount)) output += usage.candidatesTokenCount;

    const content = result.body?.candidates?.[0]?.content;
    const calls: Call[] = (content?.parts ?? []).filter((part: Call) => part.functionCall?.name);
    if (!result.ok || last || !calls.some((part) => part.functionCall!.name === lookupName)) {
      return { ...result, usage: counted ? { promptTokenCount: input, candidatesTokenCount: output } : null };
    }

    const responses = await Promise.all(calls.map(async ({ functionCall }) => {
      const { id, name, args = {} } = functionCall!;
      let response: unknown = { error: "Not processed yet. Make this call again in your next reply." };
      if (name === lookupName) {
        try {
          response = await lookup(args);
        } catch (error) {
          console.error("A lookup failed:", error instanceof Error ? error.message : "unknown");
          response = { error: "The records could not be read just now. Say so instead of guessing." };
        }
      }
      return { functionResponse: { ...(id ? { id } : {}), name, response } };
    }));
    turns = [...turns, content, { role: "user", parts: responses }];
  }
}

// The wait allowed for the next call, so retries and lookups together still
// finish before the function is stopped.
export function timeLeft(deadline: number, cap: number, now = Date.now()) {
  const left = deadline - now;
  if (left < 3000) throw new Error("No time left for another call.");
  return Math.min(cap, left);
}
