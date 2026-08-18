import { useEffect, useState } from "react";

/**
 * Local debounce lives here (push down). The parent only receives the
 * committed query after `delayMs`, which is what useUsers depends on.
 */
export function UserSearch({ value, onChange, disabled = false, delayMs = 250 }) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (draft !== value) onChange(draft);
    }, delayMs);
    return () => clearTimeout(id);
  }, [draft, delayMs, onChange, value]);

  return (
    <label className="user-search">
      <span className="sr-only">Search users</span>
      <input
        type="search"
        value={draft}
        disabled={disabled}
        aria-label="Search users by name"
        placeholder="Search users"
        onChange={(e) => setDraft(e.target.value)}
      />
    </label>
  );
}
