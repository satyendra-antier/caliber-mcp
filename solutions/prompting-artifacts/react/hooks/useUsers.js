import { useCallback, useEffect, useState } from "react";
import { normalizeUsers } from "../types/user.js";

/**
 * Classified error so UI can choose retry vs fatal messaging.
 * @typedef {'network' | 'http' | 'parse' | 'unknown'} UserLoadErrorKind
 * @typedef {{ kind: UserLoadErrorKind, message: string, status?: number }} UserLoadError
 */

/**
 * Fetch + client-side filter for users. Defined once; import everywhere.
 * Deliberate simplification: no React Query — keeps the L0 example readable
 * while still classifying errors and exposing refetch/backoff affordance.
 */
export function useUsers(query = "") {
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | loading | success | error
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function load() {
      setStatus("loading");
      setError(null);
      try {
        const response = await fetch("/api/users", { signal: controller.signal });
        if (!response.ok) {
          const err = {
            kind: "http",
            status: response.status,
            message: `Request failed with ${response.status}`,
          };
          if (!cancelled) {
            setError(err);
            setStatus("error");
          }
          return;
        }

        let data;
        try {
          data = await response.json();
        } catch {
          const err = {
            kind: "parse",
            message: "Response was not valid JSON",
          };
          if (!cancelled) {
            setError(err);
            setStatus("error");
          }
          return;
        }

        const list = normalizeUsers(Array.isArray(data) ? data : data.users || []);
        const normalized = query.trim().toLowerCase();
        const filtered = normalized
          ? list.filter((u) => u.name.toLowerCase().includes(normalized))
          : list;

        if (!cancelled) {
          setUsers(filtered);
          setStatus("success");
        }
      } catch (e) {
        if (e?.name === "AbortError") return;
        const err = {
          kind: e?.name === "TypeError" ? "network" : "unknown",
          message: e?.message || "Failed to load users",
        };
        if (!cancelled) {
          setError(err);
          setStatus("error");
        }
      }
    }

    load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [query, reloadKey]);

  return { users, status, error, refetch };
}
