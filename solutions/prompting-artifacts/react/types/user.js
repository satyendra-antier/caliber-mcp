/** Shared user shape used by hooks and presentational components. */
export function normalizeUser(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: String(raw.id),
    name: String(raw.name || "Unknown"),
    email: String(raw.email || ""),
  };
}

export function normalizeUsers(list) {
  if (!Array.isArray(list)) return [];
  return list.map(normalizeUser).filter(Boolean);
}
