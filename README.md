# TaskFlow AI — AI Task Management Assistant

A full-stack, multi-user AI Task Management Assistant built for students and small project teams to organize assignments with deadlines, break large deliverables into reviewable subtasks, collaborate with team members, and review Gemini AI-powered priority and subtask assignment suggestions.

---

## Project Overview

TaskFlow AI combines personal and small-team coursework/project planning with two human-in-the-loop Google Gemini AI features:

- **AI Task Breakdown & Smart Subtask Assignment**: Breaks large assignments into concrete next steps and suggests matching teammates from the user's team roster (with explanations), requiring explicit user review before saving.
- **Priority Overview & AI-Powered Task Prioritization**: Organizes unfinished tasks by priority (`Urgent`, `High`, `Medium`) and generates Gemini AI priority recommendations with plain-English justifications that require individual **Accept** or **Reject** confirmation.

Every registered user receives an isolated, persistent SQLite workspace protected by asynchronous `crypto.scrypt` password hashing, `HttpOnly` session cookies, and CSRF validation.

---

## Problem Statement

Students and small project teams frequently struggle to manage multi-step assignments and shared deliverables:
- Large assignments are difficult to start without clear, sequential next steps.
- Team members lack visibility into who owns each subtask and how much pending or overdue work each teammate carries.
- Upcoming deadlines pile up without a dedicated daily focus or structured priority review.
- Unchecked AI automation can silently overwrite manual user decisions if suggestions are applied automatically.

---

## Project Objectives

1. Build a responsive SaaS-style web application with four core task management views (**Task Board**, **New Task**, **Task Details**, **Today Focus**) alongside **Login** and **Sign Up**.
2. Enforce strict user authentication, session expiration, CSRF protection, and per-user data ownership in SQLite.
3. Implement safe, non-destructive SQLite schema migrations that preserve existing task and subtask records.
4. Integrate the official Google Gemini API securely on the backend only, keeping all AI suggestions reviewable and non-destructive.
5. Provide real-time team workload tracking across total, completed, pending, and overdue subtasks.

---

## Key Features

- **User Authentication & Session Security**:
  - Sign Up (Full Name, Email Address, Password, Confirm Password), Login, and Logout.
  - Password visibility toggles, inline validation, duplicate email rejection (`409`), and persistent sessions across browser refreshes.
- **Task & Subtask Management**:
  - Create, edit, and delete tasks with deadlines, priorities (`low`, `medium`, `high`, `urgent`), and statuses (`todo`, `in_progress`, `done`).
  - Client- and server-side validation rejecting blank or whitespace-only task and subtask titles (`400`).
  - Add, edit, complete, reorder (`sequence`), and delete subtasks with cascading task deletion (`ON DELETE CASCADE`).
- **Priority Overview**:
  - Groups unfinished (`status != 'done'`) tasks into **Urgent**, **High**, and **Medium** with live task counts, deadlines, empty states, and click-to-filter integration on the Task Board.
  - Excludes completed tasks while preserving `low`-priority tasks in the main Task Board and priority filter dropdown.
- **Team Collaboration & Smart Subtask Assignment**:
  - Add, edit, and safely remove team members (Name, optional Role, optional Skills).
  - Assign, reassign, or leave subtasks unassigned manually; removing a team member sets `assigned_member_id = NULL` (`ON DELETE SET NULL`) so subtasks are never lost.
  - Live **Team Overview** showing each member's assigned, completed, pending, and overdue subtasks alongside an unassigned count.
- **Today Focus**:
  - Displays tasks due on the current calendar date alongside an Overdue section, assignee badges, and inline subtask check-off controls.

---

## AI Features and Gemini API Disclosure

TaskFlow AI uses the **official Google Gemini API** via the `@google/genai` SDK exclusively on the backend ([server/gemini.js](server/gemini.js)):

1. **AI Task Breakdown & Assignment Suggestions (`POST /api/ai/breakdown`)**:
   - Generates 4–7 (capped at 10) actionable subtasks from a task's title, description, deadline, and priority.
   - Loads the authenticated user's `team_members` from SQLite:
     - When **no team members exist**, runs standard subtask breakdown (`suggestedMemberId: null`).
     - When **team members exist**, suggests a matching `suggestedMemberId` (or `null` when no teammate fits) and a short `assignmentReason` per step.
   - Users can **Accept**, **Reject** (reset to Unassigned), edit step titles, or manually change assignees before saving.
