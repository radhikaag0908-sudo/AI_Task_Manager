# TaskFlow AI — AI Task Management Assistant

A full-stack, multi-user task management assistant designed for students and small project teams to organize assignments with deadlines, track progress, and break large deliverables into small, reviewable subtasks powered by the Google Gemini API.

## Features

- **User Authentication & Isolation**:
  - Sign Up (Full Name, Email, Password, Confirm Password), Login, and Logout.
  - Passwords hashed asynchronously using Node.js `crypto.scrypt` with random per-user 16-byte salts and constant-time `crypto.timingSafeEqual` verification.
  - Persistent server-side sessions in SQLite (`sessions` table) using SHA-256 hashed tokens and `HttpOnly`, `SameSite=Lax` cookies with configurable expiration.
  - CSRF protection combining strict `Origin`/`Referer` validation and double-submit `X-CSRF-Token` headers (`taskflow_csrf` cookie) on all state-changing requests.
  - Strict per-user data isolation: every task, subtask, and Gemini AI breakdown call requires an authenticated session and scopes all queries/mutations to `tasks.user_id = req.user.id`.
- **Protected Application Pages**:
  - **Task Board (`/`)**: Summary metrics, search, status/priority/owner filters, Kanban Board & List views, quick status updates, and delete confirmation. Newly registered users start with an empty Task Board and a `"Welcome to TaskFlow AI! Create your first task to get started."` prompt.
  - **New Task (`/tasks/new`)**: Validated task creation form (rejects blank titles), manual subtask builder with sequence ordering, and integrated Gemini AI Task Breakdown Assistant.
  - **Task Details (`/tasks/:id`)**: Full task editing, deadline/priority/status management, subtask checklist (toggle completion, add, edit, reorder sequence, delete), and Gemini AI subtask generation.
  - **Today Focus (`/today`)**: Highlights the authenticated user's tasks due today alongside an overdue attention section and inline subtask check-off controls. Initially empty for newly registered users.
- **Persistent SQLite Database** (`node:sqlite`):
  - `users(id, name, email, password_hash, created_at)`
  - `sessions(id, user_id, expires_at, created_at)`
  - `tasks(id, user_id, owner_id, title, description, due_at, priority, status)`
  - `subtasks(id, task_id, title, completed, sequence)` with foreign-key `ON DELETE CASCADE`.
- **Google Gemini API Integration (Backend-Only)**:
  - `POST /api/ai/breakdown` uses `@google/genai` on the server with `GEMINI_API_KEY` (never exposed to the client) and `GEMINI_MODEL=gemini-3.5-flash-lite` (with automatic fallback if an older model returns `404`).

## Prerequisites

- Node.js v22+ (tested on Node.js `v26.13.0`)
- npm

## Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the project root (based on `.env.example`):
   ```env
   PORT=3001
   NODE_ENV=development
   DB_PATH=./server/data/tasks.db
   SESSION_TTL_HOURS=24
   # COOKIE_SECURE=true
   # ALLOWED_ORIGINS=https://your-app.onrender.com
   GEMINI_API_KEY=your_google_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

   - `GEMINI_API_KEY`: Required for live AI task breakdowns. Stored only in `.env` (gitignored) and never bundled into `src/` or `dist/`.
   - `GEMINI_MODEL`: Defaults to `gemini-3.5-flash-lite`.
   - `SESSION_TTL_HOURS`: Session lifetime in hours (defaults to `24`).
   - `COOKIE_SECURE`: Optional override (`true`/`false`). When omitted, cookies automatically set `Secure` when `req.secure` or `X-Forwarded-Proto: https` is present.
   - `ALLOWED_ORIGINS`: Optional comma-separated list of extra trusted origins for CSRF checks behind custom reverse proxies.

## Database Migration & Recovery

When upgrading an existing pre-auth `tasks.db`:

1. `initDatabase()` in `server/db.js` runs inside a `BEGIN IMMEDIATE ... COMMIT` transaction.
2. It creates `users` and `sessions`, checks `PRAGMA table_info(tasks)`, and safely runs `ALTER TABLE tasks ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE` if missing, preserving all existing `tasks` and `subtasks` rows and foreign-key constraints.
3. Legacy/demo rows keep `user_id = NULL` so newly registered users never inherit or see demo records.
4. **Recovery**: A pre-migration snapshot was saved to `server/data/tasks.pre-auth.backup.db`. To roll back, stop the server, replace `server/data/tasks.db` with the backup file (and remove any stale `-wal`/`-shm` files), and restart.

## User Permissions

- **Public endpoints**: `GET /api/health`, `GET /api/auth/csrf`, `GET /api/auth/me`, `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`.
- **Authenticated-only endpoints (`401` if unauthenticated)**: All `/api/tasks*`, `/api/subtasks*`, and `/api/ai/breakdown` routes.
- **Ownership enforcement**: User IDs are derived exclusively from the verified `taskflow_session` cookie on the server (`req.user.id`). Cross-user access returns `404`.

## Running Locally

### Development Mode (Vite HMR + Express API)
```bash
npm run dev
```
- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:3001`

### Production Mode
```bash
npm run build
npm start
```
Open `http://localhost:3001`.

## Deployment on Render (SQLite Persistence Requirements)

Because TaskFlow AI stores users, active login sessions, tasks, and subtasks in SQLite (`DB_PATH`), **a Persistent Disk is required on Render**:

1. **Why a Persistent Disk is needed**: Render's default web service filesystem is **ephemeral**—every redeploy, restart, or spin-down wipes local files, which would erase all user accounts, sessions, and tasks stored in `./server/data/tasks.db`.
2. **Render Configuration**:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Persistent Disk**: Attach a Render Disk (for example, mount path `/var/data`) to the web service.
   - **Environment Variables**:
     - `NODE_ENV=production`
     - `DB_PATH=/var/data/tasks.db`
     - `GEMINI_API_KEY=<your-key>`
     - `GEMINI_MODEL=gemini-3.5-flash-lite`
     - `SESSION_TTL_HOURS=24`
     - (Optional) `ALLOWED_ORIGINS=https://<your-service>.onrender.com`
3. **Scaling note**: SQLite with a Render Persistent Disk supports **1 web service instance** (do not scale horizontally across multiple instances sharing a local SQLite file; migrate to PostgreSQL if multi-instance scaling is needed later).

## Running Automated Tests

```bash
npm test
```
