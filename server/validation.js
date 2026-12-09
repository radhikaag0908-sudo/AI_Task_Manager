import { PRIORITIES, STATUSES } from './db.js';

export function isBlank(value) {
  return typeof value !== 'string' || value.trim().length === 0;
}

export function normalizeDueAt(dueAt) {
  if (dueAt === undefined || dueAt === null || String(dueAt).trim() === '') {
    return null;
  }
  const str = String(dueAt).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    return { error: 'due_at must be a valid date/time string' };
  }
  return str;
}

export function validateTaskCreate(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object' } };
  }

  if (isBlank(body.title)) {
    errors.title = 'Task title is required and cannot be blank.';
  } else if (body.title.trim().length > 200) {
    errors.title = 'Task title must be 200 characters or fewer.';
  }

  const ownerId = body.owner_id === undefined || isBlank(String(body.owner_id))
    ? 'me'
    : String(body.owner_id).trim();
  if (ownerId.length > 80) {
    errors.owner_id = 'Owner must be 80 characters or fewer.';
  }

  const description = body.description === undefined || body.description === null
    ? ''
    : String(body.description).trim();

  const priority = body.priority ?? 'medium';
  if (!PRIORITIES.includes(priority)) {
    errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}.`;
  }

  const status = body.status ?? 'todo';
  if (!STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${STATUSES.join(', ')}.`;
  }

  const normalizedDueAt = normalizeDueAt(body.due_at);
  if (normalizedDueAt && typeof normalizedDueAt === 'object' && normalizedDueAt.error) {
    errors.due_at = normalizedDueAt.error;
  }

  let subtasks = [];
  if (body.subtasks !== undefined) {
    if (!Array.isArray(body.subtasks)) {
      errors.subtasks = 'subtasks must be an array.';
    } else {
      for (let i = 0; i < body.subtasks.length; i++) {
        const sub = body.subtasks[i];
        const rawTitle = typeof sub === 'string' ? sub : sub?.title;
        if (isBlank(rawTitle)) {
          errors.subtasks = `Subtask #${i + 1} title cannot be blank.`;
          break;
        }
        const memberNorm = normalizeAssignedMemberId(sub && typeof sub === 'object' ? sub.assigned_member_id : null);
        if (memberNorm.error) {
          errors.subtasks = `Subtask #${i + 1}: ${memberNorm.error}`;
          break;
        }
        subtasks.push({
          title: rawTitle.trim(),
          completed: sub && typeof sub === 'object' && sub.completed ? 1 : 0,
          assigned_member_id: memberNorm.value
        });
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      owner_id: ownerId,
      title: body.title.trim(),
      description,
      due_at: normalizedDueAt,
      priority,
      status,
      subtasks
    }
  };
}