2. **AI-Powered Priority Suggestions (`POST /api/ai/prioritize` & `POST /api/tasks/:id/priority/accept`)**:
   - Queries up to **50** unfinished tasks directly from SQLite for `req.user.id` (never trusting client-supplied tasks or sending user emails/IDs to Gemini).
   - Includes today's date, task details, and subtask progress with prompt-injection defenses and structured JSON schema validation (`Urgent`, `High`, `Medium`, max `300`-character explanation).
   - Retains valid partial recommendations while discarding unauthorized, duplicate, or malformed items.
   - Enforces a 5-second frontend button cooldown, per-user backend rate limiting (`429 RATE_LIMITED`), and atomic `expectedPriority` conflict checks (`409 STALE_RECOMMENDATION`) on Accept.
3. **No Mock AI**: When `GEMINI_API_KEY` is not configured, AI endpoints return HTTP `503` (`AI_NOT_CONFIGURED`) rather than simulated responses.
4. **Model, Fallback & Timeout**: Uses `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) with a 25-second timeout (`504 GEMINI_TIMEOUT`) and automatic `404`/`NOT_FOUND` fallback to `gemini-3.5-flash-lite`.

---

## Technology Stack

Verified against `package.json`, `package-lock.json`, and the local runtime:

| Layer | Technology & Version |
| --- | --- |
| **Runtime** | Node.js `v26.13.0` (built-in `node:sqlite`, `node:crypto`, `node:test`), npm `11.20.0` |
| **Frontend** | React `19.3.1`, React DOM `19.3.1`, React Router DOM `7.18.7`, Vite `6.4.6`, `@vitejs/plugin-react` `4.7.0`, Tailwind CSS `4.3.5`, `@tailwindcss/vite` `4.3.5`, Lucide React `0.511.0` |
| **Backend** | Express `5.3.0`, dotenv `16.6.1`, concurrently `9.2.5` (dev) |
| **Database** | SQLite via Node.js `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys enabled) |
| **AI Integration** | `@google/genai` `1.52.0` (Google Gemini API, backend-only) |

---

## Application Pages

| Route | Page | Access | Description |
| --- | --- | --- | --- |
| `/login` | **Login** | Public | Email/password authentication with visibility toggle and validation |
| `/signup` | **Sign Up** | Public | Account creation (`name`, `email`, `password`, `confirmPassword`) |
| `/` | **Task Board** | Protected | Metrics strip, **Priority Overview**, **Team Overview**, filters, Kanban Board & List views |
| `/tasks/new` | **New Task** | Protected | Validated task form, Gemini AI Breakdown with assignment review, manual subtask builder |
| `/tasks/:id` | **Task Details** | Protected | Task editing/deletion, Gemini AI Breakdown, subtask checklist with assignee dropdowns & sequence controls |
| `/today` | **Today Focus** | Protected | Tasks due today, overdue tasks section, and inline subtask completion toggles |

---

## Project Folder Structure

```text
AI_Task_Manager/
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── .env.example
├── .gitignore
├── README.md
├── server/
│   ├── app.js                # Express app, routes, ownership checks, rate limits, static serving
│   ├── auth.js               # Async crypto.scrypt hashing, SQLite sessions, HttpOnly cookies, CSRF checks
│   ├── db.js                 # SQLite schema initialization, safe migrations, programmatic seed helper
│   ├── gemini.js             # Gemini API calls, prompt-injection defenses, validators, timeout/fallback
│   ├── index.js              # Server entrypoint (dotenv + Express listener)
│   ├── validation.js         # Request body & field validators
│   ├── data/                 # Runtime SQLite database & pre-migration backups (gitignored)
│   └── tests/
│       └── api.test.js       # Automated unit & HTTP integration tests (14 tests across 3 suites)
└── src/
    ├── App.jsx               # Router, auth bootstrap, protected routes, logout error handling
    ├── index.css             # Tailwind CSS v4 stylesheet
    ├── main.jsx              # React root mount
    ├── api/
    │   └── client.js         # Fetch client with credentials, X-CSRF-Token header, and 401 handler
    ├── components/
    │   ├── AIBreakdownPanel.jsx
    │   ├── AppShell.jsx
    │   ├── Badges.jsx
    │   ├── PriorityOverview.jsx
    │   ├── TaskCard.jsx
    │   ├── TeamMembersModal.jsx
    │   └── TeamOverview.jsx
    └── pages/
        ├── LoginPage.jsx
        ├── NewTaskPage.jsx
        ├── SignupPage.jsx
        ├── TaskBoardPage.jsx
        ├── TaskDetailsPage.jsx
        └── TodayFocusPage.jsx
```

