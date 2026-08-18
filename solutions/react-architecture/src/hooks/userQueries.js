/** Pure client-side name filter — not mixed into fetch/cache lifecycle. */
export function filterUsers(list, query) {
  const needle = String(query || "")
    .trim()
    .toLowerCase();
  if (!needle) return list;
  return list.filter((u) => u.name.toLowerCase().includes(needle));
}

export function findSelectedUser(users, selectedUserId) {
  if (!selectedUserId) return null;
  return users.find((u) => u.id === selectedUserId) || null;
}
