"use strict";

const socketsByUser = new Map();

function addSocket(userId, ws) {
  if (!socketsByUser.has(userId)) socketsByUser.set(userId, new Set());
  socketsByUser.get(userId).add(ws);
}

function removeSocket(userId, ws) {
  const set = socketsByUser.get(userId);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) socketsByUser.delete(userId);
}

function sendLocal(userId, payload) {
  const set = socketsByUser.get(userId);
  if (!set) return 0;
  let sent = 0;
  const raw = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1) {
      ws.send(raw);
      sent += 1;
    }
  }
  return sent;
}

function drainPushes(engine) {
  while (engine.pushes.length > 0) {
    const event = engine.pushes.shift();
    sendLocal(event.userId, { type: event.type, ...event.payload, payload: event.payload });
  }
}

module.exports = {
  addSocket,
  removeSocket,
  sendLocal,
  drainPushes,
  socketsByUser,
};
