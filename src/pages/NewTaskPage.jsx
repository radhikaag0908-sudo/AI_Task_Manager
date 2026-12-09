import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  AlertCircle,
  Users
} from 'lucide-react';
import { api } from '../api/client.js';
import { AIBreakdownPanel } from '../components/AIBreakdownPanel.jsx';
import { TeamMembersModal } from '../components/TeamMembersModal.jsx';

export function NewTaskPage({ health, user }) {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [ownerId, setOwnerId] = useState(user?.name || 'me');
  const [dueAt, setDueAt] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('todo');
  const [description, setDescription] = useState('');

  const [teamMembers, setTeamMembers] = useState([]);
  const [teamModalOpen, setTeamModalOpen] = useState(false);

  const [subtasks, setSubtasks] = useState([]);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubAssignee, setNewSubAssignee] = useState('');
  const [subError, setSubError] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadTeamMembers() {
    try {
      const res = await api.team.list();
      setTeamMembers(res.members || []);
    } catch {
      // Non-fatal if team members fail to preload
    }
  }

  useEffect(() => {
    loadTeamMembers();
  }, []);

  function validateForm() {
    const errors = {};
    if (!title.trim()) {
      errors.title = 'Task title is required and cannot be blank.';
    } else if (title.trim().length > 200) {
      errors.title = 'Task title must be 200 characters or fewer.';
    }

    if (!ownerId.trim()) {
      errors.owner_id = 'Owner name or ID cannot be blank.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function handleAddSubtask() {
    if (!newSubTitle.trim()) {
      setSubError('Subtask title cannot be blank.');
      return;
    }
    setSubError('');
    setSubtasks((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        title: newSubTitle.trim(),
        assigned_member_id: newSubAssignee === '' ? null : Number(newSubAssignee)
      }
    ]);
    setNewSubTitle('');
    setNewSubAssignee('');
  }

  function handleApplyAiSubtasks(aiList) {
    setSubtasks((prev) => [
      ...prev,
      ...aiList.map((item, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random()}`,
        title: item.title,
        assigned_member_id: item.assigned_member_id ?? null
      }))
    ]);
  }

  function moveSubtask(index, delta) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= subtasks.length) return;
    setSubtasks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  }

  function updateSubtaskTitle(id, value) {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, title: value } : s)));
  }

  function updateSubtaskAssignee(id, rawMemberId) {
    const nextId = rawMemberId === '' ? null : Number(rawMemberId);
    setSubtasks((prev) =>
      prev.map((s) => (s.id === id ? { ...s, assigned_member_id: nextId } : s))
    );
  }

  function removeSubtask(id) {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    if (!validateForm()) return;

    const blankSub = subtasks.findIndex((s) => !s.title.trim());
    if (blankSub !== -1) {
      setSubError(`Subtask #${blankSub + 1} cannot have a blank title.`);
      return;
    }

    setSaving(true);
    try {
      const res = await api.createTask({
        title: title.trim(),
        owner_id: ownerId.trim(),
        due_at: dueAt || null,
        priority,
        status,
        description: description.trim(),
        subtasks: subtasks.map((s) => ({
          title: s.title.trim(),
          completed: false,
          assigned_member_id: s.assigned_member_id ?? null
        }))
      });
      navigate(`/tasks/${res.task.id}`);
    } catch (err) {
      setSubmitError(err.message || 'Failed to create task.');
      if (err.errors) {
        setFieldErrors((prev) => ({ ...prev, ...err.errors }));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Task Board
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">New Task</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create an assignment or deliverable and break it down into clear, reviewable steps.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          {submitError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              {submitError}
            </div>
          )}

          <div>
            <label htmlFor="task-title" className="block text-sm font-semibold text-slate-800">
              Task Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="task-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: '' }));
              }}
              placeholder="e.g., Build REST API & Write Capstone Project Report"
              className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                fieldErrors.title
                  ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                  : 'border-slate-200 bg-white focus:border-indigo-500'
              }`}
            />
            {fieldErrors.title && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{fieldErrors.title}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="task-owner" className="block text-sm font-semibold text-slate-800">
                Owner / Assignee
              </label>
              <input
                id="task-owner"
                name="owner_id"
                type="text"
                value={ownerId}
                onChange={(e) => {
                  setOwnerId(e.target.value);
                  if (fieldErrors.owner_id) setFieldErrors((p) => ({ ...p, owner_id: '' }));
                }}
                placeholder="e.g., Alex or Team A"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                  fieldErrors.owner_id
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-200 focus:border-indigo-500'
                }`}
              />
              {fieldErrors.owner_id && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.owner_id}</p>
              )}
            </div>

            <div>
              <label htmlFor="task-due" className="block text-sm font-semibold text-slate-800">
                Deadline
              </label>
              <input
                id="task-due"
                name="due_at"
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="task-priority" className="block text-sm font-semibold text-slate-800">
                Priority
              </label>
              <select
                id="task-priority"
                name="priority"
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
              <label htmlFor="task-status" className="block text-sm font-semibold text-slate-800">
                Status
              </label>
              <select
                id="task-status"
                name="status"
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
            <label htmlFor="task-description" className="block text-sm font-semibold text-slate-800">
              Description &amp; Requirements
            </label>
            <textarea
              id="task-description"
              name="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline assignment rubric, deliverables, or team notes..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* AI Breakdown Assistant */}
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
          applyLabel="Add to Task Steps"
        />

        {/* Subtasks Builder */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Actionable Subtasks</h2>
              <p className="text-xs text-slate-500">
                Add manual steps or use Gemini AI above to populate your checklist before saving.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-indigo-600" />
              Manage Team ({teamMembers.length})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newSubTitle}
              onChange={(e) => {
                setNewSubTitle(e.target.value);
                if (subError) setSubError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSubtask();
                }
              }}
              placeholder="Add a small, reviewable step..."
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            {teamMembers.length > 0 && (
              <select
                aria-label="Assignee for new step"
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
              type="button"
              onClick={handleAddSubtask}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Step
            </button>
          </div>
          {subError && <p className="text-xs font-medium text-rose-600">{subError}</p>}

          {subtasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
              No subtasks added yet. You can add steps now or later on Task Details.
            </p>
          ) : (
            <ul className="space-y-2">
              {subtasks.map((sub, idx) => (
                <li
                  key={sub.id}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2"
                >
                  <span className="w-6 text-center text-xs font-bold text-slate-400">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={sub.title}
                    onChange={(e) => updateSubtaskTitle(sub.id, e.target.value)}
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  {teamMembers.length > 0 && (
                    <select
                      aria-label={`Assign step ${idx + 1}`}
                      value={sub.assigned_member_id ?? ''}
                      onChange={(e) => updateSubtaskAssignee(sub.id, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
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
                    onClick={() => moveSubtask(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move step up"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSubtask(idx, 1)}
                    disabled={idx === subtasks.length - 1}
                    aria-label="Move step down"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSubtask(sub.id)}
                    aria-label="Remove step"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link
            to="/"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving Task...' : 'Create Task'}
          </button>
        </div>
      </form>

      <TeamMembersModal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        members={teamMembers}
        onTeamChanged={loadTeamMembers}
      />
    </div>
  );
}
