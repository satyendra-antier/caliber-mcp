"use strict";

const { createEngine } = require("../src/engine");

const engine = createEngine({ celebrityThreshold: 5, batchSize: 2 });

console.log("--- regular post, partial fan-out, then retract ---");
engine.publishPost({
  authorId: "alice",
  postId: "p-regular",
  followerIds: ["b0", "b1", "b2", "b3"],
  body: { text: "hello" },
});
engine.processNextBatch();
console.log("after 1 batch inboxWrites", engine.metrics.inboxWrites);
engine.open("b0", "p-regular");
console.log("retract", engine.retract("p-regular"));
console.log("remaining batches", engine.processAllBatches());
console.log("opened b0", engine.inboxFor("b0").items.length, "unread", engine.getUnread("b0"));
console.log("unopened b1", engine.inboxFor("b1").items.length);

console.log("--- celebrity post then retract (1 extra write) ---");
engine.publishPost({
  authorId: "star",
  postId: "p-celeb",
  followerIds: ["c0", "c1", "c2", "c3", "c4", "c5"],
  body: { text: "tour" },
});
console.log("celebrity publish outboxWrites", engine.metrics.outboxWrites, "inboxWrites", engine.metrics.inboxWrites);
engine.open("c0", "p-celeb");
console.log("celebrity retract", engine.retract("p-celeb"));
console.log("opened c0", engine.inboxFor("c0", { following: ["star"] }).items.length);
console.log("unopened c1", engine.inboxFor("c1", { following: ["star"] }).items.length);
console.log("metrics", engine.metrics);
