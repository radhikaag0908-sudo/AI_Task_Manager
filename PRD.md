# Product Requirements Document (PRD)
## TaskFlow AI – AI-Powered Task Management Assistant

**Event:** Super 300 Promptathon, Department of Computer Engineering and Applications, GLA University
**Document status:** Draft for review

> **How to read the status labels.** Each feature carries a status. **Confirmed** means it appears in the implementation reports produced during development (code inspection, Phase 1 and Phase 2 reports). **Specified** means it is required by the project specification but was not confirmed in those reports and must be verified against the code before submission. **Planned** means it is future work and is not built.

---

## 1. Product Overview
TaskFlow AI is a full-stack web application that helps students and small project teams organize assignments, manage deadlines, prioritize tasks, break large assignments into smaller actionable subtasks, and track progress. It uses the Google Gemini API, called only from the backend, to suggest subtasks and task priorities. The user always reviews and approves AI output before it is saved.

**Technology summary**
| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, Tailwind CSS, React Router, Fetch API |
| Backend | Node.js, Express.js, JavaScript |
| Database | SQLite (persistent) |
| AI | Google Gemini API (backend only) |
| Configuration | dotenv environment variables |
| Deployment target | Render |

## 2. Problem Statement
Students and small project teams struggle to keep track of deadlines across several assignments. Large assignments feel overwhelming because it is unclear where to start, and it is hard to decide which task deserves attention first. Plain to-do lists store tasks but do not help plan the work or rank it.

## 3. Product Vision
A single, simple workspace where a user can see what is due, understand what matters most, and turn any large assignment into small, reviewable next steps, with AI assistance that supports the user's decisions instead of replacing them.

## 4. Target Users
- College and university students.
- Students managing multiple assignments at once.
- Small project teams collaborating on tasks.

## 5. User Needs and Goals
| User need | Product response |
|---|---|
| Know what is due and when | Due dates, Task Board, Today Focus |
| Decide what to do first | Priority levels, Priority Overview, AI priority recommendations |
| Make big tasks manageable | Subtasks, AI subtask breakdown |
| Share work in a team | Team members and subtask assignment |
| Keep personal data private | Login, sessions, per-user data isolation |
| Stay in control of AI | Every AI suggestion must be accepted or rejected by the user |

## 6. Product Objectives
1. Let users create, edit, view and delete tasks with due dates, priority and status.
2. Let users split tasks into subtasks manually or with Gemini AI.
3. Give users a clear view of unfinished work grouped by priority.
4. Offer AI priority recommendations that never change data without approval.
5. Let teams assign subtasks to team members.
6. Keep every user's data private and the application secure.
7. Deliver a working, deployed application with documented setup and tests.

## 7. Scope of the Project

**In scope**
- Account signup, login, logout and session handling.
- Task and subtask management.
- Four main pages: Task Board, New Task, Task Details, Today Focus (plus Login and Signup pages).
- AI subtask breakdown and AI priority recommendations using Gemini.
- Team members and subtask assignment, including smart assignment suggestions.
- Backend validation, authentication, authorization and CSRF protection.

**Out of scope**
- Native mobile apps.
- Real-time collaboration and shared workspaces between separate user accounts.
- Notifications, email reminders and calendar integration.
- Payments or subscriptions.
- Use of Supabase, Firebase or any other hosted database.

## 8. Functional Requirements

| ID | Requirement | Status |
|---|---|---|
| FR-1 | Users can sign up, log in and log out | Confirmed |
| FR-2 | Users can create, view, update and delete tasks | Confirmed |
| FR-3 | The system rejects a task with a blank title | Specified (verify test) |
| FR-4 | Tasks have title, description, due date, priority (low, medium, high, urgent) and status | Confirmed |
| FR-5 | Users can add, edit, complete and delete subtasks | Confirmed |
| FR-6 | Users can generate subtask suggestions with Gemini and review them before saving | Confirmed |
| FR-7 | The Task Board shows tasks by status with search and filters | Confirmed |
| FR-8 | The Task Board shows a Priority Overview of unfinished tasks in Urgent, High and Medium groups | Confirmed (implemented in Phase 2; final tests pending) |
| FR-9 | Users can request AI priority recommendations and accept or reject each one | Confirmed (implemented in Phase 2; final tests pending) |
| FR-10 | Today Focus shows tasks due today and overdue tasks with subtasks | Confirmed |
| FR-11 | Users can manage team members and assign subtasks | Specified (verify) |
| FR-12 | AI can suggest team members for generated subtasks | Specified (verify) |
| FR-13 | Team Overview shows total, completed, pending, overdue and unassigned subtasks | Specified (verify) |

