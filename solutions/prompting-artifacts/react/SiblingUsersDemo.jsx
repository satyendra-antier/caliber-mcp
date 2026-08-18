import { UserList } from "./components/UserList.jsx";
import { UserDetail } from "./components/UserDetail.jsx";
import { useSelectedUser } from "./hooks/useSelectedUser.js";
import { useUsers } from "./hooks/useUsers.js";

/** Layout-only shell — deliberately not a selection owner. */
function TwoPaneLayout({ left, right }) {
  return (
    <div className="sibling-demo">
      <aside>{left}</aside>
      <section>{right}</section>
    </div>
  );
}

function SiblingUserPicker() {
  const { users, status, error, refetch } = useUsers("");
  const { selectedUserId, setSelectedUserId } = useSelectedUser();

  if (status === "error") {
    return (
      <div role="alert">
        <p>Failed to load users: {error?.message || "unknown error"}</p>
        <button type="button" onClick={refetch}>Retry</button>
      </div>
    );
  }

  return (
    <UserList
      users={users}
      selectedUserId={selectedUserId}
      onUserSelect={setSelectedUserId}
      disabled={status === "loading"}
    />
  );
}

function SiblingUserPanel() {
  const { users, status, error, refetch } = useUsers("");
  const { selectedUserId } = useSelectedUser();

  if (status === "error") {
    return (
      <div role="alert">
        <p>Failed to load users: {error?.message || "unknown error"}</p>
        <button type="button" onClick={refetch}>Retry</button>
      </div>
    );
  }

  if (!selectedUserId) {
    return <p className="muted">Select a user to see details.</p>;
  }

  const user = users.find((u) => u.id === selectedUserId);
  if (status === "success" && !user) {
    return <p role="status">Selected user is no longer in the list.</p>;
  }

  return <UserDetail user={user || null} />;
}

/**
 * Sibling trees share selectedUserId via module store + useSyncExternalStore.
 * Each side still calls useUsers independently (lab simplification); production
 * would share one query cache to avoid duplicate fetches.
 */
export function SiblingUsersDemo() {
  return (
    <TwoPaneLayout
      left={<SiblingUserPicker />}
      right={<SiblingUserPanel />}
    />
  );
}
