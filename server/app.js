import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { initDatabase, PRIORITIES } from './db.js';
import {
  clearAuthCookies,
  createAuthMiddleware,
  createSession,
  csrfProtection,
  deleteSession,
  ensureCsrfCookie,
  getSessionUser,
  hashPassword,
  parseCookies,
  SESSION_COOKIE_NAME,
  setAuthCookies,
  verifyPassword
} from './auth.js';
import {
  isBlank,
  normalizeAssignedMemberId,
  validateLogin,
  validateSignup,
  validateSubtaskCreate,
  validateSubtaskUpdate,
  validateTaskCreate,
  validateTaskUpdate,
  validateTeamMemberCreate,
  validateTeamMemberUpdate
} from './validation.js';
import {
  AiServiceError,
  generatePriorityRecommendations,
  generateSubtaskBreakdown,
  getGeminiModel,
  isGeminiConfigured,
  MAX_AI_PRIORITIZE_TASKS,
  PRIORITY_LABEL_TO_DB
} from './gemini.js';

function getLocalDateString(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function extractCalendarDate(dueAt) {
  if (!dueAt || typeof dueAt !== 'string') return null;
  const trimmed = dueAt.trim();
  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) return dateOnlyMatch[1];

  const localIsoMatch = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.exec(trimmed);
  if (localIsoMatch) return localIsoMatch[1];

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return getLocalDateString(parsed);
}

function hydrateTasks(db, taskRows) {
  if (taskRows.length === 0) return [];
  const subStmt = db.prepare(`
    SELECT
      s.id,
      s.task_id,
      s.title,
      s.completed,
      s.sequence,
      s.assigned_member_id,
      m.name AS assigned_member_name,
      m.role AS assigned_member_role
    FROM subtasks s
    LEFT JOIN team_members m ON m.id = s.assigned_member_id
    WHERE s.task_id = ?
    ORDER BY s.sequence ASC, s.id ASC
  `);

  return taskRows.map((task) => {
    const subtasks = subStmt.all(task.id).map((s) => ({
      id: s.id,
      task_id: s.task_id,
      title: s.title,
      completed: Boolean(s.completed),
      sequence: s.sequence,
      assigned_member_id: s.assigned_member_id ?? null,
      assigned_member_name: s.assigned_member_name ?? null,
      assigned_member_role: s.assigned_member_role ?? null
    }));
    const completed_subtasks = subtasks.filter((s) => s.completed).length;
    return {
      ...task,
      subtasks,
      total_subtasks: subtasks.length,
      completed_subtasks
    };
  });
}

function resolveOwnedMemberId(db, userId, assignedMemberId) {
  if (assignedMemberId === null || assignedMemberId === undefined) {
    return { ok: true, id: null };
  }
  const member = db
    .prepare('SELECT id FROM team_members WHERE id = ? AND user_id = ?')
    .get(assignedMemberId, userId);
  if (!member) {
    return { ok: false, error: 'Selected team member does not exist for your account.' };
  }
  return { ok: true, id: member.id };
}

function getTeamMembersWithWorkload(db, userId, todayDate) {
  const members = db.prepare(`
    SELECT id, user_id, name, role, skills, created_at
    FROM team_members
    WHERE user_id = ?
    ORDER BY LOWER(name) ASC, id ASC
  `).all(userId);

  const subRows = db.prepare(`
    SELECT
      s.assigned_member_id,
      s.completed,
      t.due_at,
      t.status AS task_status
    FROM subtasks s
    INNER JOIN tasks t ON t.id = s.task_id
    WHERE t.user_id = ?
  `).all(userId);

  const statsByMember = new Map();
  const unassigned = {
    total_subtasks: 0,
    completed_subtasks: 0,
    pending_subtasks: 0,
    overdue_subtasks: 0
  };

  for (const row of subRows) {
    const isCompleted = Boolean(row.completed);
    const dueCal = extractCalendarDate(row.due_at);
    const isOverdue = !isCompleted && row.task_status !== 'done' && Boolean(dueCal && dueCal < todayDate);

    const target = row.assigned_member_id === null || row.assigned_member_id === undefined
      ? unassigned
      : statsByMember.get(row.assigned_member_id) || {
          total_subtasks: 0,
          completed_subtasks: 0,
          pending_subtasks: 0,
          overdue_subtasks: 0
        };

    target.total_subtasks += 1;
    if (isCompleted) target.completed_subtasks += 1;
    else target.pending_subtasks += 1;
    if (isOverdue) target.overdue_subtasks += 1;

    if (row.assigned_member_id !== null && row.assigned_member_id !== undefined) {
      statsByMember.set(row.assigned_member_id, target);
    }
  }

  return {
    members: members.map((m) => ({
      ...m,
      ...(statsByMember.get(m.id) || {
        total_subtasks: 0,
        completed_subtasks: 0,
        pending_subtasks: 0,
        overdue_subtasks: 0
      })
    })),
    unassigned
  };
}

