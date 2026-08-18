# Real-time notification system (hybrid fan-out)

In-process model of event → queue → worker → storage → client, with a celebrity
path and retractable posts. The design memo is in `NOTES.md`.

## Run

```bash
cd solutions/realtime-notify
npm install
npm test
node scripts/demo.js
npm start   # HTTP + WebSocket on :3020
```

## HTTP

- `POST /posts` `{ authorId, postId, followerIds, body }`
- `POST /workers/drain` process queued fan-out batches
- `POST /posts/:id/retract`
- `POST /posts/:id/open` header `x-user-id`
- `GET /inbox?following=star` header `x-user-id` — unread count is a counter, not `COUNT(*)`
- `GET /ws?userId=bob&following=star` — catch-up on connect

Regular authors (`followerIds.length < 10_000`) enqueue per-follower inbox writes.
Celebrities write one outbox row. Retract sets a flag workers check before insert;
the celebrity path is a tombstone on that one row, not a second 10M fan-out.
