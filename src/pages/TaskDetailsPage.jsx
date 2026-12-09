import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Trash2,
  Plus,
  Check,
  Pencil,
  X,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  CheckCircle2,
  Users,
  User
} from 'lucide-react';
import { api } from '../api/client.js';
import { DueDateBadge, PriorityBadge, StatusBadge } from '../components/Badges.jsx';
import { AIBreakdownPanel } from '../components/AIBreakdownPanel.jsx';
import { TeamMembersModal } from '../components/TeamMembersModal.jsx';

export function TaskDetailsPage({ health }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Editable task fields
  const [title, setTitle] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('todo');
  const [description, setDescription] = useState('');

  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  // Team & Subtask states
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubAssignee, setNewSubAssignee] = useState('');
  const [subError, setSubError] = useState('');
  const [editingSubId, setEditingSubId] = useState(null);
  const [editingSubTitle, setEditingSubTitle] = useState('');

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function syncForm(data) {
    setTask(data);
    setTitle(data.title || '');
    setOwnerId(data.owner_id || '');
    setDueAt(data.due_at ? data.due_at.slice(0, 16) : '');
    setPriority(data.priority || 'medium');
    setStatus(data.status || 'todo');
    setDescription(data.description || '');
  }

  async function loadTeamAndTask() {
    try {
      const [taskRes, teamRes] = await Promise.all([api.getTask(id), api.team.list()]);
      syncForm(taskRes.task);
      setTeamMembers(teamRes.members || []);
    } catch {
      // Ignore silent refresh failure
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const [res, teamRes] = await Promise.all([api.getTask(id), api.team.list()]);
        if (active) {
          syncForm(res.task);
          setTeamMembers(teamRes.members || []);
        }
      } catch (err) {
        if (active) setLoadError(err.message || 'Task not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleSaveTask(e) {
    e.preventDefault();
    setSaveError('');
    setSaveSuccess('');

    if (!title.trim()) {
      setSaveError('Task title cannot be blank.');
      return;
    }
    if (!ownerId.trim()) {
      setSaveError('Owner cannot be blank.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateTask(task.id, {
        title: title.trim(),
        owner_id: ownerId.trim(),
        due_at: dueAt || null,
        priority,
        status,
        description: description.trim()
      });
      syncForm(res.task);
      setSaveSuccess('Task changes saved.');
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch (err) {
      setSaveError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSubtask(e) {
    e.preventDefault();
    setSubError('');
    if (!newSubTitle.trim()) {
      setSubError('Subtask title cannot be blank.');
      return;
    }
    try {
      const res = await api.addSubtask(task.id, {
        title: newSubTitle.trim(),
        assigned_member_id: newSubAssignee === '' ? null : Number(newSubAssignee)
      });
      setTask(res.task);
      setNewSubTitle('');
      setNewSubAssignee('');
    } catch (err) {
      setSubError(err.message || 'Could not add subtask.');
    }
  }

  async function handleAssignSubtask(subId, rawMemberId) {
    setSubError('');
    try {
      const assigned_member_id = rawMemberId === '' ? null : Number(rawMemberId);
      const res = await api.updateSubtask(subId, { assigned_member_id });
      setTask(res.task);
    } catch (err) {
      setSubError(err.message || 'Could not update subtask assignee.');
    }
  }

  async function handleApplyAiSubtasks(aiSubtasks) {
    setSubError('');
    try {
      const res = await api.addSubtasksBatch(task.id, aiSubtasks);
      setTask(res.task);
    } catch (err) {
      setSubError(err.message || 'Could not append AI subtasks.');
    }
  }

  async function handleToggleSubtask(sub) {
    setSubError('');
    try {
      const res = await api.updateSubtask(sub.id, { completed: !sub.completed });
      setTask(res.task);
    } catch (err) {
      setSubError(err.message || 'Could not update subtask.');
    }
  }

  async function handleSaveSubtaskEdit(subId) {
    if (!editingSubTitle.trim()) {
      setSubError('Subtask title cannot be blank.');
      return;
    }
    setSubError('');
    try {
      const res = await api.updateSubtask(subId, { title: editingSubTitle.trim() });
      setTask(res.task);
      setEditingSubId(null);
      setEditingSubTitle('');
    } catch (err) {
      setSubError(err.message || 'Could not update subtask title.');
    }
  }

  async function handleDeleteSubtask(subId) {
    setSubError('');
    try {
      const res = await api.deleteSubtask(subId);
      setTask(res.task);
    } catch (err) {
      setSubError(err.message || 'Could not delete subtask.');
    }
  }

  async function handleMoveSubtask(index, delta) {
    const subs = task.subtasks || [];
    const target = index + delta;
    if (target < 0 || target >= subs.length) return;
    const reordered = [...subs];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);

    try {
      const res = await api.reorderSubtasks(
        task.id,
        reordered.map((s) => s.id)
      );
      setTask(res.task);
    } catch (err) {
      setSubError(err.message || 'Could not reorder subtasks.');
    }
  }

  async function handleDeleteTask() {
    setDeleting(true);
    try {
      await api.deleteTask(task.id);
      navigate('/');
    } catch (err) {
      setSaveError(err.message || 'Could not delete task.');
      setShowDeleteModal(false);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="h-10 w-40 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (loadError || !task) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">Task Not Found</h1>
        <p className="mt-1 text-sm text-slate-600">{loadError || 'This task may have been deleted.'}</p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Task Board
        </Link>
      </div>
    );
  }

  const totalSubs = task.subtasks?.length || 0;
  const completedSubs = task.subtasks?.filter((s) => s.completed).length || 0;
  const progress = totalSubs > 0 ? Math.round((completedSubs / totalSubs) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Task Board
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Task Details</h1>
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={task.status} />
            <DueDateBadge dueAt={task.due_at} status={task.status} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowDeleteModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          Delete Task
        </button>
      </div>

      {/* Edit Task Form */}
      <form
        onSubmit={handleSaveTask}
        noValidate
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
      >
        {saveError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            {saveError}
          </div>
        )}
        {saveSuccess && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {saveSuccess}
          </div>
        )}

        <div>
          <label htmlFor="detail-title" className="block text-sm font-semibold text-slate-800">
            Task Title <span className="text-rose-500">*</span>
          </label>
          <input
            id="detail-title"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (saveError) setSaveError('');
            }}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="detail-owner" className="block text-sm font-semibold text-slate-800">
              Owner
            </label>
            <input
              id="detail-owner"
              type="text"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="detail-due" className="block text-sm font-semibold text-slate-800">
              Deadline
            </label>
            <input
              id="detail-due"
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="detail-priority" className="block text-sm font-semibold text-slate-800">
              Priority
            </label>
            <select
              id="detail-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label htmlFor="detail-status" className="block text-sm font-semibold text-slate-800">
              Status
            </label>
            <select
              id="detail-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="detail-description" className="block text-sm font-semibold text-slate-800">
            Description
          </label>
          <textarea
            id="detail-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* AI Breakdown on Existing Task */}
      <AIBreakdownPanel
        title={title}
        description={description}
        dueAt={dueAt}
        priority={priority}
        aiConfigured={Boolean(health?.aiConfigured)}
        aiModel={health?.aiModel}
        teamMembers={teamMembers}
        onManageTeam={() => setTeamModalOpen(true)}
        onApplySubtasks={handleApplyAiSubtasks}
        applyLabel="Append Steps to Task"
      />

      {/* Subtasks Checklist Manager */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Subtasks ({completedSubs}/{totalSubs} completed)
            </h2>
            <p className="text-xs text-slate-500">
              Check off completed steps, assign teammates, edit titles, or adjust their sequence.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-indigo-600" />
              Manage Team ({teamMembers.length})
            </button>
            {totalSubs > 0 && (
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                {progress}% complete
              </span>
            )}
          </div>
        </div>

        {totalSubs > 0 && (
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                progress === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        <form onSubmit={handleAddSubtask} noValidate className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newSubTitle}
            onChange={(e) => {
              setNewSubTitle(e.target.value);
              if (subError) setSubError('');
            }}
            placeholder="Add a new subtask..."
            className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          {teamMembers.length > 0 && (
            <select
              aria-label="Assignee for new subtask"
              value={newSubAssignee}
              onChange={(e) => setNewSubAssignee(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Subtask
          </button>
        </form>

        {subError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {subError}
          </p>
        )}

        {totalSubs === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
            No subtasks yet. Break this task down using the form above or Gemini AI.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
            {task.subtasks.map((sub, idx) => (
              <li
                key={sub.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-white px-3.5 py-3 hover:bg-slate-50/80"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleToggleSubtask(sub)}
                    aria-label={`Mark "${sub.title}" as ${sub.completed ? 'incomplete' : 'completed'}`}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                      sub.completed
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white text-transparent hover:border-indigo-500'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>

                  {editingSubId === sub.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editingSubTitle}
                        onChange={(e) => setEditingSubTitle(e.target.value)}
                        className="flex-1 rounded-lg border border-indigo-400 px-2.5 py-1 text-sm focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveSubtaskEdit(sub.id)}
                        aria-label="Save subtask edit"
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSubId(null)}
                        aria-label="Cancel subtask edit"
                        className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`text-sm break-words ${
                        sub.completed ? 'line-through text-slate-400' : 'text-slate-800 font-medium'
                      }`}
                    >
                      <span className="mr-2 text-xs text-slate-400 font-semibold">
                        #{sub.sequence}
                      </span>
                      {sub.title}
                    </span>
                  )}
                </div>

                {editingSubId !== sub.id && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        sub.assigned_member_name
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <User className="h-3 w-3" />
                      {sub.assigned_member_name || 'Unassigned'}
                    </span>

                    {teamMembers.length > 0 && (
                      <select
                        aria-label={`Assign "${sub.title}"`}
                        value={sub.assigned_member_id ?? ''}
                        onChange={(e) => handleAssignSubtask(sub.id, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => handleMoveSubtask(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move subtask up"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveSubtask(idx, 1)}
                      disabled={idx === totalSubs - 1}
                      aria-label="Move subtask down"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubId(sub.id);
                        setEditingSubTitle(sub.title);
                      }}
                      aria-label={`Edit subtask ${sub.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSubtask(sub.id)}
                      aria-label={`Delete subtask ${sub.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <TeamMembersModal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        members={teamMembers}
        onTeamChanged={loadTeamAndTask}
      />

      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Delete Task?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Permanently delete <span className="font-semibold text-slate-900">"{task.title}"</span>{' '}
              and all {totalSubs} of its subtasks?
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteTask}
                disabled={deleting}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
