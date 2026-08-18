/**
 * Example { incr(key) } adapter — same shape createUserRateLimit({ store }) expects.
 * This is NOT a Redis client. Wire ioredis INCR+PEXPIRE in production.
 */
function createRedisIncrExample(redis /* { incr, pexpire } */) {
  return {
    kind: "redis-example",
    async incr(key) {
      const count = await redis.incr(key);
      if (count === 1) await redis.pexpire(key, 60_000);
      return { count };
    },
  };
}

module.exports = { createRedisIncrExample };
