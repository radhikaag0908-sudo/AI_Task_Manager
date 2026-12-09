import { Link } from 'react-router-dom';
import { ArrowRight, Trash2, User, ListChecks } from 'lucide-react';
import { DueDateBadge, PriorityBadge, StatusBadge } from './Badges.jsx';

export function TaskCard({ task, onStatusChange, onDelete, compact = false }) {
  const totalSubs = task.total_subtasks ?? task.subtasks?.length ?? 0;
  const completedSubs = task.completed_subtasks ?? (task.subtasks?.filter((s) => s.completed).length || 0);
  const progress = totalSubs > 0 ? Math.round((completedSubs / totalSubs) * 100) : 0;

  return (
    <article className="group rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-indigo-200 transition-all flex flex-col justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <PriorityBadge priority={task.priority} />
            {compact && <StatusBadge status={task.status} />}
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            <User className="h-3 w-3 text-slate-400" />
            {task.owner_id}
          </span>
        </div>

        <Link
          to={`/tasks/${task.id}`}
          className="block text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors line-clamp-2"
        >
          {task.title}
        </Link>

        {task.description && (
          <p className="mt-1.5 text-sm text-slate-600 line-clamp-2 leading-relaxed">
            {task.description}
          </p>
        )}
      </div>

      <div className="space-y-3">
        {totalSubs > 0 && (
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="inline-flex items-center gap-1 font-medium">
                <ListChecks className="h-3.5 w-3.5 text-indigo-500" />
                Steps: {completedSubs}/{totalSubs}
              </span>
              <span className="font-semibold text-slate-700">{progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  progress === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <DueDateBadge dueAt={task.due_at} status={task.status} />

          <div className="flex items-center gap-1.5">
            {onStatusChange && (
              <select
                aria-label={`Change status for ${task.title}`}
                value={task.status}
                onChange={(e) => onStatusChange(task.id, e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(task)}
                aria-label={`Delete ${task.title}`}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <Link
              to={`/tasks/${task.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-600 transition-colors"
            >
              Open
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