---

## Prerequisites

- **Node.js**: v22+ (with built-in `node:sqlite`; tested on `v26.13.0`)
- **npm**: v10+ (tested on `11.20.0`)
- **Google Gemini API key** from Google AI Studio for live AI features

---

## Installation and Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/radhikaag0908-sudo/AI_Task_Manager.git
   cd AI_Task_Manager
   ```
2. Install project dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file from `.env.example` and add your `GEMINI_API_KEY`:
   ```bash
   # Linux / macOS
   cp .env.example .env
   ```
   ```powershell
   # Windows PowerShell
   Copy-Item .env.example .env
   ```

---

## Environment Variables

All environment variables are read exclusively on the backend (`server/`) and documented in `.env.example`:

| Variable | Default / Example | Required | Purpose |
| --- | --- | --- | --- |
| `PORT` | `3001` | No | Express server port |
| `NODE_ENV` | `development` | No | Node environment (`development` or `production`) |
| `DB_PATH` | `./server/data/tasks.db` | No | SQLite database file path |
| `SESSION_TTL_HOURS` | `24` | No | Session lifetime in hours |
| `COOKIE_SECURE` | *(unset)* | No | Optional `'true'`/`'false'` override; auto-detects HTTPS (`req.secure` / `X-Forwarded-Proto: https`) when unset |
| `ALLOWED_ORIGINS` | *(unset)* | No | Optional comma-separated list of extra trusted origins for CSRF checks |
| `GEMINI_API_KEY` | *(empty in `.env.example`)* | For AI | Google Gemini API key (never committed or exposed to frontend) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | No | Gemini model ID used for breakdown and prioritization |

---

## How to Run the Project Locally

### Development Mode (Frontend + Backend)
Starts the Express API (`http://localhost:3001`) and Vite dev server (`http://localhost:5173`) together using `concurrently`:
```bash
npm run dev
```
> In `vite.config.js`, `/api` proxies to `http://localhost:3001` with `changeOrigin: false` and `xfwd: true` so browser `Origin` headers match `Host` under strict CSRF validation.

Individual scripts in `package.json`:
- `npm run dev:server` — `node --watch server/index.js`
- `npm run dev:client` — `vite`

### Production Mode
1. Build the frontend bundle into `dist/`:
   ```bash
   npm run build
   ```
2. Start the Express server (serves both `/api/*` and `dist/`):
   ```bash
   npm start
   ```
   Open `http://localhost:3001`.

---

## Database Design and Data Storage

SQLite (`node:sqlite`, `PRAGMA foreign_keys = ON`, `WAL` mode) initializes automatically on startup via `initDatabase()` in `server/db.js` inside an atomic `BEGIN IMMEDIATE ... COMMIT` transaction:

- **`users`**: `(id, name, email [UNIQUE COLLATE NOCASE], password_hash, created_at)`
- **`sessions`**: `(id [SHA-256 token hash], user_id -> users.id ON DELETE CASCADE, expires_at, created_at)`
- **`team_members`**: `(id, user_id -> users.id ON DELETE CASCADE, name, role, skills, created_at)`
- **`tasks`**: `(id, user_id -> users.id ON DELETE CASCADE, owner_id, title, description, due_at, priority, status)`
- **`subtasks`**: `(id, task_id -> tasks.id ON DELETE CASCADE, title, completed, sequence, assigned_member_id -> team_members.id ON DELETE SET NULL)`

