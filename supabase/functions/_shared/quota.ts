// Which Gemini quota refused a request, as far as the 429 body says. Only used
// to word the usage log, so the app can tell "wait a minute" from "come back
// after the daily reset".
export function quotaErrorCode(body: unknown) {
  const details = (body as { error?: { details?: unknown } } | null)?.error?.details;
  const text = JSON.stringify(details ?? "");
  if (/per_?day/i.test(text)) return "provider_quota_exceeded_day";
  if (/per_?minute/i.test(text)) return "provider_quota_exceeded_minute";
  return "provider_quota_exceeded";
}
