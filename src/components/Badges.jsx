import { Calendar, Clock, AlertCircle, CheckCircle2, Circle } from 'lucide-react';
import { extractLocalDate, getLocalTodayDateString } from '../api/client.js';

const PRIORITY_STYLES = {
  low: 'bg-slate-100 text-slate-700 ring-slate-200',
  medium: 'bg-sky-50 text-sky-700 ring-sky-200',
  high: 'bg-amber-50 text-amber-800 ring-amber-200',
  urgent: 'bg-rose-50 text-rose-700 ring-rose-200'
};

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent'
};

const STATUS_STYLES = {
  todo: 'bg-slate-100 text-slate-700 ring-slate-200',
  in_progress: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  done: 'bg-emerald-50 text-emerald-700 ring-emerald-200'
};

const STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done'
};

export function PriorityBadge({ priority }) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium;
  const label = PRIORITY_LABELS[priority] || priority;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" />
      {label}
    </span>
  );
}

export function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.todo;
  const label = STATUS_LABELS[status] || status;
  const Icon = status === 'done' ? CheckCircle2 : status === 'in_progress' ? Clock : Circle;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

export function formatDueDate(dueAt) {
  if (!dueAt) return 'No deadline';
  const parsed = new Date(dueAt);
  if (Number.isNaN(parsed.getTime())) return dueAt;
  const hasTime = /T\d{2}:\d{2}/.test(dueAt);
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(hasTime ? { hour: 'numeric', minute: '2-digit' } : {})
  });
}

export function DueDateBadge({ dueAt, status }) {
  if (!dueAt) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
        <Calendar className="h-3.5 w-3.5" />
        No deadline
      </span>
    );
  }

  const today = getLocalTodayDateString();
  const calDate = extractLocalDate(dueAt);
  const isDone = status === 'done';
  const isToday = calDate === today;
  const isOverdue = !isDone && calDate && calDate < today;

  let tone = 'text-slate-600 bg-slate-100';
  let prefix = '';
  let Icon = Calendar;

  if (isOverdue) {
    tone = 'text-rose-700 bg-rose-50 ring-1 ring-inset ring-rose-200';
    prefix = 'Overdue · ';
    Icon = AlertCircle;
  } else if (isToday && !isDone) {
    tone = 'text-indigo-700 bg-indigo-50 ring-1 ring-inset ring-indigo-200';
    prefix = 'Today · ';
    Icon = Clock;
  }

  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${tone}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {prefix}
      {formatDueDate(dueAt)}
    </span>
  );
}
