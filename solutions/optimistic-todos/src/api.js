'use strict';

/** Default mock failure rate. Tests inject `random` so this is not flaky. */
const DEFAULT_FAIL_RATE = 0.3;

function createMockApi({
  failRate = DEFAULT_FAIL_RATE,
  random = Math.random,
  delayMs = 20,
  now = () => Date.now(),
} = {}) {
  let seq = 1;
  const rows = new Map();

  function sleep() {
    return new Promise((r) => setTimeout(r, delayMs));
  }

  async function gate() {
    await sleep();
    if (random() < failRate) {
      const err = new Error('server_rejected');
      err.code = 'server_rejected';
      throw err;
    }
  }

  return {
    failRate,
    async list() {
      return [...rows.values()].map((t) => ({ ...t }));
    },
    async add(title) {
      await gate();
      const todo = { id: `t${seq++}`, title, done: false, createdAt: now() };
      rows.set(todo.id, todo);
      return { ...todo };
    },
    async toggle(id) {
      await gate();
      const cur = rows.get(id);
      if (!cur) {
        const err = new Error('not_found');
        err.code = 'not_found';
        throw err;
      }
      cur.done = !cur.done;
      return { ...cur };
    },
    async remove(id) {
      await gate();
      if (!rows.has(id)) {
        const err = new Error('not_found');
        err.code = 'not_found';
        throw err;
      }
      rows.delete(id);
    },
    /** Test seam: seed server truth without going through gate. */
    seed(todo) {
      rows.set(todo.id, { ...todo });
    },
    dump() {
      return [...rows.values()].map((t) => ({ ...t }));
    },
  };
}

module.exports = { DEFAULT_FAIL_RATE, createMockApi };
