import { useState } from 'react';
import {
  Sparkles,
  Loader2,
  Plus,
  Trash2,
  AlertTriangle,
  Check,
  KeyRound,
  UserCheck,
  UserX,
  Users
} from 'lucide-react';
import { api } from '../api/client.js';

export function AIBreakdownPanel({
  title,
  description,
  dueAt,
  priority,
  aiConfigured,
  aiModel,
  teamMembers = [],
  onManageTeam,
  onApplySubtasks,
  applyLabel = 'Add Selected Steps'
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [usedModel, setUsedModel] = useState('');

  async function handleGenerate() {
    setError('');
    setErrorCode('');
    if (!title || !title.trim()) {
      setError('Enter a task title first so Gemini can break down the assignment.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.aiBreakdown({
        title: title.trim(),
        description: description?.trim() || '',
        due_at: dueAt || null,
        priority: priority || 'medium'
      });
      const list = (res.subtasks || []).map((item, idx) => ({
        id: `${Date.now()}-${idx}`,
        title: item.title,
        selected: true,
        suggestedMemberId: item.suggestedMemberId ?? null,
        suggestedMemberName: item.suggestedMemberName ?? null,
        assignmentReason: item.assignmentReason ?? null,
        // Pending assignee until user clicks Accept, Reject, or picks a teammate manually
        assignedMemberId: item.suggestedMemberId ?? null,
        assignmentDecision: item.suggestedMemberId ? 'pending' : 'unassigned'
      }));
      setSuggestions(list);
      setUsedModel(res.model || aiModel || 'gemini-3.5-flash-lite');
    } catch (err) {
      setError(err.message || 'Failed to generate subtasks from Gemini API.');
      setErrorCode(err.code || '');
    } finally {
      setLoading(false);
    }
  }

  function handleSuggestionTitleChange(id, value) {
    setSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title: value } : item))
    );
  }

  function handleToggleSelect(id) {
    setSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  }

  function handleAcceptAssignee(id) {
    setSuggestions((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              assignedMemberId: item.suggestedMemberId,
              assignmentDecision: 'accepted'
            }
          : item
      )
    );
  }

  function handleRejectAssignee(id) {
    setSuggestions((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              assignedMemberId: null,
              assignmentDecision: 'rejected'
            }
          : item
      )
    );
  }

  function handleManualAssigneeChange(id, rawMemberId) {
    const nextId = rawMemberId === '' ? null : Number(rawMemberId);
    setSuggestions((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              assignedMemberId: nextId,
              assignmentDecision: nextId ? 'manual' : 'unassigned'
            }
          : item
      )
    );
  }

  function handleRemoveSuggestion(id) {
    setSuggestions((prev) => prev.filter((item) => item.id !== id));
  }

  function handleApply() {
    const memberSet = new Set(teamMembers.map((m) => m.id));
    const valid = suggestions
      .filter((item) => item.selected && item.title.trim().length > 0)
      .map((item) => ({
        title: item.title.trim(),
        assigned_member_id:
          item.assignedMemberId && memberSet.has(item.assignedMemberId)
            ? item.assignedMemberId
            : null
      }));

    if (valid.length === 0) {
      setError('Select at least one non-blank subtask to add.');
      return;
    }
    onApplySubtasks(valid);
    setSuggestions([]);
  }

  return (
    <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/50 p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Gemini AI Task Breakdown Assistant
              </h3>
              <p className="text-xs text-slate-600">
                {teamMembers.length > 0
                  ? `Break down assignments into steps and suggest best-fit teammates (${teamMembers.length} on roster).`
                  : 'Turn a large assignment into small, reviewable next steps via Google Gemini API.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onManageTeam && (
            <button
              type="button"
              onClick={onManageTeam}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Users className="h-3 w-3 text-indigo-600" />
              Team ({teamMembers.length})
            </button>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              aiConfigured
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            <KeyRound className="h-3 w-3" />
            {aiConfigured
              ? `Gemini Ready (${usedModel || aiModel || 'gemini-3.5-flash-lite'})`
              : 'API Key Required'}
          </span>
        </div>
      </div>

      {!aiConfigured && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">Backend integration ready:</span> Add your{' '}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
            GEMINI_API_KEY
          </code>{' '}
          to the server <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">.env</code>{' '}
          file and restart the server to generate live subtasks with Google Gemini.
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Asking Gemini...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Break Down with Gemini AI
            </>
          )}
        </button>

        {usedModel && suggestions.length > 0 && (
          <span className="text-xs text-slate-500">
            Generated by <span className="font-medium text-slate-700">{usedModel}</span>
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <p className="font-medium">{error}</p>
            {errorCode === 'AI_NOT_CONFIGURED' && (
              <p className="mt-1 text-rose-700">
                Manual subtask creation remains fully available below.
              </p>
            )}
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Review &amp; Edit Suggested Steps ({suggestions.filter((s) => s.selected).length} selected)
            </p>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {applyLabel}
            </button>
          </div>

          <ul className="space-y-2.5">
            {suggestions.map((item, idx) => (
              <li
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleSelect(item.id)}
                    aria-label={`Select step ${idx + 1}`}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                      item.selected
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => handleSuggestionTitleChange(item.id, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSuggestion(item.id)}
                    aria-label={`Remove suggestion ${idx + 1}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Team assignment suggestion review row (only shown when team members exist or reason provided) */}
                {(teamMembers.length > 0 || item.assignmentReason) && (
                  <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-700">
                          {item.suggestedMemberName
                            ? `AI Suggests: ${item.suggestedMemberName}`
                            : 'AI Suggests: Unassigned'}
                        </span>
                        {item.assignmentDecision === 'accepted' && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Accepted
                          </span>
                        )}
                        {item.assignmentDecision === 'rejected' && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            Rejected (Unassigned)
                          </span>
                        )}
                      </div>
                      {item.assignmentReason && (
                        <p className="text-[11px] text-slate-500">{item.assignmentReason}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {item.suggestedMemberId && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAcceptAssignee(item.id)}
                            aria-label={`Accept assignee for step ${idx + 1}`}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              item.assignmentDecision === 'accepted'
                                ? 'bg-emerald-600 text-white'
                                : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <UserCheck className="h-3 w-3" />
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectAssignee(item.id)}
                            aria-label={`Reject assignee for step ${idx + 1}`}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              item.assignmentDecision === 'rejected'
                                ? 'bg-slate-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                            }`}
                          >
                            <UserX className="h-3 w-3" />
                            Reject
                          </button>
                        </>
                      )}

                      <select
                        aria-label={`Assign step ${idx + 1} to team member`}
                        value={item.assignedMemberId ?? ''}
                        onChange={(e) => handleManualAssigneeChange(item.id, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                            {m.role ? ` (${m.role})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
