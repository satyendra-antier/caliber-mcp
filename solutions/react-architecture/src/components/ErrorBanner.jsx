export function ErrorBanner({ error, onRetry }) {
  if (!error) return null;

  const canRetry = error.kind === "network" || error.kind === "http" || error.kind === "parse";

  return (
    <div role="alert" className="error-banner">
      <p>
        <strong>{error.kind} error:</strong> {error.message}
        {error.status ? ` (HTTP ${error.status})` : null}
      </p>
      {canRetry && onRetry ? (
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}
