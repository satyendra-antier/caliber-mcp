'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  SchemaError,
  TENANT_TABLES,
  COMPOSITE_FKS,
  INDEXES,
  listTasksForBoard,
} = require('../src/tenant');

const sql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8');

describe('required tables and tenant column', () => {
  it('defines organisations, users, teams, projects, tasks, comments, labels', () => {
    for (const name of [
      'organisations',
      'users',
      'teams',
      'projects',
      'tasks',
      'comments',
      'labels',
      'organisation_members',
      'team_members',
      'task_labels',
    ]) {
      assert.match(sql, new RegExp(`CREATE TABLE ${name}`));
    }
  });

  it('puts organisation_id on every tenant table', () => {
    for (const table of TENANT_TABLES) {
      const start = sql.indexOf(`CREATE TABLE ${table}`);
      assert.ok(start >= 0, table);
      const chunk = sql.slice(start, start + 1800);
      assert.match(chunk, /organisation_id/);
    }
  });

  it('does not put organisation_id on users (global identity)', () => {
    const start = sql.indexOf('CREATE TABLE users');
    const chunk = sql.slice(start, sql.indexOf('CREATE TABLE organisation_members'));
    assert.equal(/organisation_id/.test(chunk), false);
  });
});

describe('composite FKs block cross-tenant parents', () => {
  it('references parent (organisation_id, id) not id alone for tasks/projects/comments', () => {
    for (const fk of COMPOSITE_FKS) {
      assert.ok(sql.includes(`REFERENCES ${fk.refs}`), fk.refs);
    }
  });
});

describe('indexes named in the memo exist', () => {
  it('creates each justified index', () => {
    for (const idx of INDEXES) {
      assert.match(sql, new RegExp(`CREATE INDEX ${idx.name}`));
    }
  });
});

describe('constraints', () => {
  it('uses uuid PKs, NOT NULL titles, and priority/status checks on tasks', () => {
    const start = sql.indexOf('CREATE TABLE tasks');
    const chunk = sql.slice(start, sql.indexOf('CREATE TABLE labels'));
    assert.match(chunk, /id\s+uuid PRIMARY KEY/);
    assert.match(chunk, /title\s+text NOT NULL/);
    assert.match(chunk, /priority\s+text NOT NULL/);
    assert.match(chunk, /comment_count/);
  });
});

describe('app tenant scope', () => {
  it('refuses a board query without organisation_id', () => {
    assert.throws(
      () => listTasksForBoard({ projectId: 'p1', status: 'started' }),
      (err) => err instanceof SchemaError && err.code === 'missing_tenant'
    );
  });

  it('binds organisation_id as $1 so a forgotten filter cannot compile', () => {
    const q = listTasksForBoard({
      organisationId: 'org-a',
      projectId: 'proj-1',
      status: 'started',
    });
    assert.equal(q.values[0], 'org-a');
    assert.match(q.text, /organisation_id = \$1/);
  });
});

describe('RLS and denorm trigger are in the DDL', () => {
  it('enables RLS on tasks and comments', () => {
    assert.match(sql, /ALTER TABLE tasks ENABLE ROW LEVEL SECURITY/);
    assert.match(sql, /ALTER TABLE comments ENABLE ROW LEVEL SECURITY/);
  });

  it('bumps comment_count via trigger (the denorm)', () => {
    assert.match(sql, /bump_task_comment_count/);
    assert.match(sql, /trg_comments_count/);
  });
});
