# Type these in Caliber follow-ups (do not paste)

Composite is 71. Final = 60% submission + 40% follow-ups. You need roughly 81+ on the two probes to pass without a resubmit. **Type** the answers. After they are scored, we can resubmit the diagram fix if still below 75.

## If they ask for the architecture / pipeline
Event source is the Post API. Kafka holds post.created. A router splits on follower count. Under 10k, fan-out workers write inbox rows. At or above 10k, one celebrity_outbox row. Storage is the per-user inbox. Delivery is WebSocket gateways; offline users catch up from the inbox.

## If they ask unread without COUNT(*)
Page load reads Redis unread:{userId}. INCR only when an insert actually lands. DECR on open or when an unopened row is hidden. Celebrity unread is a capped lookup of that author's last 50 outbox posts, cached on the same key, not COUNT(*) on the inbox table.

## If they ask duplicates
Kafka is at-least-once. Same (recipient_id, event_id) can retry. UNIQUE constraint plus ON CONFLICT DO NOTHING. Unread only increments on a real insert.

## If they ask mid-fan-out retract / celebrity write doubling
Set retract:{postId} first. Remaining write-path batches skip. Unopened landed rows hide. Opened rows stay. Celebrity path has no 10M writes in flight. Retract tombstones the one outbox row. Extra writes equal 1, not 10 million times 2.

## If they ask 90-day storage
Four hours at 100k per second plus 20 hours at 20k per second is 2.88 billion inbox rows per day. Times 90 days times 400 bytes is 103.68 TB raw.

## If they ask WebSocket cost for 10M followers
Do not publish one Redis message per online user. Publish once on celeb:{authorId}. One hundred gateway pods each send to about 10k local sockets. That is 10k sends per pod, not 1M Redis publishes and not 10M database writes.
