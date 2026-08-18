import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeUser, normalizeUsers } from "../src/domain/user.js";
import { classifyFetchError } from "../src/hooks/classifyFetchError.js";
import { filterUsers, findSelectedUser } from "../src/hooks/userQueries.js";
import {
  getUsersStore,
  resetUsersStoresForTests,
  usersStoreCountForTests,
} from "../src/hooks/usersStore.js";

describe("normalizeUser", () => {
  it("drops missing / undefined ids instead of String(undefined)", () => {
    assert.equal(normalizeUser({ name: "Ada" }), null);
    assert.equal(normalizeUser({ id: undefined, name: "Ada" }), null);
    assert.equal(normalizeUser({ id: null, name: "Ada" }), null);
    assert.equal(normalizeUser({ id: "", name: "Ada" }), null);
    assert.equal(normalizeUser({ id: "undefined", name: "Ada" }), null);
  });

  it("keeps a real id", () => {
    assert.deepEqual(normalizeUser({ id: 7, name: "Ada", email: "a@x" }), {
      id: "7",
      name: "Ada",
      email: "a@x",
    });
  });

  it("dedupes ids in lists", () => {
    const list = normalizeUsers([
      { id: "1", name: "A" },
      { id: "1", name: "A-dup" },
      { id: "2", name: "B" },
    ]);
    assert.equal(list.length, 2);
    assert.equal(list[0].id, "1");
  });
});

describe("classifyFetchError", () => {
  it("does not treat a generic TypeError as network", () => {
    const err = new TypeError("Cannot read properties of undefined");
    const classified = classifyFetchError(err);
    assert.equal(classified.kind, "unknown");
  });

  it("labels Failed to fetch as network", () => {
    const err = new TypeError("Failed to fetch");
    assert.equal(classifyFetchError(err).kind, "network");
  });

  it("returns null for AbortError so UI does not flash", () => {
    const err = new Error("aborted");
    err.name = "AbortError";
    assert.equal(classifyFetchError(err), null);
  });
});

describe("filterUsers / findSelectedUser", () => {
  it("filters by name case-insensitively and finds selection", () => {
    const list = [
      { id: "1", name: "Ada" },
      { id: "2", name: "Grace" },
    ];
    assert.equal(filterUsers(list, "ada").length, 1);
    assert.equal(findSelectedUser(list, "2").name, "Grace");
    assert.equal(findSelectedUser(list, "missing"), null);
  });
});

describe("users store lifecycle", () => {
  it("shares one in-flight fetch for two subscribers of the same query", async () => {
    resetUsersStoresForTests();
    let fetchCount = 0;
    globalThis.fetch = async (_url, { signal }) => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 20));
      if (signal?.aborted) {
        const e = new Error("aborted");
        e.name = "AbortError";
        throw e;
      }
      return {
        ok: true,
        json: async () => [{ id: "1", name: "Ada", email: "a@x" }],
      };
    };

    const store = getUsersStore("");
    const unsubA = store.subscribe(() => {});
    const unsubB = store.subscribe(() => {});
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(fetchCount, 1);
    unsubA();
    unsubB();
    resetUsersStoresForTests();
  });

  it("aborts in-flight work when the last subscriber unmounts", async () => {
    resetUsersStoresForTests();
    let aborted = false;
    globalThis.fetch = async (_url, { signal }) => {
      return await new Promise((resolve, reject) => {
        const t = setTimeout(() => {
          resolve({
            ok: true,
            json: async () => [{ id: "1", name: "Ada" }],
          });
        }, 200);
        signal.addEventListener("abort", () => {
          aborted = true;
          clearTimeout(t);
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    };

    const store = getUsersStore("ada");
    const unsub = store.subscribe(() => {});
    unsub();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(aborted, true);
    store.dispose();
    assert.equal(usersStoreCountForTests(), 0);
  });
});

