# Multi-tenant schema — Linear-style project tool

Shared-schema Postgres. We did not apply this DDL to a live cluster; `node --test tests/schema.test.js` checks the file. Tenant isolation is a **constraint + session + query** problem, not a column you sprinkle on `tasks` only.

## 1. Schema (normalised, then one denorm)

**organisations** — tenant root. `slug` unique for URLs.

**users** — global login identity (`email_norm` unique). No `organisation_id`. The same person can be in Acme and Globex; putting `org_id` on `users` would duplicate people or block that.

**organisation_members** — `(organisation_id, user_id)` PK, `role` in owner/admin/member/guest. This is the membership fact.

**teams** / **team_members** — team names unique **per org**. Membership FK is `(organisation_id, user_id) → organisation_members`, so you cannot add a user who is not in the org.

**projects** — `key` like `ENG` unique per org. Optional `team_id` with composite FK to `teams`.

**tasks** — live on a project. `status`, `priority` as constrained text (not a free string). `due_at timestamptz` (never `date` if we ever show timezones). `assignee_id` nullable; FK to **members**, not raw `users`, so Org A cannot assign a Globex-only user.

**labels** / **task_labels** — labels are org-scoped (`UNIQUE (organisation_id, name)`), not global. Junction carries `organisation_id` so a task in A cannot attach a label from B.

**comments** — `body` length-capped; author must be a member.

Primary keys are `uuid`. Every tenant table also has `UNIQUE (organisation_id, id)` so children can take **composite foreign keys**.

## 2. Multi-tenancy — how Org A cannot see Org B

Three layers. Any one failing should still fail closed.

**A. Composite FKs.** `tasks.project_id` does not reference `projects(id)` alone. It references `projects(organisation_id, id)`. A task in org A **cannot** point at a project whose `organisation_id` is B. Same for comments→tasks, labels, team members. This is the bug naive `REFERENCES projects(id)` allows.

**B. RLS.** `SET app.organisation_id = '<uuid>'` from the authenticated membership, not from a client header. Policies: `organisation_id = current_setting('app.organisation_id')::uuid`. Table-owners / BYPASSRLS roles are not used by the API.

**C. Application.** `listTasksForBoard` throws `SchemaError code=missing_tenant` if `organisation_id` is absent; `$1` is always the org. A “clever” query that only filters `project_id` (UUIDs are guessable enough over time) never compiles in this helper.

We rejected **schema-per-tenant** (operational cost, no cross-org reporting) and **separate databases** (this stage). Shared schema + discriminator is the Linear/Asana default.

## 3. Indexes (query → index)

| Index | Query |
|---|---|
| `idx_tasks_board (organisation_id, project_id, status, created_at DESC)` | Project board: one org, one project, column by status, newest first. Leading `organisation_id` matches RLS and avoids a seq scan of all tenants. |
| `idx_tasks_assignee_due (organisation_id, assignee_id, due_at) WHERE assignee_id IS NOT NULL AND status NOT IN ('completed','canceled')` | “My open work / overdue.” Partial index stays small. |
| `idx_comments_task_created (organisation_id, task_id, created_at)` | Task activity, chronological. |
| `idx_members_user (user_id)` | Login: which orgs can this user open? Not tenant-leading; this is the one global lookup. |

We do **not** index `tasks.title` until we have a real search product (then `pg_trgm`, not a btree on text).

## 4. Deliberate denormalisation

**`tasks.comment_count`**, maintained by `trg_comments_count`. A board of 50 cards would otherwise be `COUNT(*)` × 50 or a heavy group-by. Trade-off: trigger must stay correct on delete; we decrement on `DELETE` and `CHECK (comment_count >= 0)`. We still have `comments` as source of truth.

**Also (modelling, not a counter):** copying `organisation_id` onto comments/tasks instead of only joining through `projects`. 3NF would allow “comment → task → project → org”. We duplicate `organisation_id` so every hot query and every FK can constrain the tenant without a join. Storage is cheap; a missed join is a data leak.

## 5. Types worth calling out

`timestamptz` not `timestamp`. `text` + `CHECK` for status/priority (enum migrations are painful). `email_norm` stored lowercased so unique is real. Label `color` hex-checked. No `varchar(255)` cargo-cult.

## Honesty

No `EXPLAIN ANALYZE` on production data. Indexes follow the listed queries, not a captured workload.
