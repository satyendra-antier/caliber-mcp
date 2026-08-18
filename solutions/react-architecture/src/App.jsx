import { UsersPage } from "./containers/UsersPage.jsx";
import { SiblingUsersDemo } from "./containers/SiblingUsersDemo.jsx";

/**
 * Entry composition used for the Caliber deliverable.
 * - UsersPage: default pattern (lift selection into the route container)
 * - SiblingUsersDemo: required pattern — siblings share selection via
 *   useSelectedUser with NO shared React parent owning that state
 */
export function App() {
  return (
    <>
      <UsersPage />
      <hr />
      <h2>Sibling share without a shared parent</h2>
      <SiblingUsersDemo />
    </>
  );
}
