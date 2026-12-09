# BACKEND: TaskFlow AI – AI-Powered Task Management Assistant

## 1. Overview
The backend serves the TaskFlow AI frontend and provides authentication, task and subtask management, team collaboration and Gemini-powered AI features. It must be functional, secure and kept separate from the frontend.

## 2. Technology Stack
- Node.js
- Express.js
- SQLite (persistent storage)
- JavaScript
- Google Gemini API
- dotenv for environment configuration

The backend uses a modular architecture. Supabase, Firebase and any alternative database migration are not used.

## 3. Project Structure (backend)
```
server/
  tests/
  data/
```
Configuration files and environment examples stay in the project root.

## 4. Database Design
Persistent SQLite storage with proper relationships, foreign keys and indexes. Schema changes use safe, additive migrations that preserve existing records.

### Users
- User ID
- Name
- Email
- Password hash
- Account creation information

### Tasks
- Task ID
- Owner/User ID
- Title
- Description
- Due date
- Priority
- Status

### Subtasks
- Subtask ID
- Task ID
- Title
- Completion status
- Sequence
- Assigned team member ID

### Sessions
- Hashed session tokens
- Expiry information

### Team Members
- Team member ID
- User/workspace ID
- Name
- Role
- Skills
- Creation timestamp

## 5. Task Management APIs
REST endpoints for:
- Creating tasks
- Retrieving tasks
- Retrieving individual tasks
- Updating tasks
- Deleting tasks
- Creating subtasks
- Updating subtasks
- Completing subtasks
- Deleting subtasks

All incoming data is validated on the backend. Invalid requests are rejected with appropriate HTTP status codes and understandable error messages.

## 6. Authentication and Authorization
- User signup
- User login
- User logout
- Current-user/session endpoint
- Password hashing using Node.js `crypto.scrypt`
- Secure session management
- HttpOnly session cookies
- Session expiration
- CSRF protection
- Origin validation

All protected task, subtask, team and AI endpoints require authentication.

Users can only access their own tasks and team members. Ownership is always derived from the authenticated session, never from a user ID supplied by the frontend.

## 7. Gemini AI Integration
Gemini is integrated through the backend only.

**Environment variables:**
```
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```
The Gemini API key is never exposed in frontend code or committed to GitHub.

### Feature A: AI Subtask Breakdown
- Input: task title and description.
- Gemini understands the task, breaks it into smaller actionable steps, and returns structured suggestions in an appropriate sequence.
- Users review, edit, accept or reject suggestions before they are saved.

### Feature B: AI Priority Suggestions
- Gemini analyses the user's unfinished tasks, considering deadlines, descriptions, existing priority, status and subtask completion progress.
- It returns structured recommendations with explanations.
- Supported recommendations: Urgent, High, Medium. Low-priority tasks remain supported by the normal task management system.
- Users individually accept or reject each recommendation.
- Priorities are never changed automatically without user approval.
- AI responses are validated before use.

## 8. Team Collaboration
Team member management supports:
- Adding team members
- Editing team member details
- Deleting team members
- Assigning subtasks
- Reassigning subtasks
- Viewing assigned work

Team member information includes name, role and optional skills.

### Smart Subtask Assignment
AI breakdown is extended to suggest suitable team members for generated subtasks, considering member names, roles and skills. For each suggestion:
- The suggested member is returned.
- An explanation of why the member is suitable is provided.
- Users can accept or reject the suggestion.
- Users can manually reassign.

Rules:
- AI assignments are not saved without user approval.
- If no team members exist, normal AI breakdown continues to work.
- Existing subtasks without an assigned member remain valid and display as Unassigned.
- Deleting a team member does not delete their assigned subtasks.

## 9. Security and Data Validation
- Backend input validation
- Authentication middleware
- Authorization checks
- User-level data isolation
- Secure password hashing
- CSRF protection
- Secure session cookies
- Safe database queries
- Environment variable protection
- Appropriate error handling

Sensitive authentication information is never returned in API responses. AI-generated content and user-provided text are treated as untrusted input.

## 10. Testing Requirements
The following are verified:
1. Valid task creation
2. Empty task title rejection
3. Task editing and deletion
4. Subtask creation and completion
5. Gemini AI breakdown
6. AI priority recommendations
7. Accepting and rejecting recommendations
8. Team member creation and management
9. Smart subtask assignment
10. Authentication and logout
11. User data isolation
12. Data persistence after refresh and server restart

Automated tests (in `server/tests/`) and production builds are run, and discovered issues are fixed before the implementation is declared complete.

## 11. Deployment (Render)
- Production start command
- Correct frontend production build
- Express serving the production frontend
- Persistent SQLite storage
- Environment variables configured through Render
- Secure production cookies
- Gemini API key configured on the server

Local `.env` values are not assumed to transfer to Render.

## 12. Development Rules
- Frontend and backend responsibilities stay separate.
- No fake task data is hardcoded as real user data.
- API keys and credentials are never exposed.
- No unnecessary dependencies are introduced.
- Existing working functionality is preserved when modifying the application.
- Every important user action is validated.
- Backend errors are never silently ignored.
