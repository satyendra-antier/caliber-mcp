/** AbortError → null (ignore). Generic TypeError is NOT network. */
export function classifyFetchError(err) {
  if (!err || typeof err !== "object") {
    return { kind: "unknown", message: "Failed to load users" };
  }

  const name = typeof err.name === "string" ? err.name : "";
  const message = typeof err.message === "string" ? err.message : "";

  if (name === "AbortError" || message === "The operation was aborted.") {
    return null;
  }

  const offline =
    typeof navigator !== "undefined" && navigator && navigator.onLine === false;

  const looksLikeFailedFetch =
    /failed to fetch|networkerror|load failed|network request failed/i.test(message);

  // TypeError alone is not enough — require a failed-fetch message.
  if (offline || looksLikeFailedFetch) {
    return { kind: "network", message: message || "Network request failed" };
  }

  if (name === "SyntaxError" || /json/i.test(message)) {
    return { kind: "parse", message: message || "Response was not valid JSON" };
  }

  return { kind: "unknown", message: message || "Failed to load users" };
}
