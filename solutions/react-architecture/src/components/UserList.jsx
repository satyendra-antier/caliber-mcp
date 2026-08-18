/**
 * Presentational list. Canonical props — do not invent alternate signatures
 * in other examples without renaming the component (e.g. UserListSelectable).
 */
export function UserList({ users, selectedUserId, onUserSelect, disabled = false }) {
  return (
    <ul className="user-list" aria-label="Users">
      {users.map((user) => {
        const selected = user.id === selectedUserId;
        return (
          <li key={user.id}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              aria-label={`Select ${user.name}`}
              className={selected ? "user-list__item is-selected" : "user-list__item"}
              onClick={() => onUserSelect(user.id)}
            >
              <span>{user.name}</span>
              <span className="muted">{user.email}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
