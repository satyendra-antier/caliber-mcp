"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createEngine } = require("../engine");
const scale = require("../scale");

function ids(prefix, n) {
  return Array.from({ length: n }, (_, i) => `${prefix}${i}`);
}

describe("scale estimation (requirement 1)", () => {
  it("peak is the given 100k notifications/sec", () => {
    assert.equal(scale.PEAK_NOTIFICATIONS_PER_SEC, 100_000);
    assert.equal(scale.USERS, 50_000_000);
    assert.equal(scale.RETENTION_DAYS, 90);
  });

  it("a 10M-follower write fan-out cannot meet the 5s SLO at peak capacity", () => {
    assert.ok(scale.CELEBRITY_WRITE_FANOUT_SECONDS > 5);
    assert.equal(scale.CELEBRITY_WRITE_FANOUT_SECONDS, 100);
  });

  it("90-day storage is derived from 4h peak + 20h at 0.2× peak, not a guessed per-user rate", () => {
    assert.equal(scale.DAILY_INBOX_ROWS, 2_880_000_000);
    assert.equal(scale.RAW_90D_BYTES, 103_680_000_000_000);
    assert.equal(scale.CELEBRITY_WS_SENDS_PER_POD, 10_000);
  });
});

describe("hybrid fan-out (requirements 2–3)", () => {
  it("regular authors fan-out on write: one inbox row per follower", () => {
    const engine = createEngine({ celebrityThreshold: 100, batchSize: 50 });
    const followers = ids("u", 80);
    const pub = engine.publishPost({
      authorId: "alice",
      postId: "p1",
      followerIds: followers,
      body: { text: "hi" },
    });
    assert.equal(pub.path, "fanout_on_write");
    engine.processAllBatches();
    assert.equal(engine.metrics.inboxWrites, 80);
    assert.equal(engine.metrics.outboxWrites, 0);
    assert.equal(engine.getUnread("u0"), 1);
    assert.equal(engine.inboxFor("u0").items.length, 1);
  });

  it("celebrities fan-out on read: one outbox write, zero inbox rows", () => {
    const engine = createEngine({ celebrityThreshold: 100, batchSize: 50 });
    const followers = ids("u", 250);
    const pub = engine.publishPost({
      authorId: "star",
      postId: "celeb1",
      followerIds: followers,
      body: { text: "tour" },
    });
    assert.equal(pub.path, "fanout_on_read");
    assert.equal(pub.writes, 1);
    engine.processAllBatches();
    assert.equal(engine.metrics.inboxWrites, 0);
    assert.equal(engine.metrics.outboxWrites, 1);
    assert.equal(engine.celebrityOutbox.size, 1);
    for (let i = 0; i < 40; i++) {
      engine.publishPost({
        authorId: `other${i}`,
        postId: `noise${i}`,
        followerIds: ids("z", 120),
      });
    }
    const inbox = engine.inboxFor("u3", { following: ["star"] });
    assert.equal(inbox.items.length, 1);
    assert.equal(inbox.items[0].path, "read");
    assert.equal(inbox.unreadCount, 1);
    assert.equal(engine.metrics.celebrityPostsScanned, 1);
  });

  it("online celebrity followers get a live push without 10M DB writes", () => {
    const engine = createEngine({ celebrityThreshold: 5 });
    engine.setOnline("u0");
    engine.setOnline("u1");
    engine.publishPost({
      authorId: "star",
      postId: "live1",
      followerIds: ["u0", "u1", "u2", "u3", "u4", "u5"],
    });
    assert.equal(engine.metrics.inboxWrites, 0);
    assert.equal(engine.pushes.filter((p) => p.type === "celebrity_post").length, 2);
  });
});

describe("unread count without COUNT(*) (requirement 4)", () => {
  it("page load reads a denormalized counter that open() decrements", () => {
    const engine = createEngine({ celebrityThreshold: 1000, batchSize: 10 });
    engine.publishPost({
      authorId: "alice",
      postId: "p2",
      followerIds: ["bob"],
    });
    engine.processAllBatches();
    assert.equal(engine.getUnread("bob"), 1);
    engine.open("bob", "p2");
    assert.equal(engine.getUnread("bob"), 0);
    assert.equal(engine.inboxFor("bob").unreadCount, 0);
  });
});

