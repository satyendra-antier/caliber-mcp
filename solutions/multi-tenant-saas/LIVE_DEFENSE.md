# Follow-ups — multi-tenant schema

## Q1 — why not org_id on users?

Users are global logins. Membership is `organisation_members`. Org_id on users blocks one person in two orgs or duplicates the row.

## Q2 — why composite FKs not just RLS?

RLS is session-dependent and bypassable by table owners. `REFERENCES projects(id)` lets a task in A point at a project in B if the app forgets the org filter. Composite `(organisation_id, project_id) → projects(organisation_id, id)` makes that insert fail.

## Q3 — comment_count vs COUNT(*)

Board of N cards: N aggregates or one denorm column. Trigger increments/decrements. Source of truth remains `comments`. If the trigger is wrong, CHECK >= 0 and a periodic reconcile.

## Isolation recap

RLS `app.organisation_id` from membership, not a client header. App helper requires org as `$1`.
