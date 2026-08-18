import { UserList } from "../components/UserList.jsx";
import { UserDetail } from "../components/UserDetail.jsx";
import { UsersLoadState } from "../components/UsersLoadState.jsx";
import { findSelectedUser } from "../hooks/userQueries.js";
import { useSelectedUser } from "../hooks/useSelectedUser.js";
import { useUsers } from "../hooks/useUsers.js";

/**
 * Two sibling trees share selectedUserId WITHOUT lifting into a common React
 * parent. LayoutChrome is not a state owner. Both leaves call useUsers("") —
 * the module store dedupes the fetch.
 */
function LayoutChrome({ left, right }) {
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

  return (
    <UsersLoadState status={status} error={error} onRetry={refetch}>
      <UserList
        users={users}
        selectedUserId={selectedUserId}
        onUserSelect={setSelectedUserId}
        disabled={status === "loading"}
      />
    </UsersLoadState>
  );
}

function SiblingUserPanel() {
  const { users, status, error, refetch } = useUsers("");
  const { selectedUserId } = useSelectedUser();

  const user = findSelectedUser(users, selectedUserId);

  return (
    <UsersLoadState status={status} error={error} onRetry={refetch}>
      {!selectedUserId ? (
        <p className="muted">Select a user to see details.</p>
      ) : status === "success" && !user ? (
        <p role="status">Selected user is no longer in the list.</p>
      ) : (
        <UserDetail user={user} />
      )}
    </UsersLoadState>
  );
}

export function SiblingUsersDemo() {
  return (
    <LayoutChrome left={<SiblingUserPicker />} right={<SiblingUserPanel />} />
  );
}