describe("duplicate delivery (requirement 5)", () => {
  it("unique (recipient, event_id) makes worker retry a no-op", () => {
    const engine = createEngine({ celebrityThreshold: 1000, batchSize: 10 });
    engine.publishPost({
      authorId: "alice",
      postId: "dup",
      followerIds: ["bob"],
    });
    engine.processAllBatches();
    const again = engine.publishPost({
      authorId: "alice",
      postId: "dup",
      followerIds: ["bob"],
    });
    assert.equal(again.status, "duplicate_post");
    engine.processAllBatches();
    assert.equal(engine.metrics.inboxWrites, 1);
    assert.equal(engine.getUnread("bob"), 1);
  });

  it("re-insert of the same inbox key does not bump unread", () => {
    const engine = createEngine({ celebrityThreshold: 1000, batchSize: 1 });
    engine.publishPost({
      authorId: "alice",
      postId: "p3",
      followerIds: ["bob"],
    });
    engine.processAllBatches();
    const keyCount = engine.inbox.size;
    engine.pendingBatches.push({
      postId: "p3",
      authorId: "alice",
      body: {},
      recipients: ["bob"],
      processed: false,
    });
    engine.processAllBatches();
    assert.equal(engine.metrics.duplicateInserts, 1);
    assert.equal(engine.inbox.size, keyCount);
    assert.equal(engine.getUnread("bob"), 1);
  });
});

describe("retraction (requirement 6)", () => {
  it("mid-fan-out: remaining batches skip after the retract flag; opened rows stay", () => {
    const engine = createEngine({ celebrityThreshold: 10_000, batchSize: 50 });
    const followers = ids("f", 200);
    engine.publishPost({
      authorId: "alice",
      postId: "flash",
      followerIds: followers,
    });

    engine.processNextBatch();
    engine.processNextBatch();
    assert.equal(engine.metrics.inboxWrites, 100);

    engine.open("f0", "flash");
    assert.ok(engine.inbox.get("f0:post:flash").openedAt);

    const mid = engine.retract("flash");
    assert.equal(mid.path, "write_unopened_hide");
    assert.equal(mid.keptOpened, 1);
    assert.equal(mid.hidden, 99);

    const rest = engine.processAllBatches();
    assert.ok(rest.every((r) => r.reason === "retracted_mid_fanout"));
    assert.equal(engine.metrics.skippedRetracted, 100);
    assert.equal(engine.metrics.inboxWrites, 100);

    const opened = engine.inboxFor("f0");
    assert.equal(opened.items.length, 1);
    assert.equal(opened.items[0].openedAt != null, true);

    const unopened = engine.inboxFor("f1");
    assert.equal(unopened.items.length, 0);

    const neverWritten = engine.inboxFor("f150");
    assert.equal(neverWritten.items.length, 0);
  });

  it("celebrity retract is one tombstone write, not a second 10M fan-out", () => {
    const engine = createEngine({ celebrityThreshold: 50, batchSize: 25 });
    const followers = ids("c", 120);
    engine.publishPost({
      authorId: "star",
      postId: "oops",
      followerIds: followers,
      body: { text: "wrong take" },
    });
    assert.equal(engine.metrics.outboxWrites, 1);
    assert.equal(engine.metrics.inboxWrites, 0);

    engine.open("c0", "oops");
    const beforeInbox = engine.metrics.inboxWrites;
    const result = engine.retract("oops");
    assert.equal(result.path, "celebrity_tombstone");
    assert.equal(result.extraWrites, 1);
    assert.equal(engine.metrics.outboxWrites, 2);
    assert.equal(engine.metrics.inboxWrites, beforeInbox);

    const opened = engine.inboxFor("c0", { following: ["star"] });
    assert.equal(opened.items.length, 1);
    assert.equal(opened.items[0].path, "read_materialized");

    const unopened = engine.inboxFor("c1", { following: ["star"] });
    assert.equal(unopened.items.length, 0);
  });

  it("offline users catch up from durable inbox after reconnect", () => {
    const engine = createEngine({ celebrityThreshold: 1000, batchSize: 10 });
    engine.publishPost({
      authorId: "alice",
      postId: "while-away",
      followerIds: ["bob"],
    });
    engine.processAllBatches();
    assert.equal(engine.pushes.length, 0);
    engine.setOnline("bob");
    const catchup = engine.inboxFor("bob");
    assert.equal(catchup.items.length, 1);
    assert.equal(catchup.unreadCount, 1);
  });
});
