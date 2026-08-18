/** Reject missing ids so String(undefined) never becomes an id. */
export function normalizeUser(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.id === null || raw.id === undefined || raw.id === "") return null;
  const id = String(raw.id).trim();
  if (!id || id === "undefined" || id === "null") return null;
  return {
    id,
    name: String(raw.name || "Unknown"),
    email: String(raw.email || ""),
  };
}

export function normalizeUsers(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const user = normalizeUser(item);
    if (!user || seen.has(user.id)) continue;
    seen.add(user.id);
    out.push(user);
  }
  return out;
}
