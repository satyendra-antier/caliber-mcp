"use strict";

const {
  CELEBRITY_THRESHOLD,
  FANOUT_BATCH,
} = require("./scale");

function eventIdFor(postId) {
  return `post:${postId}`;
}

function inboxKey(recipientId, postId) {
  return `${recipientId}:${eventIdFor(postId)}`;
}

/**
 * In-process model of the production pipeline:
 * event → queue (pendingBatches) → worker (processNextBatch) → inbox/outbox → client.
 *
 * Regular authors: fan-out on write (inbox row per follower).
 * Celebrities: fan-out on read (one outbox row; merge on inbox pull).
 * Retraction: Redis-style retract flag checked BEFORE each insert; celebrity
 * path is a tombstone on the single outbox row, not a second 10M write.
 */
function createEngine({
  now = () => Date.now(),
  celebrityThreshold = CELEBRITY_THRESHOLD,
  batchSize = FANOUT_BATCH,
} = {}) {
  const posts = new Map();
  const celebrityOutbox = new Map();
  const outboxByAuthor = new Map();
  const inbox = new Map();
  const inboxByUser = new Map();
  const unread = new Map();
  const retractFlags = new Map();
  const pendingBatches = [];
  const online = new Set();
  const pushes = [];
  const metrics = {
    inboxWrites: 0,
    outboxWrites: 0,
    skippedRetracted: 0,
    duplicateInserts: 0,
    retractWrites: 0,
    celebrityPostsScanned: 0,
  };

  function getUnread(userId) {
    return unread.get(userId) || 0;
  }

  function bumpUnread(userId, delta) {
    const next = Math.max(0, getUnread(userId) + delta);
    unread.set(userId, next);
    return next;
  }

  function setOnline(userId) {
    online.add(userId);
  }

  function setOffline(userId) {
    online.delete(userId);
  }

  function insertInbox({ recipientId, postId, authorId, body }) {
    const key = inboxKey(recipientId, postId);
    if (inbox.has(key)) {
      metrics.duplicateInserts += 1;
      return { inserted: false, duplicate: true };
    }
    const row = {
      id: metrics.inboxWrites + 1,
      recipientId,
      eventId: eventIdFor(postId),
      postId,
      authorId,
      body,
      createdAt: now(),
      openedAt: null,
      hidden: false,
      path: "write",
    };
    inbox.set(key, row);
    if (!inboxByUser.has(recipientId)) inboxByUser.set(recipientId, new Set());
    inboxByUser.get(recipientId).add(key);
    metrics.inboxWrites += 1;
    bumpUnread(recipientId, 1);
    if (online.has(recipientId)) {
      pushes.push({ userId: recipientId, type: "notification", payload: row });
    }
    return { inserted: true, row };
  }

  function publishPost({ authorId, postId, followerIds, body = {} }) {
    if (!authorId || !postId || !Array.isArray(followerIds)) {
      const err = new Error("authorId, postId, and followerIds[] are required");
      err.statusCode = 400;
      throw err;
    }
    if (posts.has(postId)) {
      return { status: "duplicate_post", postId, path: posts.get(postId).path };
    }

    const followerCount = followerIds.length;
    const celebrity = followerCount >= celebrityThreshold;
    const path = celebrity ? "fanout_on_read" : "fanout_on_write";
    posts.set(postId, {
      authorId,
      followerCount,
      path,
      retractedAt: null,
      createdAt: now(),
      followerIds: followerIds.slice(),
    });

    if (celebrity) {
      const out = {
        postId,
        authorId,
        body,
        retractedAt: null,
        createdAt: now(),
      };
      celebrityOutbox.set(postId, out);
      if (!outboxByAuthor.has(authorId)) outboxByAuthor.set(authorId, []);
      const recent = outboxByAuthor.get(authorId);
      recent.unshift(out);
      if (recent.length > 50) recent.pop();
      metrics.outboxWrites += 1;
      let onlinePushes = 0;
      for (const uid of followerIds) {
        if (!online.has(uid)) continue;
        pushes.push({
          userId: uid,
          type: "celebrity_post",
          payload: { postId, authorId, body },
        });
        onlinePushes += 1;
      }
      return { status: "queued", path, writes: 1, onlinePushes, followerCount };
    }

    let batches = 0;
    for (let i = 0; i < followerIds.length; i += batchSize) {
      pendingBatches.push({
        postId,
        authorId,
        body,
        recipients: followerIds.slice(i, i + batchSize),
        processed: false,
      });
      batches += 1;
    }
    return { status: "queued", path, batches, followerCount, writes: 0 };
  }

  function processNextBatch() {
    const batch = pendingBatches.find((b) => !b.processed);
    if (!batch) return null;
    batch.processed = true;

    if (retractFlags.has(batch.postId) || posts.get(batch.postId)?.retractedAt) {
      metrics.skippedRetracted += batch.recipients.length;
      return {
        skipped: batch.recipients.length,
        inserted: 0,
        reason: "retracted_mid_fanout",
        postId: batch.postId,
      };
    }

    let inserted = 0;
    for (const uid of batch.recipients) {
      const result = insertInbox({
        recipientId: uid,
        postId: batch.postId,
        authorId: batch.authorId,
        body: batch.body,
      });
      if (result.inserted) inserted += 1;
    }
    return { inserted, skipped: 0, postId: batch.postId };
  }

  function processAllBatches() {
    const results = [];
    while (pendingBatches.some((b) => !b.processed)) {
      results.push(processNextBatch());
    }
    return results;
  }

  function retract(postId) {
    const post = posts.get(postId);
    if (!post) return { status: "not_found" };
    if (post.retractedAt) return { status: "already_retracted", postId };

    const t = now();
    post.retractedAt = t;
    retractFlags.set(postId, t);
    metrics.retractWrites += 1;

    if (post.path === "fanout_on_read") {
      const out = celebrityOutbox.get(postId);
      if (out) out.retractedAt = t;
      metrics.outboxWrites += 1;
      let liveRetracts = 0;
      for (const uid of post.followerIds) {
        const existing = inbox.get(inboxKey(uid, postId));
        if (existing && existing.openedAt) continue;
        if (online.has(uid)) {
          pushes.push({ userId: uid, type: "retract", payload: { postId } });
          liveRetracts += 1;
        }
      }
      return {
        status: "retracted",
        path: "celebrity_tombstone",
        extraWrites: 1,
        inboxWrites: 0,
        liveRetracts,
      };
    }

    let hidden = 0;
    let keptOpened = 0;
    for (const row of inbox.values()) {
      if (row.postId !== postId) continue;
      if (row.openedAt) {
        keptOpened += 1;
        continue;
      }
      if (!row.hidden) {
        row.hidden = true;
        hidden += 1;
        bumpUnread(row.recipientId, -1);
        if (online.has(row.recipientId)) {
          pushes.push({
            userId: row.recipientId,
            type: "retract",
            payload: { postId },
          });
        }
      }
    }
    return {
      status: "retracted",
      path: "write_unopened_hide",
      hidden,
      keptOpened,
      extraWrites: hidden,
    };
  }

  function open(userId, postId) {
    const key = inboxKey(userId, postId);
    let row = inbox.get(key);

    if (!row) {
      const post = posts.get(postId);
      const out = celebrityOutbox.get(postId);
      if (!out || !post) return { status: "not_found" };
      if (out.retractedAt) return { status: "hidden" };
      row = {
        id: `mat:${userId}:${postId}`,
        recipientId: userId,
        eventId: eventIdFor(postId),
        postId,
        authorId: post.authorId,
        body: out.body,
        createdAt: out.createdAt,
        openedAt: now(),
        hidden: false,
        path: "read_materialized",
      };
      inbox.set(key, row);
      if (!inboxByUser.has(userId)) inboxByUser.set(userId, new Set());
      inboxByUser.get(userId).add(key);
      return { status: "opened", materialized: true, row };
    }

    if (row.hidden) return { status: "hidden" };
    if (!row.openedAt) {
      row.openedAt = now();
      bumpUnread(userId, -1);
    }
    return { status: "opened", materialized: false, row };
  }

  function inboxFor(userId, { following = [] } = {}) {
    metrics.celebrityPostsScanned = 0;
    const items = [];
    const keys = inboxByUser.get(userId) || new Set();
    for (const k of keys) {
      const row = inbox.get(k);
      if (!row || row.hidden) continue;
      items.push(row);
    }

    let celebrityUnopened = 0;
    for (const authorId of following) {
      const recent = outboxByAuthor.get(authorId) || [];
      for (const out of recent) {
        metrics.celebrityPostsScanned += 1;
        const existing = inbox.get(inboxKey(userId, out.postId));
        if (existing) continue;
        if (out.retractedAt) continue;
        celebrityUnopened += 1;
        items.push({
          virtual: true,
          id: `virt:${userId}:${out.postId}`,
          recipientId: userId,
          eventId: eventIdFor(out.postId),
          postId: out.postId,
          authorId: out.authorId,
          body: out.body,
          createdAt: out.createdAt,
          openedAt: null,
          path: "read",
        });
      }
    }

    items.sort((a, b) => a.createdAt - b.createdAt);
    return {
      items,
      unreadCount: getUnread(userId) + celebrityUnopened,
    };
  }

  return {
    publishPost,
    processNextBatch,
    processAllBatches,
    retract,
    open,
    inboxFor,
    getUnread,
    setOnline,
    setOffline,
    metrics,
    posts,
    celebrityOutbox,
    outboxByAuthor,
    retractFlags,
    pendingBatches,
    pushes,
    inbox,
    celebrityThreshold,
  };
}

module.exports = { createEngine, eventIdFor };
