'use strict';

class SchemaError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SchemaError';
    this.code = code;
  }
}

const TENANT_TABLES = [
  'organisation_members',
  'teams',
  'team_members',
  'projects',
  'tasks',
  'labels',
  'task_labels',
  'comments',
];

const COMPOSITE_FKS = [
  { child: 'team_members', refs: 'teams (organisation_id, id)' },
  { child: 'team_members', refs: 'organisation_members (organisation_id, user_id)' },
  { child: 'projects', refs: 'teams (organisation_id, id)' },
  { child: 'tasks', refs: 'projects (organisation_id, id)' },
  { child: 'tasks', refs: 'organisation_members (organisation_id, user_id)' },
  { child: 'task_labels', refs: 'tasks (organisation_id, id)' },
  { child: 'task_labels', refs: 'labels (organisation_id, id)' },
  { child: 'comments', refs: 'tasks (organisation_id, id)' },
  { child: 'comments', refs: 'organisation_members (organisation_id, user_id)' },
];

const INDEXES = [
  {
    name: 'idx_tasks_board',
    query: 'SELECT * FROM tasks WHERE organisation_id = $org AND project_id = $p AND status = $s ORDER BY created_at DESC',
  },
  {
    name: 'idx_tasks_assignee_due',
    query: 'SELECT * FROM tasks WHERE organisation_id = $org AND assignee_id = $u AND status NOT IN (completed, canceled) ORDER BY due_at',
  },
  {
    name: 'idx_comments_task_created',
    query: 'SELECT * FROM comments WHERE organisation_id = $org AND task_id = $t ORDER BY created_at',
  },
  {
    name: 'idx_members_user',
    query: 'SELECT organisation_id, role FROM organisation_members WHERE user_id = $u',
  },
];

function requireTenant(organisationId) {
  if (!organisationId || typeof organisationId !== 'string') {
    throw new SchemaError('missing_tenant', 'organisation_id is required on every tenant query');
  }
  return organisationId;
}

function listTasksForBoard({ organisationId, projectId, status }) {
  requireTenant(organisationId);
  if (!projectId) {
    throw new SchemaError('missing_project', 'project_id is required for a board query');
  }
  return {
    text: 'SELECT id, title, status, priority, assignee_id, due_at, comment_count FROM tasks WHERE organisation_id = $1 AND project_id = $2 AND status = $3 ORDER BY created_at DESC',
    values: [organisationId, projectId, status],
  };
}

module.exports = {
  SchemaError,
  TENANT_TABLES,
  COMPOSITE_FKS,
  INDEXES,
  requireTenant,
  listTasksForBoard,
};
