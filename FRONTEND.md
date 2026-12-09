# FRONTEND: TaskFlow AI – AI-Powered Task Management Assistant

## 1. Overview
TaskFlow AI helps students and small project teams organize assignments, manage deadlines, prioritize tasks, break large assignments into smaller actionable subtasks, and track progress. The frontend must be functional, not a static UI prototype.

**Target users:** college and university students, students managing multiple assignments, and small project teams.

## 2. Technology Stack
- React.js
- Vite
- JavaScript
- Tailwind CSS
- React Router (navigation)
- Fetch API (backend communication)

## 3. Design Requirements
- Clean, professional, modern SaaS-style interface
- Indigo and Slate colour palette
- Clean dashboard layout
- Consistent typography and spacing
- Responsive on desktop, tablet and mobile
- Reusable React components
- Loading, error, success and empty states
- Clear visual hierarchy
- Accessible forms and interactive elements
- Avoid unnecessary animations, cluttered layouts and excessive gradients

## 4. Project Structure (frontend)
```
src/
  components/
  pages/
  api/
```
Configuration files and environment examples stay in the project root. Frontend and backend remain separate.

## 5. Pages

### 5.1 Task Board
A central dashboard where users can:
- View all their tasks
- View tasks according to their status
- Filter and search tasks
- See task priority and due dates
- Open task details
- Update task status
- Delete tasks
- View completion progress

**Priority Overview:** groups unfinished tasks into Urgent, High and Medium. Low-priority tasks remain accessible through the normal task board and filters.

**Team Overview:** shows total subtasks, completed subtasks, pending subtasks, overdue subtasks and unassigned subtasks.

### 5.2 New Task
A task creation form with:
- Task title
- Description
- Due date and time
- Priority
- Task status

Required fields are validated and understandable error messages are displayed. Users can create subtasks manually or generate them using Gemini AI.

### 5.3 Task Details
Displays:
- Complete task information
- Due date
- Priority
- Status
- Subtask list
- Subtask completion progress
- Assigned team member

Users can:
- Edit task information
- Add, edit and delete subtasks
- Mark subtasks completed
- Change task priority and status
- Assign or reassign subtasks to team members

### 5.4 Today Focus
Displays tasks and subtasks relevant to the current day:
- Due today tasks
- Overdue tasks
- Pending subtasks
- Completion indicators
- Priority labels

### 5.5 Login
- Email
- Password
- Form validation
- Error handling
- Login button
- Link to signup

### 5.6 Signup
- Name
- Email
- Password
- Confirm password
- Form validation
- Link to login

## 6. Components
Reusable components include:
- AppShell
- TaskCard
- Badges
- AIBreakdownPanel
- PriorityOverview
- TeamOverview
- TeamMembersModal

Page-specific logic stays inside the appropriate page components.

## 7. AI Features in the Interface

### 7.1 AI Subtask Breakdown
- The user provides a task title and description.
- Gemini returns structured, sequenced suggestions.
- Users can review, edit, accept or reject suggestions before saving them.

### 7.2 AI Priority Suggestions
- Recommendations are Urgent, High or Medium, each with an explanation.
- Users individually accept or reject each recommendation.
- Priorities are never changed automatically without user approval.

### 7.3 Team Collaboration and Smart Subtask Assignment
- Users can add, edit and delete team members (name, role, optional skills) through the team members modal.
- Users can assign, reassign and view assigned work.
- AI breakdown can suggest a team member for each generated subtask, with an explanation. Users can accept or reject each suggestion and can reassign manually.
- AI assignments are not saved without user approval.
- If no team members exist, the normal AI breakdown still works.
- Subtasks without an assigned member remain valid and display as **Unassigned**.

## 8. Authentication (frontend)
- Protected routes
- Unauthenticated users are redirected to login
- The signed-in user's information is displayed
- Logout functionality
- The authenticated session is restored after a page refresh
- Expired sessions are handled correctly

## 9. API Integration
A centralized API client that:
- Communicates with the Express backend
- Uses same-origin API requests
- Includes credentials when required for session cookies
- Handles JSON responses
- Handles validation errors
- Handles 401 unauthorized responses
- Handles CSRF protection
- Displays appropriate loading and error states

Passwords, API keys and session tokens are never stored in frontend source code.