### Database Seeding & Migrations
- **No CLI seed script**: `package.json` has no separate seed script. `server/index.js` calls `createApp({ ..., seed: false })`, so new databases and newly registered user accounts start empty without demo tasks. (`seedInitialData()` in `server/db.js` only runs when `initDatabase(..., { seed: true })` is invoked programmatically on a newly created database file, such as during tests.)
- **Non-destructive migrations**: `initDatabase()` checks `PRAGMA table_info(tasks)` and `PRAGMA table_info(subtasks)` and safely applies missing `user_id` and `assigned_member_id` columns via `ALTER TABLE`, keeping existing tasks intact (`user_id = NULL` for pre-auth legacy/demo rows) and existing subtasks `Unassigned` (`assigned_member_id = NULL`).

---

## Authentication, Authorization and User Data Isolation

- **Password Hashing**: `hashPassword` and `verifyPassword` in `server/auth.js` use asynchronous `crypto.scrypt` with random 16-byte salts and constant-time `crypto.timingSafeEqual`. Plain-text passwords are never stored.
- **Sessions & Cookies**: Login/signup creates a 32-byte random token, stores its SHA-256 hash in SQLite `sessions`, and sets an `HttpOnly; SameSite=Lax` cookie (`taskflow_session`). Expired sessions are removed and rejected with `401`.
- **CSRF Protection**: `csrfProtection` validates `Origin`/`Referer` strictly against the host (plus `ALLOWED_ORIGINS`) and verifies the `X-CSRF-Token` header against the `taskflow_csrf` cookie via `crypto.timingSafeEqual` on state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Per-User Ownership**: `requireAuth` derives `req.user.id` strictly from the verified session. Every task, subtask, team member, and AI query scopes SQL statements by `user_id = req.user.id` and verifies `team_members` ownership before assigning subtasks.

---

## API Overview

### Public Health & Authentication Routes
- `GET /api/health` — Returns `{ ok, database, aiProvider, aiConfigured, aiModel }`
- `GET /api/auth/csrf` — Issues/returns `csrfToken`
- `GET /api/auth/me` — Returns `{ user, csrfToken }` or `401`
- `POST /api/auth/signup` — Registers user (`409` on duplicate email) and sets auth cookies
- `POST /api/auth/login` — Authenticates user (`401` on invalid credentials) and sets auth cookies
- `POST /api/auth/logout` — Deletes session row and clears auth cookies

### Protected Routes (`401` if unauthenticated, `403` on CSRF failure)
- **Tasks**:
  - `GET /api/tasks` (supports `?status=`, `?priority=`, `?owner=`, `?q=`, `?due=today&localDate=YYYY-MM-DD`)
  - `GET /api/tasks/:id`
  - `POST /api/tasks`
  - `PATCH /api/tasks/:id`
  - `DELETE /api/tasks/:id`
  - `POST /api/tasks/:id/priority/accept` (`409 STALE_RECOMMENDATION` on priority mismatch or completed task)
- **Subtasks**:
  - `POST /api/tasks/:id/subtasks`
  - `POST /api/tasks/:id/subtasks/batch`
  - `PATCH /api/tasks/:id/subtasks/reorder`
  - `PATCH /api/subtasks/:id`
  - `DELETE /api/subtasks/:id`
- **Team Members**:
  - `GET /api/team-members` (includes per-member and unassigned subtask workload counts)
  - `POST /api/team-members`
  - `PATCH /api/team-members/:id`
  - `DELETE /api/team-members/:id`
- **Gemini AI**:
  - `POST /api/ai/breakdown`
  - `POST /api/ai/prioritize` (5-second per-user cooldown + per-minute rate limit returning `429 RATE_LIMITED`)
- **Production SPA Fallback**: `GET /{*splat}` serves `dist/index.html` when `dist/` exists (for non-`/api/` routes).

---

## Testing Instructions and Actual Test Results

Run the automated test suite and production build:
```bash
npm test
npm run build
```

