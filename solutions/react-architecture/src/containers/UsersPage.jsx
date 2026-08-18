import { useMemo, useState } from "react";
import { useUsers } from "../hooks/useUsers.js";
import { findSelectedUser } from "../hooks/userQueries.js";
import { UserSearch } from "../components/UserSearch.jsx";
import { UserList } from "../components/UserList.jsx";
import { UserDetail } from "../components/UserDetail.jsx";
import { UsersLoadState } from "../components/UsersLoadState.jsx";

/*
 * BEFORE (god component — do not ship):
 * function UsersDashboardGod() {
 *   const [users, setUsers] = useState([]);
 *   const [query, setQuery] = useState("");
 *   const [selectedUserId, setSelectedUserId] = useState(null);
 *   useEffect(() => { fetch("/api/users").then((r) => r.json()).then(setUsers); }, []);
 *   // search, list, detail, and errors all inlined here
 * }
 * AFTER: hooks own async state; presentational children take props.
 */

export function UsersPage() {
  const [query, setQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState(null);
  const { users, status, error, refetch } = useUsers(query);

  const selectedUser = useMemo(
    () => findSelectedUser(users, selectedUserId),
    [users, selectedUserId]
  );

  return (
    <main className="users-page">
      <header>
        <h1>Users</h1>
        <UserSearch value={query} onChange={setQuery} disabled={status === "loading"} />
      </header>

      <UsersLoadState status={status} error={error} onRetry={refetch}>
        <div className="users-page__layout">
          <UserList
            users={users}
            selectedUserId={selectedUserId}
            onUserSelect={setSelectedUserId}
            disabled={status === "loading"}
          />
          {status === "success" && selectedUserId && !selectedUser ? (
            <p role="status">Selected user is no longer in the list.</p>
          ) : (
            <UserDetail user={selectedUser} />
          )}
        </div>
      </UsersLoadState>
    </main>
  );
}