function getTaskWithSubtasksForUser(db, taskId, userId) {
  const task = db.prepare(`
    SELECT id, user_id, owner_id, title, description, due_at, priority, status
    FROM tasks
    WHERE id = ? AND user_id = ?
  `).get(taskId, userId);
  if (!task) return null;
  return hydrateTasks(db, [task])[0];
}

function reindexSubtasks(db, taskId) {
  const rows = db.prepare(`
    SELECT id
    FROM subtasks
    WHERE task_id = ?
    ORDER BY sequence ASC, id ASC
  `).all(taskId);
  const updateSeq = db.prepare('UPDATE subtasks SET sequence = ? WHERE id = ?');
  rows.forEach((row, idx) => {
    updateSeq.run(idx + 1, row.id);
  });
}

export function createApp({
  dbPath = process.env.DB_PATH || './server/data/tasks.db',
  seed = false,
  staticDir = null,
  aiPrioritizeCooldownMs = 5000,
  aiPrioritizeMaxPerMinute = 10,
  aiPrioritizeFn = generatePriorityRecommendations,
  aiBreakdownFn = generateSubtaskBreakdown
} = {}) {
  const db = initDatabase(dbPath, { seed });
  const app = express();
  const requireAuth = createAuthMiddleware(db);
  // Simple per-user rate limit store for AI prioritization requests
  const prioritizeRateMap = new Map();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', csrfProtection);

  app.get('/api/health', (req, res) => {
    ensureCsrfCookie(req, res);
    res.json({
      ok: true,
      database: 'sqlite',
      aiProvider: 'google-gemini',
      aiConfigured: isGeminiConfigured(),
      aiModel: getGeminiModel()
    });
  });

  app.get('/api/auth/csrf', (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    res.json({ csrfToken });
  });

  app.get('/api/auth/me', (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    const user = getSessionUser(db, rawToken);
    if (!user) {
      if (rawToken) {
        clearAuthCookies(req, res);
      }
      return res.status(401).json({
        error: 'Not authenticated.',
        code: 'UNAUTHORIZED'
      });
    }
    return res.json({ user, csrfToken });
  });

  app.post('/api/auth/signup', async (req, res, next) => {
    try {
      const { data, errors } = validateSignup(req.body);
      if (errors) {
        return res.status(400).json({
          error: Object.values(errors)[0],
          errors
        });
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
      if (existing) {
        return res.status(409).json({
          error: 'An account with this email address already exists.',
          errors: { email: 'An account with this email address already exists.' }
        });
      }

      const passwordHash = await hashPassword(data.password);
      const result = db.prepare(`
        INSERT INTO users (name, email, password_hash)
        VALUES (?, ?, ?)
      `).run(data.name, data.email, passwordHash);

      const userId = Number(result.lastInsertRowid);
      const user = db.prepare(`
        SELECT id, name, email, created_at
        FROM users
        WHERE id = ?
      `).get(userId);

      const session = createSession(db, userId);
      const csrfToken = setAuthCookies(req, res, session);

      return res.status(201).json({ user, csrfToken });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const { data, errors } = validateLogin(req.body);
      if (errors) {
        return res.status(400).json({
          error: Object.values(errors)[0],
          errors
        });
      }

      const userRow = db.prepare(`
        SELECT id, name, email, password_hash, created_at
        FROM users
        WHERE email = ?
      `).get(data.email);

      if (!userRow) {
        return res.status(401).json({
          error: 'Invalid email or password.'
        });
      }

      const passwordValid = await verifyPassword(data.password, userRow.password_hash);
      if (!passwordValid) {
        return res.status(401).json({
          error: 'Invalid email or password.'
        });
      }

      const session = createSession(db, userRow.id);
      const csrfToken = setAuthCookies(req, res, session);

      return res.json({
        user: {
          id: userRow.id,
          name: userRow.name,
          email: userRow.email,
          created_at: userRow.created_at
        },
        csrfToken
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      deleteSession(db, rawToken);
    }
    clearAuthCookies(req, res);
    return res.json({ ok: true });
  });

  // All task, subtask, and Gemini AI endpoints require an authenticated session
  app.get('/api/tasks', requireAuth, (req, res) => {
    const { status, priority, owner, q, due, localDate } = req.query;
    const conditions = ['user_id = ?'];
    const params = [req.user.id];

    if (status && status !== 'all') {
      conditions.push('status = ?');
      params.push(String(status));
    }
    if (priority && priority !== 'all') {
      conditions.push('priority = ?');
      params.push(String(priority));
    }
    if (owner && owner !== 'all') {
      conditions.push('owner_id = ?');
      params.push(String(owner));
    }
    if (q && String(q).trim().length > 0) {
      conditions.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(owner_id) LIKE ?)');
      const pattern = `%${String(q).trim().toLowerCase()}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const rows = db.prepare(`
      SELECT id, user_id, owner_id, title, description, due_at, priority, status
      FROM tasks
      ${whereClause}
      ORDER BY
        CASE status WHEN 'in_progress' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END,
        CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
        COALESCE(due_at, '9999-12-31') ASC,
        id DESC
    `).all(...params);

    let hydrated = hydrateTasks(db, rows);

    if (due === 'today') {
      const targetDate = typeof localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
        ? localDate
        : getLocalDateString();
      hydrated = hydrated.filter((task) => extractCalendarDate(task.due_at) === targetDate);
    }

    res.json({ tasks: hydrated });
  });

  app.get('/api/tasks/:id', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }
    const task = getTaskWithSubtasksForUser(db, taskId, req.user.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    return res.json({ task });
  });

  app.post('/api/tasks', requireAuth, (req, res) => {
    const { data, errors } = validateTaskCreate(req.body);
    if (errors) {
      return res.status(400).json({
        error: Object.values(errors)[0],
        errors
      });
    }

    const ownerDisplay =
      req.body && Object.hasOwn(req.body, 'owner_id') && !isBlank(String(req.body.owner_id))
        ? data.owner_id
        : req.user.name;

    // Verify every assigned_member_id belongs to the authenticated user before inserting
    for (let i = 0; i < data.subtasks.length; i++) {
      const check = resolveOwnedMemberId(db, req.user.id, data.subtasks[i].assigned_member_id);
      if (!check.ok) {
        return res.status(400).json({ error: `Subtask #${i + 1}: ${check.error}` });
      }
    }

    db.exec('BEGIN');
    try {
      const insertTask = db.prepare(`
        INSERT INTO tasks (user_id, owner_id, title, description, due_at, priority, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const result = insertTask.run(
        req.user.id,
        ownerDisplay,
        data.title,
        data.description,
        data.due_at,
        data.priority,
        data.status
      );
      const taskId = Number(result.lastInsertRowid);

      if (data.subtasks.length > 0) {
        const insertSub = db.prepare(`
          INSERT INTO subtasks (task_id, title, completed, sequence, assigned_member_id)
          VALUES (?, ?, ?, ?, ?)
        `);
        data.subtasks.forEach((sub, idx) => {
          insertSub.run(taskId, sub.title, sub.completed, idx + 1, sub.assigned_member_id ?? null);
        });
      }

      db.exec('COMMIT');
      const created = getTaskWithSubtasksForUser(db, taskId, req.user.id);
      return res.status(201).json({ task: created });
    } catch (err) {
      db.exec('ROLLBACK');
      return res.status(500).json({ error: err.message || 'Failed to create task.' });
    }
  });

  app.patch('/api/tasks/:id', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }

    const existing = db.prepare(`
      SELECT id
      FROM tasks
      WHERE id = ? AND user_id = ?
    `).get(taskId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const { data, errors } = validateTaskUpdate(req.body);
    if (errors) {
      return res.status(400).json({
        error: Object.values(errors)[0],
        errors
      });
    }

    const keys = Object.keys(data);
    const setSql = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => data[k]);
    db.prepare(`UPDATE tasks SET ${setSql} WHERE id = ? AND user_id = ?`).run(
      ...values,
      taskId,
      req.user.id
    );

    const updated = getTaskWithSubtasksForUser(db, taskId, req.user.id);
    return res.json({ task: updated });
  });

  app.delete('/api/tasks/:id', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }
    const result = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(taskId, req.user.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    return res.json({ deleted: true, id: taskId });
  });

  app.post('/api/tasks/:id/subtasks', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }
    const parent = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, req.user.id);
    if (!parent) {
      return res.status(404).json({ error: 'Parent task not found.' });
    }

    const { data, errors } = validateSubtaskCreate(req.body);
    if (errors) {
      return res.status(400).json({
        error: Object.values(errors)[0],
        errors
      });
    }

    const memberCheck = resolveOwnedMemberId(db, req.user.id, data.assigned_member_id);
    if (!memberCheck.ok) {
      return res.status(400).json({ error: memberCheck.error });
    }

    const maxSeqRow = db.prepare(`
      SELECT COALESCE(MAX(sequence), 0) AS maxSeq
      FROM subtasks
      WHERE task_id = ?
    `).get(taskId);

    const nextSeq = Number(maxSeqRow.maxSeq) + 1;
    const result = db.prepare(`
      INSERT INTO subtasks (task_id, title, completed, sequence, assigned_member_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(taskId, data.title, data.completed, nextSeq, memberCheck.id);

    const createdSub = db.prepare(`
      SELECT
        s.id,
        s.task_id,
        s.title,
        s.completed,
        s.sequence,
        s.assigned_member_id,
        m.name AS assigned_member_name,
        m.role AS assigned_member_role
      FROM subtasks s
      LEFT JOIN team_members m ON m.id = s.assigned_member_id
      WHERE s.id = ?
    `).get(Number(result.lastInsertRowid));

    return res.status(201).json({
      subtask: {
        ...createdSub,
        completed: Boolean(createdSub.completed),
        assigned_member_id: createdSub.assigned_member_id ?? null,
        assigned_member_name: createdSub.assigned_member_name ?? null,
        assigned_member_role: createdSub.assigned_member_role ?? null
      },
      task: getTaskWithSubtasksForUser(db, taskId, req.user.id)
    });
  });

  app.post('/api/tasks/:id/subtasks/batch', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }
    const parent = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, req.user.id);
    if (!parent) {
      return res.status(404).json({ error: 'Parent task not found.' });
    }

    const items = req.body?.subtasks;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Provide a non-empty subtasks array.' });
    }

    const cleaned = [];
    for (let i = 0; i < items.length; i++) {
      const rawTitle = typeof items[i] === 'string' ? items[i] : items[i]?.title;
      if (isBlank(rawTitle)) {
        return res.status(400).json({ error: `Subtask #${i + 1} title cannot be blank.` });
      }
      const rawMember = items[i] && typeof items[i] === 'object' ? items[i].assigned_member_id : null;
      const norm = normalizeAssignedMemberId(rawMember);
      if (norm.error) {
        return res.status(400).json({ error: `Subtask #${i + 1}: ${norm.error}` });
      }
      const memberCheck = resolveOwnedMemberId(db, req.user.id, norm.value);
      if (!memberCheck.ok) {
        return res.status(400).json({ error: `Subtask #${i + 1}: ${memberCheck.error}` });
      }
      cleaned.push({
        title: rawTitle.trim().slice(0, 200),
        assigned_member_id: memberCheck.id
      });
    }

    const maxSeqRow = db.prepare(`
      SELECT COALESCE(MAX(sequence), 0) AS maxSeq
      FROM subtasks
      WHERE task_id = ?
    `).get(taskId);
    let seq = Number(maxSeqRow.maxSeq);

    db.exec('BEGIN');
    try {
      const insertSub = db.prepare(`
        INSERT INTO subtasks (task_id, title, completed, sequence, assigned_member_id)
        VALUES (?, ?, 0, ?, ?)
      `);
      for (const item of cleaned) {
        seq += 1;
        insertSub.run(taskId, item.title, seq, item.assigned_member_id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return res.status(500).json({ error: err.message || 'Failed to add subtasks.' });
    }

    return res.status(201).json({ task: getTaskWithSubtasksForUser(db, taskId, req.user.id) });
  });

  app.patch('/api/tasks/:id/subtasks/reorder', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }
    const parent = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, req.user.id);
    if (!parent) {
      return res.status(404).json({ error: 'Parent task not found.' });
    }

    const orderedIds = req.body?.subtaskIds;
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ error: 'subtaskIds must be a non-empty array.' });
    }

    const existingSubs = db.prepare('SELECT id FROM subtasks WHERE task_id = ?').all(taskId);
    const existingSet = new Set(existingSubs.map((s) => s.id));
    if (
      orderedIds.length !== existingSet.size ||
      orderedIds.some((id) => !existingSet.has(Number(id)))
    ) {
      return res.status(400).json({ error: 'subtaskIds must match all subtasks belonging to this task.' });
    }

    db.exec('BEGIN');
    try {
      const stmt = db.prepare('UPDATE subtasks SET sequence = ? WHERE id = ? AND task_id = ?');
      orderedIds.forEach((id, idx) => {
        stmt.run(idx + 1, Number(id), taskId);
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return res.status(500).json({ error: err.message || 'Failed to reorder subtasks.' });
    }

    return res.json({ task: getTaskWithSubtasksForUser(db, taskId, req.user.id) });
  });

  app.patch('/api/subtasks/:id', requireAuth, (req, res) => {
    const subtaskId = Number(req.params.id);
    if (!Number.isInteger(subtaskId) || subtaskId < 1) {
      return res.status(400).json({ error: 'Invalid subtask ID.' });
    }

    const existing = db.prepare(`
      SELECT s.id, s.task_id
      FROM subtasks s
      INNER JOIN tasks t ON t.id = s.task_id
      WHERE s.id = ? AND t.user_id = ?
    `).get(subtaskId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Subtask not found.' });
    }

    const { data, errors } = validateSubtaskUpdate(req.body);
    if (errors) {
      return res.status(400).json({
        error: Object.values(errors)[0],
        errors
      });
    }

    if (Object.hasOwn(data, 'assigned_member_id')) {
      const memberCheck = resolveOwnedMemberId(db, req.user.id, data.assigned_member_id);
      if (!memberCheck.ok) {
        return res.status(400).json({ error: memberCheck.error });
      }
      data.assigned_member_id = memberCheck.id;
    }

    const keys = Object.keys(data);
    const setSql = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => data[k]);
    db.prepare(`UPDATE subtasks SET ${setSql} WHERE id = ?`).run(...values, subtaskId);

    const updatedSub = db.prepare(`
      SELECT
        s.id,
        s.task_id,
        s.title,
        s.completed,
        s.sequence,
        s.assigned_member_id,
        m.name AS assigned_member_name,
        m.role AS assigned_member_role
      FROM subtasks s
      LEFT JOIN team_members m ON m.id = s.assigned_member_id
      WHERE s.id = ?
    `).get(subtaskId);

    return res.json({
      subtask: {
        ...updatedSub,
        completed: Boolean(updatedSub.completed),
        assigned_member_id: updatedSub.assigned_member_id ?? null,
        assigned_member_name: updatedSub.assigned_member_name ?? null,
        assigned_member_role: updatedSub.assigned_member_role ?? null
      },
      task: getTaskWithSubtasksForUser(db, existing.task_id, req.user.id)
    });
  });

  app.delete('/api/subtasks/:id', requireAuth, (req, res) => {
    const subtaskId = Number(req.params.id);
    if (!Number.isInteger(subtaskId) || subtaskId < 1) {
      return res.status(400).json({ error: 'Invalid subtask ID.' });
    }
    const existing = db.prepare(`
      SELECT s.id, s.task_id
      FROM subtasks s
      INNER JOIN tasks t ON t.id = s.task_id
      WHERE s.id = ? AND t.user_id = ?
    `).get(subtaskId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Subtask not found.' });
    }

    db.prepare('DELETE FROM subtasks WHERE id = ?').run(subtaskId);
    reindexSubtasks(db, existing.task_id);

    return res.json({
      deleted: true,
      id: subtaskId,
      task: getTaskWithSubtasksForUser(db, existing.task_id, req.user.id)
    });
  });

  // Team Member Management & Workload Overview (scoped strictly to authenticated user_id)
  app.get('/api/team-members', requireAuth, (req, res) => {
    const reqLocalDate = req.query?.localDate;
    const todayDate = typeof reqLocalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reqLocalDate)
      ? reqLocalDate
      : getLocalDateString();
    const { members, unassigned } = getTeamMembersWithWorkload(db, req.user.id, todayDate);
    return res.json({ members, unassigned });
  });

  app.post('/api/team-members', requireAuth, (req, res) => {
    const { data, errors } = validateTeamMemberCreate(req.body);
    if (errors) {
      return res.status(400).json({
        error: Object.values(errors)[0],
        errors
      });
    }

    const result = db.prepare(`
      INSERT INTO team_members (user_id, name, role, skills)
      VALUES (?, ?, ?, ?)
    `).run(req.user.id, data.name, data.role, data.skills);

    const member = db.prepare(`
      SELECT id, user_id, name, role, skills, created_at
      FROM team_members
      WHERE id = ? AND user_id = ?
    `).get(Number(result.lastInsertRowid), req.user.id);

    return res.status(201).json({
      member: {
        ...member,
        total_subtasks: 0,
        completed_subtasks: 0,
        pending_subtasks: 0,
        overdue_subtasks: 0
      }
    });
  });

  app.patch('/api/team-members/:id', requireAuth, (req, res) => {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId < 1) {
      return res.status(400).json({ error: 'Invalid team member ID.' });
    }

    const existing = db.prepare(`
      SELECT id
      FROM team_members
      WHERE id = ? AND user_id = ?
    `).get(memberId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Team member not found.' });
    }

    const { data, errors } = validateTeamMemberUpdate(req.body);
    if (errors) {
      return res.status(400).json({
        error: Object.values(errors)[0],
        errors
      });
    }

    const keys = Object.keys(data);
    const setSql = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => data[k]);
    db.prepare(`UPDATE team_members SET ${setSql} WHERE id = ? AND user_id = ?`).run(
      ...values,
      memberId,
      req.user.id
    );

    const { members } = getTeamMembersWithWorkload(db, req.user.id, getLocalDateString());
    const updated = members.find((m) => m.id === memberId);
    return res.json({ member: updated });
  });

  app.delete('/api/team-members/:id', requireAuth, (req, res) => {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId < 1) {
      return res.status(400).json({ error: 'Invalid team member ID.' });
    }

    const result = db.prepare(`
      DELETE FROM team_members
      WHERE id = ? AND user_id = ?
    `).run(memberId, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Team member not found.' });
    }

    // ON DELETE SET NULL automatically clears assigned_member_id on subtasks
    return res.json({ deleted: true, id: memberId });
  });

  app.post('/api/ai/breakdown', requireAuth, async (req, res) => {
    const { title, description, due_at, priority } = req.body || {};
    if (isBlank(title)) {
      return res.status(400).json({
        error: 'Task title is required before generating AI subtasks.'
      });
    }

    // Load authenticated user's team members directly from SQLite (never trust client-sent member data)
    const teamMembers = db.prepare(`
      SELECT id, name, role, skills
      FROM team_members
      WHERE user_id = ?
      ORDER BY LOWER(name) ASC, id ASC
    `).all(req.user.id);

    try {
      const result = await aiBreakdownFn({
        title,
        description,
        due_at,
        priority,
        teamMembers
      });
      return res.json({
        provider: 'google-gemini',
        model: result.model,
        hasTeamMembers: teamMembers.length > 0,
        subtasks: result.subtasks
      });
    } catch (err) {
      if (err instanceof AiServiceError) {
        return res.status(err.status).json({
          error: err.message,
          code: err.code
        });
      }
      return res.status(500).json({
        error: 'Unexpected error communicating with Gemini API.'
      });
    }
  });

  // Per-user AI priority suggestions using unfinished tasks loaded directly from SQLite
  app.post('/api/ai/prioritize', requireAuth, async (req, res) => {
    const now = Date.now();
    const userHistory = prioritizeRateMap.get(req.user.id) || [];
    const recentTimestamps = userHistory.filter((ts) => now - ts < 60_000);
    const lastTimestamp = recentTimestamps[recentTimestamps.length - 1] || 0;

    if (aiPrioritizeCooldownMs > 0 && now - lastTimestamp < aiPrioritizeCooldownMs) {
      const waitSeconds = Math.max(1, Math.ceil((aiPrioritizeCooldownMs - (now - lastTimestamp)) / 1000));
      res.setHeader('Retry-After', String(waitSeconds));
      return res.status(429).json({
        error: `Please wait ${waitSeconds}s before requesting AI priority suggestions again.`,
        code: 'RATE_LIMITED',
        retryAfterSeconds: waitSeconds
      });
    }

    if (aiPrioritizeMaxPerMinute > 0 && recentTimestamps.length >= aiPrioritizeMaxPerMinute) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({
        error: 'Too many AI prioritization requests. Please wait a minute before trying again.',
        code: 'RATE_LIMITED',
        retryAfterSeconds: 60
      });
    }

    // Record request timestamp before calling Gemini to prevent concurrent burst abuse
    prioritizeRateMap.set(req.user.id, [...recentTimestamps, now]);

    // Load authenticated user's unfinished tasks directly from SQLite (never trust client-supplied tasks)
    const rows = db.prepare(`
      SELECT id, user_id, owner_id, title, description, due_at, priority, status
      FROM tasks
      WHERE user_id = ? AND status != 'done'
      ORDER BY COALESCE(due_at, '9999-12-31') ASC, id DESC
      LIMIT ?
    `).all(req.user.id, MAX_AI_PRIORITIZE_TASKS);

    const unfinishedTasks = hydrateTasks(db, rows);
    if (unfinishedTasks.length === 0) {
      return res.json({
        provider: 'google-gemini',
        model: getGeminiModel(),
        recommendations: []
      });
    }

    const reqLocalDate = req.body?.localDate;
    const todayDate = typeof reqLocalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reqLocalDate)
      ? reqLocalDate
      : getLocalDateString();

    try {
      const result = await aiPrioritizeFn(unfinishedTasks, { todayDate });
      const taskById = new Map(unfinishedTasks.map((t) => [t.id, t]));

      const enriched = result.recommendations
        .filter((rec) => taskById.has(rec.taskId))
        .map((rec) => {
          const task = taskById.get(rec.taskId);
          return {
            taskId: task.id,
            title: task.title,
            currentPriority: task.priority,
            recommendedLabel: rec.recommendedLabel,
            recommendedPriority: rec.recommendedPriority,
            reason: rec.reason
          };
        });

      return res.json({
        provider: 'google-gemini',
        model: result.model,
        recommendations: enriched,
        ignoredCount: result.rejectedCount || 0
      });
    } catch (err) {
      if (err instanceof AiServiceError) {
        return res.status(err.status).json({
          error: err.message,
          code: err.code
        });
      }
      return res.status(500).json({
        error: 'Unexpected error communicating with Gemini API.'
      });
    }
  });

  // Explicit user acceptance of a single AI priority recommendation with stale-conflict protection
  app.post('/api/tasks/:id/priority/accept', requireAuth, (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId < 1) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }

    const { priority, expectedPriority } = req.body || {};
    const allowedAccepted = Object.values(PRIORITY_LABEL_TO_DB);
    if (!allowedAccepted.includes(priority)) {
      return res.status(400).json({
        error: `Recommended priority must be one of: ${allowedAccepted.join(', ')}.`
      });
    }
    if (!PRIORITIES.includes(expectedPriority)) {
      return res.status(400).json({
        error: 'expectedPriority must be a valid current priority value.'
      });
    }

    const existing = db.prepare(`
      SELECT id, priority, status
      FROM tasks
      WHERE id = ? AND user_id = ?
    `).get(taskId, req.user.id);

    if (!existing) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    if (existing.status === 'done') {
      return res.status(409).json({
        error: 'This recommendation is stale because the task has already been completed.',
        code: 'STALE_RECOMMENDATION',
        task: getTaskWithSubtasksForUser(db, taskId, req.user.id)
      });
    }

    if (existing.priority !== expectedPriority) {
      return res.status(409).json({
        error: 'This recommendation is stale because the task priority was already changed.',
        code: 'STALE_RECOMMENDATION',
        task: getTaskWithSubtasksForUser(db, taskId, req.user.id)
      });
    }

    const updateResult = db.prepare(`
      UPDATE tasks
      SET priority = ?
      WHERE id = ? AND user_id = ? AND priority = ? AND status != 'done'
    `).run(priority, taskId, req.user.id, expectedPriority);

    if (updateResult.changes === 0) {
      return res.status(409).json({
        error: 'This recommendation is stale because the task changed.',
        code: 'STALE_RECOMMENDATION',
        task: getTaskWithSubtasksForUser(db, taskId, req.user.id)
      });
    }

    return res.json({
      task: getTaskWithSubtasksForUser(db, taskId, req.user.id)
    });
  });

  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  app.locals.db = db;
  return app;
}
