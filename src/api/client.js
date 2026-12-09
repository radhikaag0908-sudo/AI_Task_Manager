export function getLocalTodayDateString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function extractLocalDate(dueAt) {
  if (!dueAt) return null;
  const trimmed = String(dueAt).trim();
  const dateOnly = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  if (dateOnly) return dateOnly[1];

  const localIso = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.exec(trimmed);
  if (localIso) return localIso[1];

  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

let cachedCsrfToken = '';
let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

function readCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const pairs = document.cookie.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

function getCsrfToken() {
  return readCookie('taskflow_csrf') || cachedCsrfToken;
}

async function request(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isStateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const csrfToken = isStateChanging ? getCsrfToken() : '';

  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      ...(options.headers || {})
    },
    ...options
  });

  const payload = await res.json().catch(() => ({}));
  if (payload && typeof payload.csrfToken === 'string' && payload.csrfToken) {
    cachedCsrfToken = payload.csrfToken;
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      !options.skipUnauthorizedHandler &&
      unauthorizedHandler
    ) {
      unauthorizedHandler();
    }
    const err = new Error(payload.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.code = payload.code;
    err.errors = payload.errors;
    throw err;
  }
  return payload;
}

export const api = {
  health: () => request('/api/health', { skipUnauthorizedHandler: true }),

  auth: {
    csrf: () => request('/api/auth/csrf', { skipUnauthorizedHandler: true }),
    me: () => request('/api/auth/me', { skipUnauthorizedHandler: true }),
    signup: (data) =>
      request('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedHandler: true
      }),
    login: (data) =>
      request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedHandler: true
      }),
    logout: () =>
      request('/api/auth/logout', {
        method: 'POST',
        skipUnauthorizedHandler: true
      })
  },

  listTasks: (params = {}) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        search.set(k, String(v));
      }
    });
    const qs = search.toString();
    return request(`/api/tasks${qs ? `?${qs}` : ''}`);
  },

  getTask: (id) => request(`/api/tasks/${id}`),

  createTask: (data) =>
    request('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  updateTask: (id, data) =>
    request(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),

  deleteTask: (id) =>
    request(`/api/tasks/${id}`, {
      method: 'DELETE'
    }),

  addSubtask: (taskId, data) =>
    request(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  addSubtasksBatch: (taskId, subtasks) =>
    request(`/api/tasks/${taskId}/subtasks/batch`, {
      method: 'POST',
      body: JSON.stringify({ subtasks })
    }),

  reorderSubtasks: (taskId, subtaskIds) =>
    request(`/api/tasks/${taskId}/subtasks/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ subtaskIds })
    }),

  updateSubtask: (subtaskId, data) =>
    request(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),

  deleteSubtask: (subtaskId) =>
    request(`/api/subtasks/${subtaskId}`, {
      method: 'DELETE'
    }),

  aiBreakdown: (payload) =>
    request('/api/ai/breakdown', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  team: {
    list: (localDate) =>
      request(
        `/api/team-members?localDate=${encodeURIComponent(localDate || getLocalTodayDateString())}`
      ),
    create: (data) =>
      request('/api/team-members', {
        method: 'POST',
        body: JSON.stringify(data)
      }),
    update: (id, data) =>
      request(`/api/team-members/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data)
      }),
    delete: (id) =>
      request(`/api/team-members/${id}`, {
        method: 'DELETE'
      })
  },

  aiPrioritize: (localDate) =>
    request('/api/ai/prioritize', {
      method: 'POST',
      body: JSON.stringify({ localDate })
    }),

  acceptPriorityRecommendation: (taskId, { priority, expectedPriority }) =>
    request(`/api/tasks/${taskId}/priority/accept`, {
      method: 'POST',
      body: JSON.stringify({ priority, expectedPriority })
    })
};
