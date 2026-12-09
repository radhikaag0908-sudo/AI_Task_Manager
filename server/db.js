import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const STATUSES = ['todo', 'in_progress', 'done'];

/**
 * Initialize SQLite database with required tasks and subtasks tables.
 * @param {string} dbPath - File path or ':memory:'
 * @param {{ seed?: boolean }} options
 */
export function initDatabase(dbPath, { seed = false } = {}) {
  const isMemory = dbPath === ':memory:';
  let isNewFile = isMemory;

  if (!isMemory) {
    const resolved = path.resolve(dbPath);
    isNewFile = !fs.existsSync(resolved);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    dbPath = resolved;
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL CHECK(length(trim(name)) > 0),
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id
        ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS team_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL CHECK(length(trim(name)) > 0),
        role TEXT NOT NULL DEFAULT '',
        skills TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_team_members_user_id
        ON team_members(user_id);

      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        owner_id TEXT NOT NULL DEFAULT 'me',
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        description TEXT NOT NULL DEFAULT '',
        due_at TEXT,
        priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high', 'urgent')),
        status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo', 'in_progress', 'done'))
      );

      CREATE TABLE IF NOT EXISTS subtasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER NOT NULL,
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0, 1)),
        sequence INTEGER NOT NULL DEFAULT 1,
        assigned_member_id INTEGER REFERENCES team_members(id) ON DELETE SET NULL,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_subtasks_task_sequence
        ON subtasks(task_id, sequence, id);
    `);

    const taskColumns = db.prepare('PRAGMA table_info(tasks)').all();
    const hasUserId = taskColumns.some((col) => col.name === 'user_id');
    if (!hasUserId) {
      db.exec(`
        ALTER TABLE tasks ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
      `);
    }

    // Safe additive migration for subtasks.assigned_member_id (preserves existing subtasks as Unassigned)
    const subtaskColumns = db.prepare('PRAGMA table_info(subtasks)').all();
    const hasAssignedMemberId = subtaskColumns.some((col) => col.name === 'assigned_member_id');
    if (!hasAssignedMemberId) {
      db.exec(`
        ALTER TABLE subtasks ADD COLUMN assigned_member_id INTEGER REFERENCES team_members(id) ON DELETE SET NULL;
      `);
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_tasks_user_id
        ON tasks(user_id);
      CREATE INDEX IF NOT EXISTS idx_subtasks_assigned_member_id
        ON subtasks(assigned_member_id);
    `);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (seed && isNewFile) {
    seedInitialData(db);
  }

  return db;
}

function toLocalIsoDateTime(offsetDays, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function seedInitialData(db) {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM tasks').get();
  if (countRow.count > 0) return;

  const insertTask = db.prepare(`
    INSERT INTO tasks (user_id, owner_id, title, description, due_at, priority, status)
    VALUES (NULL, ?, ?, ?, ?, ?, ?)
  `);

  const insertSubtask = db.prepare(`
    INSERT INTO subtasks (task_id, title, completed, sequence)
    VALUES (?, ?, ?, ?)
  `);

  const sampleTasks = [
    {
      owner_id: 'Alex Rivera',
      title: 'Distributed Systems Midterm Research Paper',
      description: 'Write a 6-page paper comparing Raft and Paxos consensus protocols with failure-mode diagrams and latency benchmarks.',
      due_at: toLocalIsoDateTime(0, 17, 0),
      priority: 'urgent',
      status: 'in_progress',
      subtasks: [
        { title: 'Collect 4 peer-reviewed papers on Raft and Multi-Paxos', completed: 1 },
        { title: 'Draft outline covering leader election and log replication', completed: 1 },
        { title: 'Create sequence diagram for split-vote recovery', completed: 0 },
        { title: 'Proofread citations and export final PDF', completed: 0 }
      ]
    },
    {
      owner_id: 'Maya Chen',
      title: 'Sprint 3 Frontend Accessibility & Responsive Audit',
      description: 'Verify keyboard navigation, color contrast, and mobile breakpoints across the team dashboard before demo day.',
      due_at: toLocalIsoDateTime(0, 20, 30),
      priority: 'high',
      status: 'todo',
      subtasks: [
        { title: 'Test tab order across navigation and task modal', completed: 0 },
        { title: 'Verify 375px mobile card stacking', completed: 0 },
        { title: 'Fix ARIA labels on priority filter controls', completed: 0 }
      ]
    },
    {
      owner_id: 'Team Backend',
      title: 'Database Migration & API Integration Tests',
      description: 'Add automated integration tests covering foreign-key cascade behavior and validation error responses.',
      due_at: toLocalIsoDateTime(2, 15, 0),
      priority: 'medium',
      status: 'todo',
      subtasks: [
        { title: 'Write test suite for task CRUD endpoints', completed: 1 },
        { title: 'Verify cascade delete removes orphaned subtasks', completed: 0 }
      ]
    },
    {
      owner_id: 'Alex Rivera',
      title: 'Weekly Study Group Slide Deck',
      description: 'Summarize Chapter 5 notes and prepare 3 practice problems for Friday review session.',
      due_at: toLocalIsoDateTime(4, 11, 0),
      priority: 'low',
      status: 'done',
      subtasks: [
        { title: 'Summarize key theorems into 5 slides', completed: 1 },
        { title: 'Add worked solutions for practice problems', completed: 1 }
      ]
    }
  ];

  db.exec('BEGIN');
  try {
    for (const item of sampleTasks) {
      const result = insertTask.run(
        item.owner_id,
        item.title,
        item.description,
        item.due_at,
        item.priority,
        item.status
      );
      const taskId = Number(result.lastInsertRowid);
      item.subtasks.forEach((sub, idx) => {
        insertSubtask.run(taskId, sub.title, sub.completed, idx + 1);
      });
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
