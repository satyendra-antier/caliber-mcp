-- Project management SaaS — shared-schema multi-tenant Postgres.
-- Isolation: organisation_id on every tenant row + composite FKs + RLS.
-- Not executed against a live cluster in this submit.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE organisations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  slug        text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slug)
);

-- Global identity. A user may belong to many orgs; no organisation_id here.
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  email_norm    text NOT NULL,
  display_name  text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email_norm),
  CHECK (email_norm = lower(email)),
  CHECK (email_norm = lower(email_norm))
);

CREATE TABLE organisation_members (
  organisation_id uuid NOT NULL REFERENCES organisations (id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role            text NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'guest')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organisation_id, user_id)
);

CREATE TABLE teams (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations (id) ON DELETE CASCADE,
  name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, id),
  UNIQUE (organisation_id, name)
);

CREATE TABLE team_members (
  organisation_id uuid NOT NULL,
  team_id         uuid NOT NULL,
  user_id         uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organisation_id, team_id, user_id),
  FOREIGN KEY (organisation_id, team_id)
    REFERENCES teams (organisation_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organisation_id, user_id)
    REFERENCES organisation_members (organisation_id, user_id) ON DELETE CASCADE
);

CREATE TABLE projects (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations (id) ON DELETE CASCADE,
  team_id         uuid,
  name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  key             text NOT NULL CHECK (key ~ '^[A-Z]{2,6}$'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, id),
  UNIQUE (organisation_id, key),
  FOREIGN KEY (organisation_id, team_id)
    REFERENCES teams (organisation_id, id) ON DELETE SET NULL
);

CREATE TABLE tasks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations (id) ON DELETE CASCADE,
  project_id      uuid NOT NULL,
  assignee_id     uuid,
  title           text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description     text,
  status          text NOT NULL DEFAULT 'backlog'
                  CHECK (status IN ('backlog', 'unstarted', 'started', 'completed', 'canceled')),
  priority        text NOT NULL DEFAULT 'medium'
                  CHECK (priority IN ('urgent', 'high', 'medium', 'low')),
  due_at          timestamptz,
  -- Deliberate denorm: board list avoids COUNT(*) comments per card.
  comment_count   integer NOT NULL DEFAULT 0 CHECK (comment_count >= 0),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, id),
  FOREIGN KEY (organisation_id, project_id)
    REFERENCES projects (organisation_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organisation_id, assignee_id)
    REFERENCES organisation_members (organisation_id, user_id) ON DELETE SET NULL
);

CREATE TABLE labels (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations (id) ON DELETE CASCADE,
  name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  color           text NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, id),
  UNIQUE (organisation_id, name)
);

CREATE TABLE task_labels (
  organisation_id uuid NOT NULL,
  task_id         uuid NOT NULL,
  label_id        uuid NOT NULL,
  PRIMARY KEY (organisation_id, task_id, label_id),
  FOREIGN KEY (organisation_id, task_id)
    REFERENCES tasks (organisation_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organisation_id, label_id)
    REFERENCES labels (organisation_id, id) ON DELETE CASCADE
);

CREATE TABLE comments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations (id) ON DELETE CASCADE,
  task_id         uuid NOT NULL,
  author_id       uuid NOT NULL,
  body            text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, id),
  FOREIGN KEY (organisation_id, task_id)
    REFERENCES tasks (organisation_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organisation_id, author_id)
    REFERENCES organisation_members (organisation_id, user_id) ON DELETE RESTRICT
);

-- Query-justified indexes (organisation_id leading for tenant isolation + access path)
CREATE INDEX idx_tasks_board
  ON tasks (organisation_id, project_id, status, created_at DESC);

CREATE INDEX idx_tasks_assignee_due
  ON tasks (organisation_id, assignee_id, due_at)
  WHERE assignee_id IS NOT NULL AND status NOT IN ('completed', 'canceled');

CREATE INDEX idx_comments_task_created
  ON comments (organisation_id, task_id, created_at);

CREATE INDEX idx_members_user
  ON organisation_members (user_id);

CREATE INDEX idx_projects_org_team
  ON projects (organisation_id, team_id)
  WHERE team_id IS NOT NULL;

-- RLS: session must set app.organisation_id. Defense in depth, not a substitute for composite FKs.
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE labels ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_labels ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisation_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON tasks
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);

-- Same USING expression is applied to the other tenant tables in production migrations
-- (omitted duplicates here only where Postgres requires one policy per table — see schema.sql policies below).

CREATE POLICY tenant_isolation_teams ON teams
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);
CREATE POLICY tenant_isolation_team_members ON team_members
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);
CREATE POLICY tenant_isolation_projects ON projects
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);
CREATE POLICY tenant_isolation_labels ON labels
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);
CREATE POLICY tenant_isolation_task_labels ON task_labels
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);
CREATE POLICY tenant_isolation_comments ON comments
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);
CREATE POLICY tenant_isolation_members ON organisation_members
  USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);

CREATE OR REPLACE FUNCTION bump_task_comment_count() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE tasks SET comment_count = comment_count + 1, updated_at = now()
      WHERE organisation_id = NEW.organisation_id AND id = NEW.task_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE tasks SET comment_count = comment_count - 1, updated_at = now()
      WHERE organisation_id = OLD.organisation_id AND id = OLD.task_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_comments_count
  AFTER INSERT OR DELETE ON comments
  FOR EACH ROW EXECUTE FUNCTION bump_task_comment_count();
