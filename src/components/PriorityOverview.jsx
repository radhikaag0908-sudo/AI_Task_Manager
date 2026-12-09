import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Loader2,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Calendar
} from 'lucide-react';
import { api, getLocalTodayDateString } from '../api/client.js';
import { PriorityBadge, formatDueDate } from './Badges.jsx';

const PRIORITY_GROUPS = [
  {
    key: 'urgent',
    label: 'Urgent',
    badgeClass: 'bg-rose-100 text-rose-800',
    borderClass: 'border-rose-200 hover:border-rose-300',
    activeRing: 'ring-2 ring-rose-500 border-rose-400',
    dotClass: 'bg-rose-500',
    emptyText: 'No unfinished urgent tasks.'
  },
  {
    key: 'high',
    label: 'High',
    badgeClass: 'bg-amber-100 text-amber-800',
    borderClass: 'border-amber-200 hover:border-amber-300',
    activeRing: 'ring-2 ring-amber-500 border-amber-400',
    dotClass: 'bg-amber-500',
    emptyText: 'No unfinished high-priority tasks.'
  },
  {
    key: 'medium',
    label: 'Medium',
    badgeClass: 'bg-sky-100 text-sky-800',
    borderClass: 'border-sky-200 hover:border-sky-300',
    activeRing: 'ring-2 ring-sky-500 border-sky-400',
    dotClass: 'bg-sky-500',
    emptyText: 'No unfinished medium-priority tasks.'
  }
];

const COOLDOWN_SECONDS = 5;