## 9. Non-Functional Requirements
- **Security:** hashed passwords, HttpOnly session cookies, CSRF protection, user-level data isolation.
- **Privacy:** AI requests contain only task data, never email addresses or user IDs.
- **Reliability:** AI failures are handled with a clear error message; the rest of the app keeps working.
- **Performance:** AI requests have a timeout; AI priority requests are limited to 50 tasks per request with a per-user cooldown and rate limit.
- **Usability:** clean, professional interface with loading, error, success and empty states.
- **Responsiveness:** works on desktop, tablet and mobile.
- **Accessibility:** accessible forms and interactive elements.
- **Maintainability:** modular backend, reusable frontend components, separate frontend and backend responsibilities.
- **Persistence:** data survives page refresh and server restart.

## 10. Pages

### 10.1 Task Board
The central dashboard. Users can:
- View all their tasks and view them by status (Board and List views).
- Filter by status, priority and owner, and search tasks.
- See priority and due date on each task.
- Open task details, update status, and delete tasks.
- View completion progress.

**Priority Overview:** groups the user's unfinished tasks into Urgent, High and Medium, with a count per group and the task title and deadline under each group. Clicking a group filters the board. Completed tasks are excluded. It updates when tasks are created, edited, completed or deleted. Low-priority tasks stay available through the normal board and filters. It also contains the **Suggest Priorities with AI** button and the review panel (see section 13.2).

**Team Overview:** shows total, completed, pending, overdue and unassigned subtasks. *(Specified; verify.)*

### 10.2 New Task
A creation form with title, description, due date and time, priority and status. Required fields are validated and clear error messages are shown. Users can create subtasks manually or generate them with Gemini AI.

### 10.3 Task Details
Shows full task information, due date, priority, status, subtask list, subtask completion progress and the assigned team member. Users can edit the task, add, edit and delete subtasks, mark subtasks complete, change priority and status, and assign or reassign subtasks.

### 10.4 Today Focus
Shows tasks due today, overdue tasks and pending subtasks, with completion indicators and priority labels. Subtasks can be toggled directly.

*The Login and Signup pages support the four pages above and are described in section 11.*

## 11. User Authentication and Account Management
- **Signup:** name, email, password and confirm password with validation.
- **Login:** email and password with validation and error messages.
- **Logout** and a current-user endpoint to restore the session after a page refresh.
- **Passwords** are hashed with Node.js `crypto.scrypt` with a random salt and compared in constant time.
- **Sessions** use random tokens; only SHA-256 hashes are stored in SQLite with an expiry time. The cookie is HttpOnly and SameSite=Lax.
- **CSRF protection** uses Origin/Referer validation plus a double-submit `X-CSRF-Token`.
- **Protected routes:** unauthenticated users are redirected to Login, and expired sessions (HTTP 401) are handled by the frontend.

## 12. Task and Subtask Management
- **Task fields:** title (required), description, due date, priority, status.
- **Priorities:** low, medium, high, urgent. **Statuses** include done and unfinished states.
- **Subtask fields:** title, completion status, sequence, assigned team member.
- Subtasks belong to a task and are removed when the task is deleted.
- Each returned task includes its subtasks and completion counts.
- Users choose priority manually when creating or editing a task. This is always allowed, independent of AI.

## 13. Gemini AI Integration
Gemini is called from the backend only, using `GEMINI_API_KEY` and `GEMINI_MODEL` from environment variables. The key is never in frontend code. Both features use structured JSON output, and task text is treated as untrusted input.

### 13.1 AI Subtask Breakdown
- The user provides a task title and description.
- Gemini returns a sequence of small actionable steps.
- The user can review, edit, accept or reject suggestions before saving.
- The endpoint requires authentication.
- Status: **Confirmed.**

### 13.2 AI Priority Recommendations
- The user clicks **Suggest Priorities with AI** in the Priority Overview.
- The backend identifies the user from the session and loads up to 50 of that user's unfinished tasks itself. It does not trust task data sent by the browser.
- Gemini receives today's date and each task's title, description, deadline, current priority, status and subtask progress, and recommends Urgent, High or Medium with a short reason.
- The prompt tells Gemini to treat titles and descriptions as data, not instructions.
- The backend validates the response: valid JSON, task IDs belong to the user, no duplicates, allowed priority values, reason of reasonable length. Invalid items are dropped and valid ones kept.
- The review panel shows the **current** and **recommended** priority separately, with the reason. Each recommendation has its own **Accept** and **Reject** buttons.
- Priorities are never changed automatically. Accepting uses a dedicated endpoint with an `expectedPriority` check; if the task's priority changed in the meantime, the server returns 409 (`STALE_RECOMMENDATION`) and does not overwrite the newer value.
- A cooldown and per-user rate limit protect the API quota. If Gemini fails, the user sees a clear error and no substitute recommendations.
- This feature uses the real Gemini API; no mock is used.
- Status: **Confirmed (implemented; final tests pending).**

