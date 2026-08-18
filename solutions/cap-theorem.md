# Distributed Systems: CAP Theorem

## Part A — Tutorial: C, A, P in plain language

**Consistency (C)** — every successful read shows the latest successful write, or the read fails. Example: debit $50 from $100 on node A; a read on node B must return $50 (or error), never $100. In practice this means linearizable or quorum-read semantics for money, inventory reservations, and idempotency keys.

**Availability (A)** — every working node returns a successful response (no indefinite hang), even if slightly stale. Example: EU cache still returns “Blue Mug” while US renamed it and the link is slow. Availability does not mean “always correct”; it means clients get an answer they can act on.

**Partition tolerance (P)** — the system keeps operating when the network splits the cluster. Example: `us-east` ↔ `eu-west` link drops; each side follows CP or AP policy instead of freezing globally. Real WAN links fail; ignoring P is not an option for geo-distributed systems.

## Part B — When the choice matters

Outside a partition, many systems can look both consistent and available. The forced **CP vs AP** choice appears **during a partition**. Real networks eventually partition (misconfigured routes, AZ outages, cable cuts), so distributed designs must pick what to sacrifice when they split.

Note on “CA”: a single-node database with no cross-node network is not a distributed CAP claim. Once you replicate across a network that can split, “CA forever” is not a realistic distributed label — you choose CP or AP under partition. Teaching “pick two of three” without the partition qualifier misleads teams into debating logos instead of operation behavior.

## Part C — Classification of three real systems

### PostgreSQL (primary + synchronous replica) — CP-leaning under partition

Writes wait for the sync replica. If the replica is partitioned away, **writes fail or block** rather than diverge. Availability dips so both sides do not accept conflicting balances. Prefer this for ledgers and inventory reservations. Operators should document: “during split-brain, checkout returns 503 until quorum returns.”

### Redis (typical cache / async replica) — AP-leaning for cache reads

Apps usually keep serving from a reachable replica/local cache if the primary is split away. Reads may be **stale**; availability wins. (Redis Cluster with majority rules can behave more CP for slots — classify by *your* deployment mode, not the product name alone.)

### Amazon DynamoDB — AP by default for eventual reads; CP-style for strong/transactional paths

Default eventually consistent reads keep answering during splits and converge later (**AP**). Strongly consistent reads and transactions may **error instead of guessing** under failure (**CP-style** for that operation). Use strong/transactional paths for payments; eventual reads for public catalog browse. The same storage engine can be both depending on the API call — CAP is per **operation**, not per logo on the slide.

## Part D — ADR: inventory reservation

**Status:** Accepted  
**Context:** Multi-region inventory once used AP counters like a social feed. During a partition two regions each decremented “last unit” and we oversold SKUs — reconciliation could not un-ship boxes.  
**Decision:** CP quorum/consensus for checkout reservation; AP cache for catalog browse.  
**Rejected:** AP everywhere with “fix in reconciliation.”  
**Consequences:** During rare partitions checkout may return “try again”; we never silently oversell. Catalog may be briefly stale. Per-operation CAP beats a global “the DB is AP/CP” slogan.

## Operator checklist

- Mark each API **correctness-critical** (reserve, pay, ledger) vs **experience-critical** (browse, recommendations).
- Document partition behavior in the runbook (`POST /reserve` → 503 on lost quorum; do not retry blindly without idempotency key).
- Chaos-test partitions quarterly; slides without splits are fiction.
- When marketing says “highly available,” ask: **available for reads, writes, or both?** Under what failure mode?

## Closing takeaway

CAP is not a personality quiz for databases. It is a reminder that when the network breaks you must choose between **refusing answers** (CP) and **answering with possible staleness** (AP). Good architecture names that choice per feature, tests it, and writes the failure mode down before Black Friday — not after the postmortem.
