import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'taskflow_session';
export const CSRF_COOKIE_NAME = 'taskflow_csrf';

export function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    if (typeof storedHash !== 'string' || !storedHash.includes(':')) {
      return resolve(false);
    }
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return resolve(false);

    const keyBuffer = Buffer.from(keyHex, 'hex');
    crypto.scrypt(password, salt, keyBuffer.length, (err, derivedKey) => {
      if (err) return reject(err);
      if (derivedKey.length !== keyBuffer.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derivedKey, keyBuffer));
    });
  });
}

export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getSessionTtlMs() {
  const hours = Number(process.env.SESSION_TTL_HOURS);
  const effectiveHours = Number.isFinite(hours) && hours > 0 ? hours : 24;
  return effectiveHours * 60 * 60 * 1000;
}

export function createSession(db, userId) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const ttlMs = getSessionTtlMs();
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  db.prepare(`
    INSERT INTO sessions (id, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(tokenHash, userId, expiresAt);

  return {
    rawToken,
    expiresAt,
    maxAgeSeconds: Math.floor(ttlMs / 1000)
  };
}

export function getSessionUser(db, rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSessionToken(rawToken);
  const row = db.prepare(`
    SELECT
      s.id AS session_id,
      s.expires_at,
      u.id,
      u.name,
      u.email,
      u.created_at
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).get(tokenHash);

  if (!row) return null;

  const expiresMs = new Date(row.expires_at).getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    created_at: row.created_at
  };
}

export function deleteSession(db, rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return;
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE id = ?').run(tokenHash);
}

export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    try {
      result[name] = decodeURIComponent(rawVal);
    } catch {
      result[name] = rawVal;
    }
  }
  return result;
}

export function shouldUseSecureCookie(req) {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

export function generateCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function ensureCsrfCookie(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies[CSRF_COOKIE_NAME];
  if (existing && existing.length >= 16) {
    return existing;
  }
  const token = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: '/',
    maxAge: getSessionTtlMs()
  });
  return token;
}

export function setAuthCookies(req, res, { rawToken, maxAgeSeconds }) {
  const secure = shouldUseSecureCookie(req);
  const csrfToken = generateCsrfToken();

  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: maxAgeSeconds * 1000
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: maxAgeSeconds * 1000
  });

  return csrfToken;
}

export function clearAuthCookies(req, res) {
  const secure = shouldUseSecureCookie(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/'
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/'
  });
}

function getAllowedOrigins(req) {
  const allowed = new Set();
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const item of process.env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = item.trim();
      if (trimmed) allowed.add(trimmed);
    }
  }
  return allowed;
}

function safeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strict Origin/Referer validation + double-submit CSRF token enforcement
 * on state-changing API requests that use cookie-based authentication.
 */
export function csrfProtection(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const allowedOrigins = getAllowedOrigins(req);
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  if (originHeader) {
    if (!allowedOrigins.has(originHeader)) {
      return res.status(403).json({
        error: 'Forbidden: cross-origin request rejected.',
        code: 'CSRF_ORIGIN_MISMATCH'
      });
    }
  } else if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!allowedOrigins.has(refOrigin)) {
        return res.status(403).json({
          error: 'Forbidden: invalid request referer.',
          code: 'CSRF_REFERER_MISMATCH'
        });
      }
    } catch {
      return res.status(403).json({
        error: 'Forbidden: malformed request referer.',
        code: 'CSRF_REFERER_INVALID'
      });
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const hasSessionCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
  if (hasSessionCookie) {
    const csrfCookie = cookies[CSRF_COOKIE_NAME];
    const csrfHeader = req.headers['x-csrf-token'];
    if (!csrfCookie || typeof csrfHeader !== 'string' || !safeEqualStrings(csrfCookie, csrfHeader)) {
      return res.status(403).json({
        error: 'Forbidden: missing or invalid CSRF token.',
        code: 'CSRF_TOKEN_INVALID'
      });
    }
  }

  return next();
}

export function createAuthMiddleware(db) {
  return (req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    const user = getSessionUser(db, rawToken);
    if (!user) {
      if (rawToken) {
        clearAuthCookies(req, res);
      }
      return res.status(401).json({
        error: 'Authentication required. Please log in.',
        code: 'UNAUTHORIZED'
      });
    }
    req.user = user;
    req.sessionToken = rawToken;
    return next();
  };
}
