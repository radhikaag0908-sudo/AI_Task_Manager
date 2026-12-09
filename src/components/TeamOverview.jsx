import { useMemo } from 'react';
import { Users, UserPlus, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { extractLocalDate, getLocalTodayDateString } from '../api/client.js';

export function TeamOverview({ tasks, teamMembers, onManageTeam }) {
  const today = getLocalTodayDateString();

  // Compute live subtask workload per member (and unassigned) directly from the user's tasks
  const workload = useMemo(() => {
    const byMemberId = new Map();
    for (const member of teamMembers) {
      byMemberId.set(member.id, {
        ...member,
        total: 0,
        completed: 0,
        pending: 0,
        overdue: 0
      });
    }

    const unassigned = {
      total: 0,
      completed: 0,
      pending: 0,
      overdue: 0
    };

    for (const task of tasks) {
      const dueCal = extractLocalDate(task.due_at);
      const taskIsOverdue = task.status !== 'done' && Boolean(dueCal && dueCal < today);

      for (const sub of task.subtasks || []) {
        const isCompleted = Boolean(sub.completed);
        const isOverdue = !isCompleted && taskIsOverdue;

        const target =
          sub.assigned_member_id && byMemberId.has(sub.assigned_member_id)
            ? byMemberId.get(sub.assigned_member_id)
            : unassigned;

        target.total += 1;
        if (isCompleted) target.completed += 1;
        else target.pending += 1;
        if (isOverdue) target.overdue += 1;
      }
    }

    return {
      members: Array.from(byMemberId.values()),
      unassigned
    };
  }, [tasks, teamMembers, today]);

  return (
    <section
      aria-labelledby="team-overview-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id="team-overview-heading" className="text-lg font-bold text-slate-900">
              Team Overview
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              Unassigned subtasks: {workload.unassigned.pending} pending ({workload.unassigned.total} total)
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Track each teammate&apos;s assigned, completed, pending, and overdue subtasks in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={onManageTeam}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <UserPlus className="h-4 w-4 text-indigo-600" />
          Manage Team ({teamMembers.length})
        </button>
      </div>

      {workload.members.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
          <Users className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-800">No team members added yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add teammates with roles and skills to assign subtasks manually or get smart Gemini assignment suggestions.
          </p>
          <button
            type="button"
            onClick={onManageTeam}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Team Member
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {workload.members.map((member) => {
            const pct = member.total > 0 ? Math.round((member.completed / member.total) * 100) : 0;
            return (
              <div
                key={member.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{member.name}</p>
                    {member.role ? (
                      <p className="text-xs font-medium text-indigo-700 truncate">{member.role}</p>
                    ) : (
                      <p className="text-xs text-slate-400">Team Member</p>
                    )}
                    {member.skills && (
                      <p className="mt-0.5 text-[11px] text-slate-500 truncate">{member.skills}</p>
                    )}
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-700 border border-slate-200 shrink-0">
                    {member.total} assigned
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-white border border-slate-200/80 py-1.5 px-1">
                    <p className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Done
                    </p>
                    <p className="text-sm font-bold text-slate-900">{member.completed}</p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 py-1.5 px-1">
                    <p className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-700">
                      <Clock className="h-3 w-3" />
                      Pending
                    </p>
                    <p className="text-sm font-bold text-slate-900">{member.pending}</p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 py-1.5 px-1">
                    <p className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-700">
                      <AlertCircle className="h-3 w-3" />
                      Overdue
                    </p>
                    <p className={`text-sm font-bold ${member.overdue > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                      {member.overdue}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Completion</span>
                    <span className="font-semibold text-slate-700">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct === 100 && member.total > 0 ? 'bg-emerald-500' : 'bg-indigo-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