## 14. Team Collaboration and Smart Subtask Assignment
*Specified in the project requirements; verify against the code before submission.*
- Users can add, edit and delete team members (name, role, optional skills).
- Users can assign, reassign and view assigned subtasks.
- **Smart assignment:** AI breakdown can suggest a team member for each generated subtask, with an explanation, based on names, roles and skills. The user accepts or rejects each suggestion and can reassign manually. Nothing is saved without approval.
- If no team members exist, normal AI breakdown still works.
- Subtasks with no assignee remain valid and show as Unassigned.
- Deleting a team member does not delete their assigned subtasks.

## 15. User Workflows
1. **Sign up and log in:** register, log in, land on the Task Board.
2. **Create a task:** open New Task, fill the form, submit. A blank title shows an error and nothing is saved.
3. **AI subtask breakdown:** open a task or the New Task form, request suggestions, edit or reject items, then save the accepted ones.
4. **Priority overview:** view counts per group, click a group to filter the board.
5. **AI priority recommendations:** click Suggest Priorities with AI, review current vs recommended priority and reasons, accept or reject each one.
6. **Daily focus:** open Today Focus, tick off subtasks, update tasks.
7. **Team work:** add team members, assign subtasks, view assigned work. *(Specified.)*
8. **Log out:** the session ends and protected pages redirect to Login.

## 16. Data and Storage Requirements
SQLite with persistent storage and foreign keys.

| Table | Main fields |
|---|---|
| users | id, name, email, password hash, created time |
| tasks | id, user_id (ownership), owner_id (assignee label), title, description, due_at, priority, status |
| subtasks | id, task_id (cascade delete), title, completed, sequence, assigned team member id |
| sessions | hashed token, user, expiry |
| team_members | id, user/workspace id, name, role, skills, created time |

Schema changes use safe, additive migrations that preserve existing records. The AI priority feature required no schema change.

## 17. Security and Privacy Requirements
- Every task, subtask, team and AI endpoint requires authentication.
- **Permissions model:** all queries filter by `user_id` taken from the verified session. A user ID sent by the browser is never trusted. One user cannot read or change another user's data.
- Passwords are hashed; session tokens are stored hashed; authentication data is never returned in API responses.
- CSRF protection and origin validation on state-changing requests.
- The Gemini API key stays on the server and is not committed to Git.
- Only task content is sent to Gemini, never email or user ID.
- AI output is validated before use, and task text is treated as untrusted to reduce prompt injection risk.
- Production cookies must be secure.

## 18. Error Handling and Validation
- The backend validates all incoming data and returns appropriate HTTP status codes with readable messages.
- Blank task titles are rejected (form and server).
- 401 responses redirect the user to Login.
- 409 `STALE_RECOMMENDATION` protects manual priority changes.
- 429 `RATE_LIMITED` (with `Retry-After`) limits repeated AI priority requests.
- AI failures, timeouts and invalid responses show a friendly error with a retry option and never produce fake results.
- Backend errors are never silently ignored.

## 19. Testing and Acceptance Criteria

**Current evidence (from development reports):** 7 existing backend tests passed (`node --test server/tests/api.test.js`) and the production build (`vite build`) passed after the Priority Overview implementation. Tests for the new priority features, and a live Gemini and browser check, were planned for Phase 3. **Final results must be filled in after they are run.**

| # | Acceptance criterion | Result |
|---|---|---|
| 1 | A valid task is created and appears on the Task Board | To be recorded |
| 2 | A blank task title is rejected | To be recorded |
| 3 | Tasks can be edited and deleted | To be recorded |
| 4 | Subtasks can be created and completed | To be recorded |
| 5 | Gemini AI breakdown returns reviewable subtasks | To be recorded |
| 6 | AI priority recommendations are generated through Gemini | To be recorded |
| 7 | Accepting updates priority; rejecting leaves it unchanged | To be recorded |
| 8 | Priority Overview counts and groups are correct and update live | To be recorded |
| 9 | One user cannot access or modify another user's tasks or recommendations | To be recorded |
| 10 | Signup, login and logout work | To be recorded |
| 11 | A Gemini failure shows an error and no fake results | To be recorded |
| 12 | Data persists after refresh and server restart | To be recorded |
| 13 | Team member management and smart assignment work *(Specified)* | To be recorded |

## 20. Deployment and Environment Requirements
- **Target:** Render, with a production start command and the frontend production build served by Express.
- **Persistent SQLite storage** must be configured so data survives restarts.
- **Environment variables** (names only): `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), and any session or production settings required by the server. Variables must be set in Render; local `.env` values do not transfer automatically.
- Secure production cookies must be enabled.
- **Deployed URL:** to be added after deployment.

## 21. Future Scope
The following are **planned ideas, not implemented features**:
- Email or push reminders for upcoming deadlines.
- Calendar integration.
- Shared workspaces where several registered users collaborate on the same tasks.
- Drag-and-drop task reordering and a ranked priority list.
- Recurring tasks and task templates.
- Analytics on completed work over time.
- Dark mode.
- Native mobile apps.