export function validateTaskUpdate(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object' } };
  }

  const updates = {};

  if (Object.hasOwn(body, 'title')) {
    if (isBlank(body.title)) {
      errors.title = 'Task title cannot be blank.';
    } else if (body.title.trim().length > 200) {
      errors.title = 'Task title must be 200 characters or fewer.';
    } else {
      updates.title = body.title.trim();
    }
  }

  if (Object.hasOwn(body, 'owner_id')) {
    if (isBlank(body.owner_id)) {
      errors.owner_id = 'Owner cannot be blank.';
    } else if (String(body.owner_id).trim().length > 80) {
      errors.owner_id = 'Owner must be 80 characters or fewer.';
    } else {
      updates.owner_id = String(body.owner_id).trim();
    }
  }

  if (Object.hasOwn(body, 'description')) {
    updates.description = body.description === null ? '' : String(body.description).trim();
  }

  if (Object.hasOwn(body, 'due_at')) {
    const normalized = normalizeDueAt(body.due_at);
    if (normalized && typeof normalized === 'object' && normalized.error) {
      errors.due_at = normalized.error;
    } else {
      updates.due_at = normalized;
    }
  }

  if (Object.hasOwn(body, 'priority')) {
    if (!PRIORITIES.includes(body.priority)) {
      errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}.`;
    } else {
      updates.priority = body.priority;
    }
  }

  if (Object.hasOwn(body, 'status')) {
    if (!STATUSES.includes(body.status)) {
      errors.status = `Status must be one of: ${STATUSES.join(', ')}.`;
    } else {
      updates.status = body.status;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  if (Object.keys(updates).length === 0) {
    return { errors: { body: 'No valid fields provided for update.' } };
  }

  return { data: updates };
}

export function normalizeAssignedMemberId(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { value: null };
  }
  const num = Number(rawValue);
  if (!Number.isInteger(num) || num < 1) {
    return { error: 'assigned_member_id must be a positive integer or null.' };
  }
  return { value: num };
}

export function validateSubtaskCreate(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object' } };
  }
  if (isBlank(body.title)) {
    errors.title = 'Subtask title is required and cannot be blank.';
  } else if (body.title.trim().length > 200) {
    errors.title = 'Subtask title must be 200 characters or fewer.';
  }

  const memberNorm = normalizeAssignedMemberId(body.assigned_member_id);
  if (memberNorm.error) {
    errors.assigned_member_id = memberNorm.error;
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }
  return {
    data: {
      title: body.title.trim(),
      completed: body.completed ? 1 : 0,
      assigned_member_id: memberNorm.value
    }
  };
}

export function validateSubtaskUpdate(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object' } };
  }

  const updates = {};

  if (Object.hasOwn(body, 'title')) {
    if (isBlank(body.title)) {
      errors.title = 'Subtask title cannot be blank.';
    } else if (body.title.trim().length > 200) {
      errors.title = 'Subtask title must be 200 characters or fewer.';
    } else {
      updates.title = body.title.trim();
    }
  }

  if (Object.hasOwn(body, 'completed')) {
    if (typeof body.completed !== 'boolean' && body.completed !== 0 && body.completed !== 1) {
      errors.completed = 'completed must be a boolean or 0/1.';
    } else {
      updates.completed = body.completed ? 1 : 0;
    }
  }

  if (Object.hasOwn(body, 'sequence')) {
    const seq = Number(body.sequence);
    if (!Number.isInteger(seq) || seq < 1) {
      errors.sequence = 'sequence must be a positive integer.';
    } else {
      updates.sequence = seq;
    }
  }

  if (Object.hasOwn(body, 'assigned_member_id')) {
    const memberNorm = normalizeAssignedMemberId(body.assigned_member_id);
    if (memberNorm.error) {
      errors.assigned_member_id = memberNorm.error;
    } else {
      updates.assigned_member_id = memberNorm.value;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }
  if (Object.keys(updates).length === 0) {
    return { errors: { body: 'No valid subtask fields provided for update.' } };
  }
  return { data: updates };
}

export function validateTeamMemberCreate(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object.' } };
  }

  if (isBlank(body.name)) {
    errors.name = 'Team member name is required.';
  } else if (body.name.trim().length > 80) {
    errors.name = 'Team member name must be 80 characters or fewer.';
  }

  const role = body.role === undefined || body.role === null ? '' : String(body.role).trim();
  if (role.length > 80) {
    errors.role = 'Role must be 80 characters or fewer.';
  }

  const skills = body.skills === undefined || body.skills === null ? '' : String(body.skills).trim();
  if (skills.length > 200) {
    errors.skills = 'Skills must be 200 characters or fewer.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      name: body.name.trim(),
      role,
      skills
    }
  };
}

export function validateTeamMemberUpdate(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object.' } };
  }

  const updates = {};

  if (Object.hasOwn(body, 'name')) {
    if (isBlank(body.name)) {
      errors.name = 'Team member name cannot be blank.';
    } else if (body.name.trim().length > 80) {
      errors.name = 'Team member name must be 80 characters or fewer.';
    } else {
      updates.name = body.name.trim();
    }
  }

  if (Object.hasOwn(body, 'role')) {
    const role = body.role === null ? '' : String(body.role).trim();
    if (role.length > 80) {
      errors.role = 'Role must be 80 characters or fewer.';
    } else {
      updates.role = role;
    }
  }

  if (Object.hasOwn(body, 'skills')) {
    const skills = body.skills === null ? '' : String(body.skills).trim();
    if (skills.length > 200) {
      errors.skills = 'Skills must be 200 characters or fewer.';
    } else {
      updates.skills = skills;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }
  if (Object.keys(updates).length === 0) {
    return { errors: { body: 'No valid team member fields provided for update.' } };
  }
  return { data: updates };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignup(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object.' } };
  }

  if (isBlank(body.name)) {
    errors.name = 'Full name is required.';
  } else if (body.name.trim().length < 2) {
    errors.name = 'Full name must be at least 2 characters.';
  } else if (body.name.trim().length > 80) {
    errors.name = 'Full name must be 80 characters or fewer.';
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 120) {
    errors.email = 'Please enter a valid email address.';
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (!password || password.trim().length === 0) {
    errors.password = 'Password is required.';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  } else if (password.length > 128) {
    errors.password = 'Password must be 128 characters or fewer.';
  }

  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      name: body.name.trim(),
      email: rawEmail,
      password
    }
  };
}

export function validateLogin(body) {
  const errors = {};
  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Request body must be a JSON object.' } };
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(rawEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    errors.password = 'Password is required.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      email: rawEmail,
      password
    }
  };
}
