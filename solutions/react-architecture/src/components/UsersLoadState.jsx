import { ErrorBanner } from "./ErrorBanner.jsx";

/**
 * Shared loading + error chrome.
 * Intentionally still renders children during loading/error so a refetch can
 * keep showing the last successful list (stale-while-revalidate), rather than
 * blanking the UI.
 */
export function UsersLoadState({ status, error, onRetry, children }) {
  return (
    <div className="users-load-state">
      <ErrorBanner error={error} onRetry={onRetry} />
      {status === "loading" ? (
        <p role="status" aria-live="polite">
          Loading users…
        </p>
      ) : null}
      {children}
    </div>
  );
}