export function PriorityOverview({
  tasks,
  activePriorityFilter,
  onSelectPriorityFilter,
  onTaskUpdated
}) {
  const [recommendations, setRecommendations] = useState([]);
  const [aiModel, setAiModel] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [acceptingId, setAcceptingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const requestInFlight = useRef(false);

  // Only unfinished tasks belong in Priority Overview
  const unfinishedTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done'),
    [tasks]
  );

  // Group unfinished tasks under Urgent, High, and Medium
  const grouped = useMemo(() => {
    const map = { urgent: [], high: [], medium: [] };
    for (const task of unfinishedTasks) {
      if (map[task.priority]) {
        map[task.priority].push(task);
      }
    }
    return map;
  }, [unfinishedTasks]);

  // Countdown timer for the 5-second cooldown on Suggest Priorities with AI
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Automatically remove or invalidate stale recommendations if tasks change manually
  const activeRecommendations = useMemo(() => {
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    return recommendations.filter((rec) => {
      const liveTask = taskMap.get(rec.taskId);
      if (!liveTask) return false;
      if (liveTask.status === 'done') return false;
      if (liveTask.priority !== rec.currentPriority) return false;
      return true;
    });
  }, [recommendations, tasks]);

  async function handleSuggestPriorities() {
    if (requestInFlight.current || loadingAi || cooldown > 0) return;

    setError('');
    setSuccess('');

    if (unfinishedTasks.length === 0) {
      setError('Create at least one unfinished task before asking AI for priority suggestions.');
      return;
    }

    requestInFlight.current = true;
    setLoadingAi(true);
    try {
      const res = await api.aiPrioritize(getLocalTodayDateString());
      setRecommendations(res.recommendations || []);
      setAiModel(res.model || '');
      if (!res.recommendations || res.recommendations.length === 0) {
        setError('No priority recommendations were returned for your current tasks.');
      }
    } catch (err) {
      setError(err.message || 'Failed to get AI priority suggestions.');
    } finally {
      setLoadingAi(false);
      requestInFlight.current = false;
      setCooldown(COOLDOWN_SECONDS);
    }
  }

  async function handleAccept(rec) {
    setError('');
    setSuccess('');
    setAcceptingId(rec.taskId);
    try {
      const res = await api.acceptPriorityRecommendation(rec.taskId, {
        priority: rec.recommendedPriority,
        expectedPriority: rec.currentPriority
      });
      onTaskUpdated(res.task);
      setRecommendations((prev) => prev.filter((item) => item.taskId !== rec.taskId));
      setSuccess(
        `Updated "${rec.title}" priority to ${rec.recommendedLabel}.`
      );
    } catch (err) {
      if (err.code === 'STALE_RECOMMENDATION') {
        setRecommendations((prev) => prev.filter((item) => item.taskId !== rec.taskId));
      }
      setError(err.message || 'Could not apply priority recommendation.');
    } finally {
      setAcceptingId(null);
    }
  }

  function handleReject(taskId) {
    setError('');
    setSuccess('');
    setRecommendations((prev) => prev.filter((item) => item.taskId !== taskId));
  }

  function handleGroupClick(groupKey) {
    if (activePriorityFilter === groupKey) {
      onSelectPriorityFilter('all');
    } else {
      onSelectPriorityFilter(groupKey);
    }
  }

  const buttonDisabled = loadingAi || cooldown > 0;

  return (
    <section
      aria-labelledby="priority-overview-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 id="priority-overview-heading" className="text-lg font-bold text-slate-900">
            Priority Overview
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Unfinished tasks grouped by priority. Click a group to filter the board, or ask Gemini AI for suggestions to review.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSuggestPriorities}
          disabled={buttonDisabled}
          className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer self-start sm:self-auto"
        >
          {loadingAi ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing Priorities...
            </>
          ) : cooldown > 0 ? (
            <>
              <Sparkles className="h-4 w-4" />
              Suggest Priorities with AI ({cooldown}s)
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Suggest Priorities with AI
            </>
          )}
        </button>
      </div>

      {/* Three Priority Group Columns: Urgent, High, Medium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PRIORITY_GROUPS.map((group) => {
          const groupTasks = grouped[group.key] || [];
          const isActive = activePriorityFilter === group.key;

          return (
            <div
              key={group.key}
              className={`rounded-xl border bg-slate-50/70 p-3.5 flex flex-col gap-3 transition-all ${
                isActive ? group.activeRing : group.borderClass
              }`}
            >
              <button
                type="button"
                onClick={() => handleGroupClick(group.key)}
                aria-pressed={isActive}
                className="flex items-center justify-between w-full text-left cursor-pointer group"
              >
                <span className="inline-flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${group.dotClass}`} />
                  <span className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                    {group.label}
                  </span>
                  {isActive && (
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                      Filtered
                    </span>
                  )}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${group.badgeClass}`}>
                  {groupTasks.length}
                </span>
              </button>

              {groupTasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white/80 py-5 px-3 text-center text-xs text-slate-400">
                  {group.emptyText}
                </div>
              ) : (
                <ul className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {groupTasks.map((task) => (
                    <li
                      key={task.id}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 hover:border-indigo-200 transition-colors"
                    >
                      <Link
                        to={`/tasks/${task.id}`}
                        className="text-xs font-semibold text-slate-900 hover:text-indigo-700 line-clamp-1 block"
                      >
                        {task.title}
                      </Link>
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Calendar className="h-3 w-3 text-slate-400 shrink-0" />
                        {formatDueDate(task.due_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {success}
        </div>
      )}

      {/* AI Recommendations Review Queue (Requires Explicit Accept or Reject) */}
      {activeRecommendations.length > 0 && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                AI Priority Recommendations ({activeRecommendations.length} pending review)
              </h3>
              <p className="text-xs text-slate-600">
                Review each suggestion individually. Priorities only change when you click Accept.
              </p>
            </div>
            {aiModel && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 border border-indigo-100">
                Model: {aiModel}
              </span>
            )}
          </div>

          <ul className="space-y-2.5">
            {activeRecommendations.map((rec) => {
              const isAccepting = acceptingId === rec.taskId;
              const isSamePriority = rec.currentPriority === rec.recommendedPriority;

              return (
                <li
                  key={rec.taskId}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/tasks/${rec.taskId}`}
                        className="text-sm font-semibold text-slate-900 hover:text-indigo-700"
                      >
                        {rec.title}
                      </Link>
                      <div className="inline-flex items-center gap-1.5">
                        <PriorityBadge priority={rec.currentPriority} />
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        <PriorityBadge priority={rec.recommendedPriority} />
                      </div>
                      {isSamePriority && (
                        <span className="text-[11px] font-medium text-slate-500">
                          (Matches current priority)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{rec.reason}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAccept(rec)}
                      disabled={isAccepting}
                      aria-label={`Accept priority for ${rec.title}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isAccepting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(rec.taskId)}
                      disabled={isAccepting}
                      aria-label={`Reject priority for ${rec.title}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
