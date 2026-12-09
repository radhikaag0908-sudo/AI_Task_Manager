import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sun,
  PlusCircle,
  Check,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  User
} from 'lucide-react';
import { api, extractLocalDate, getLocalTodayDateString } from '../api/client.js';
import { DueDateBadge, PriorityBadge, StatusBadge } from '../components/Badges.jsx';

export function TodayFocusPage() {
  const [todayTasks, setTodayTasks] = useState([]);
  const [overdueTasks, setOverdueTasks] = useState([]);
  const [hasAnyTasks, setHasAnyTasks] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const today = getLocalTodayDateString();
  const formattedDate = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });

  async function loadToday() {
    setLoading(true);
    setError('');
    try {
      const [todayRes, allRes] = await Promise.all([
        api.listTasks({ due: 'today', localDate: today }),
        api.listTasks()
      ]);
      setTodayTasks(todayRes.tasks || []);
      const allList = allRes.tasks || [];
      setHasAnyTasks(allList.length > 0);

      const overdue = allList.filter((t) => {
        if (t.status === 'done' || !t.due_at) return false;
        const d = extractLocalDate(t.due_at);
        return Boolean(d && d < today);
      });
      setOverdueTasks(overdue);
    } catch (err) {
      setError(err.message || 'Failed to load Today Focus tasks.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadToday();
  }, []);

  async function handleToggleSubtask(sub) {
    try {
      const res = await api.updateSubtask(sub.id, { completed: !sub.completed });
      setTodayTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
      setOverdueTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
    } catch (err) {
      setError(err.message || 'Could not update subtask.');
    }
  }

  async function handleStatusChange(taskId, status) {
    try {
      const res = await api.updateTask(taskId, { status });
      setTodayTasks((prev) => prev.map((t) => (t.id === taskId ? res.task : t)));
      setOverdueTasks((prev) =>
        status === 'done'
          ? prev.filter((t) => t.id !== taskId)
          : prev.map((t) => (t.id === taskId ? res.task : t))
      );
    } catch (err) {
      setError(err.message || 'Could not update status.');
    }
  }

  const summary = useMemo(() => {
    const totalTasks = todayTasks.length;
    const completedTasks = todayTasks.filter((t) => t.status === 'done').length;
    const totalSteps = todayTasks.reduce((acc, t) => acc + (t.total_subtasks || 0), 0);
    const completedSteps = todayTasks.reduce((acc, t) => acc + (t.completed_subtasks || 0), 0);
    return { totalTasks, completedTasks, totalSteps, completedSteps };
  }, [todayTasks]);

  function renderFocusCard(task, isOverdue = false) {
    const subs = task.subtasks || [];
    return (
      <article
        key={task.id}
        className={`rounded-2xl border bg-white p-5 shadow-xs space-y-4 ${
          isOverdue ? 'border-rose-200' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <PriorityBadge priority={task.priority} />
              <StatusBadge status={task.status} />
              <DueDateBadge dueAt={task.due_at} status={task.status} />
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                <User className="h-3 w-3 text-slate-400" />
                {task.owner_id}
              </span>
            </div>
            <Link
              to={`/tasks/${task.id}`}
              className="block text-lg font-bold text-slate-900 hover:text-indigo-700"
            >
              {task.title}
            </Link>
            {task.description && (
              <p className="text-sm text-slate-600">{task.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label={`Status for ${task.title}`}
              value={task.status}
              onChange={(e) => handleStatusChange(task.id, e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
            <Link
              to={`/tasks/${task.id}`}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
            >
              Details
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {subs.length > 0 && (
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Next Steps ({task.completed_subtasks}/{task.total_subtasks})
            </p>
            <ul className="space-y-1.5">
              {subs.map((sub) => (
                <li key={sub.id} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleSubtask(sub)}
                    aria-label={`Toggle "${sub.title}"`}
                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${
                      sub.completed
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white text-transparent hover:border-indigo-500'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <span
                    className={`text-sm ${
                      sub.completed ? 'line-through text-slate-400' : 'text-slate-700'
                    }`}
                  >
                    {sub.title}
                  </span>
                  {sub.assigned_member_name && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 shrink-0">
                      <User className="h-3 w-3" />
                      {sub.assigned_member_name}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 mb-2">
            <Sun className="h-3.5 w-3.5 text-amber-500" />
            {formattedDate}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Today Focus</h1>
          <p className="mt-1 text-sm text-slate-600">
            Stay locked on today&apos;s deadlines and check off next steps without distractions.
          </p>
        </div>

        <Link
          to="/tasks/new"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 self-start sm:self-auto"
        >
          <PlusCircle className="h-4 w-4" />
          New Task
        </Link>
      </div>

      {/* Today Progress Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Tasks Due Today</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{summary.totalTasks}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Completed Today</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600">
            {summary.completedTasks}/{summary.totalTasks}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Subtasks Checked Off</p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-600">
            {summary.completedSteps}/{summary.totalSteps}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">Due Today</h2>
            {todayTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {hasAnyTasks
                    ? 'Nothing due today'
                    : 'Welcome to TaskFlow AI! Create your first task to get started.'}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {hasAnyTasks
                    ? "Create a task with today's deadline or review upcoming work on your Task Board."
                    : 'Create your first task with a deadline and break it down into smaller steps.'}
                </p>
                <div className="mt-4 flex justify-center gap-2.5">
                  <Link
                    to="/tasks/new"
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    {hasAnyTasks ? 'Add Task for Today' : 'Create Your First Task'}
                  </Link>
                  <Link
                    to="/"
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    View Task Board
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {todayTasks.map((t) => renderFocusCard(t, false))}
              </div>
            )}
          </section>

          {overdueTasks.length > 0 && (
            <section className="space-y-3 pt-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600" />
                <h2 className="text-base font-bold text-rose-700">
                  Overdue Tasks ({overdueTasks.length})
                </h2>
              </div>
              <div className="space-y-4">
                {overdueTasks.map((t) => renderFocusCard(t, true))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