1. **Automated Tests (`npm test` -> `node --test server/tests/api.test.js`)**: **14/14 passed** across 3 suites (`0` failed, `0` skipped):
   - *Database Migration, Auth, Isolation & Task API* (**7/7 passed**): pre-auth migration preservation, `401` unauthenticated rejection, signup validation & duplicate `409` & `scrypt` hashing, login/bad-credentials/logout/session expiration, CSRF `Origin` & `X-CSRF-Token` `403` checks, User A vs. User B isolation, and unconfigured AI key `503` handling.
   - *Priority Overview & AI-Powered Task Prioritization* (**4/4 passed**): prompt-injection-safe prompts + 50-task cap + PII exclusion, strict JSON/priority/ID/duplicate/`300`-char reason validation + partial recommendation filtering, `404` model fallback & timeout (`504 GEMINI_TIMEOUT`), and low-priority/accept/stale-`409`/completed-`409`/rate-limit (`429`) checks.
   - *Team Collaboration & Smart Subtask Assignment* (**3/3 passed**): pre-team `assigned_member_id = NULL` migration, Gemini assignment suggestion validation & unauthorized member ID coercion, and team CRUD, cross-user isolation, `ON DELETE SET NULL`, workload counts, and breakdown integration.
2. **Production Build (`npm run build` -> `vite build`)**: **Passed** (`1655` modules transformed, outputting `dist/index.html`, CSS, and JS bundles).
3. **Live Gemini API Verification**: Executed live HTTP requests against `gemini-3.5-flash-lite` confirming `POST /api/ai/breakdown` (both with and without team members) and `POST /api/ai/prioritize` return live Gemini responses without mock fallbacks.
4. **Interactive Chrome Browser E2E Verification (`http://localhost:5173/`)**: Verified signup, login, logout, browser refresh persistence, Team Management (add/edit/remove), Team Overview live workload counts, `ON DELETE SET NULL` safety, blank-title rejection, Gemini Breakdown with assignment Accept/Reject/Override, Task Details subtask CRUD, Priority Overview counts & filtering, Gemini AI Prioritization Accept/Reject, Today Focus, `0` console errors, and `0` unexpected `4xx`/`5xx` responses.
5. **Code-Inspection-Only Check**: Error-banner behavior on a simulated HTTP `500` logout failure (`logoutError` in `src/App.jsx` and `src/components/AppShell.jsx`) was verified by code inspection (and normal `200`/`401` logout flows were verified live), because the built-in browser tool prohibits `page.route()` and `page.evaluate()`.

---

## Deployment Preparation

TaskFlow AI is configured to build into `dist/` (`npm run build`) and run as a single Node/Express process (`npm start`) serving both the API and static frontend.

### Render Deployment & SQLite Persistent Disk Requirements
Because users, sessions, team members, tasks, and subtasks are stored in SQLite (`DB_PATH`), **a Render Persistent Disk is required**:

1. **Why a Persistent Disk is needed**: Render's default container filesystem is ephemeral and resets on every deploy, restart, or spin-down—which would erase `./server/data/tasks.db`.
2. **Render Web Service Configuration**:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Persistent Disk**: Attach a Render Disk mounted at `/var/data` (or another persistent mount path).
   - **Environment Variables**:
     - `NODE_ENV=production`
     - `DB_PATH=/var/data/tasks.db`
     - `GEMINI_API_KEY=<your-gemini-api-key>`
     - `GEMINI_MODEL=gemini-3.5-flash-lite`
     - `SESSION_TTL_HOURS=24`
     - *(Optional)* `ALLOWED_ORIGINS=https://<your-service>.onrender.com`
3. **Scaling Note**: SQLite on a persistent disk supports a **single web service instance** (do not scale horizontally across multiple instances sharing a local SQLite file).

---

## Security Considerations

- `.env`, `server/data/*.db`, `server/data/*.db-shm`, `server/data/*.db-wal`, `dist/`, `node_modules/`, and `*.log` are excluded in `.gitignore`.
- `GEMINI_API_KEY` is never referenced in `src/` or bundled into `dist/`.
- User emails, password hashes, and session tokens are never sent to Gemini or printed to logs.
- User-entered task and team member fields are explicitly marked as untrusted data in Gemini prompts, and all Gemini responses are validated on the backend before returning to the UI.
- AI suggestions never overwrite task priorities or subtask assignments without explicit user confirmation.

---

## Related Documentation

Planned companion documentation files (not yet present in the repository):
- `PRD.md` — Product Requirements Document
- `FRONTEND.md` — Frontend Architecture & Component Guide
- `BACKEND.md` — Backend API, Database & Security Guide
