# Live defense — notification system

Type these; do not paste. They match `NOTES.md` and `src/engine.js`.

## Fan-out
Regular (<10k followers): fan-out on write, inbox row per follower. Celebrity: one `celebrity_outbox` row, merge on inbox pull, live push only to connected sockets.

## Unread
Redis/int `unread:{userId}`. INCR on real insert, DECR on open or hide. Page load GETs the integer. Not `COUNT(*)`.

## Duplicates
UNIQUE `(recipient_id, event_id)`. Kafka at-least-once retry is a no-op.

## Mid-fan-out retract
Set `retract:{postId}` first. Workers skip remaining inserts. Unopened rows hide; opened stay. Celebrity: tombstone the one outbox row (+1 write), not a second 10M fan-out.

## 5s SLO
10M write fan-out at 100k/s is 100s. Celebrity cannot use that path.

## 90-day storage
~25 inbox rows/user/day × 50M × 90 × 400 B ≈ 45 TB raw (~90–135 TB replicated). Celebrity posts are not copied per follower.
