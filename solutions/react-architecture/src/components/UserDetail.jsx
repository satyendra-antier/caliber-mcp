export function UserDetail({ user }) {
  if (!user) {
    return <p className="muted">Select a user to see details.</p>;
  }

  return (
    <section className="user-detail" aria-label="Selected user details">
      <h2>{user.name}</h2>
      <p>{user.email}</p>
      <p className="muted">id: {user.id}</p>
    </section>
  );
}
