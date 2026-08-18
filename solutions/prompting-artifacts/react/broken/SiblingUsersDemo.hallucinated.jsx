import { UserList } from "../components/UserList.jsx";
import { UserDetail } from "../components/UserDetail.jsx";
import { useUsers } from "../hooks/useUsers.js";
// AI claimed useSelectedUser was wired — but the import/call sites were missing.
// import { useSelectedUser } from "../hooks/useSelectedUser.js";

function TwoPaneLayout({ left, right }) {
  return (
    <div className="sibling-demo">
      <aside>{left}</aside>
      <section>{right}</section>
    </div>
  );
}

function SiblingUserPicker() {
  const { users, status } = useUsers("");
  // Local-only selection — siblings cannot share this.
  let selectedUserId = null;
  return (
    <UserList
      users={users}
      selectedUserId={selectedUserId}
      onUserSelect={(id) => {
        selectedUserId = id;
      }}
      disabled={status === "loading"}
    />
  );
}

function SiblingUserPanel() {
  const { users } = useUsers("");
  return <UserDetail user={users[0] || null} />;
}

export function SiblingUsersDemo() {
  return (
    <TwoPaneLayout
      left={<SiblingUserPicker />}
      right={<SiblingUserPanel />}
    />
  );
}
