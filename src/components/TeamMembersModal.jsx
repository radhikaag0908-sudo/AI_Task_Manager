import { useState } from 'react';
import { X, UserPlus, Pencil, Trash2, Check, Loader2, AlertCircle, Users } from 'lucide-react';
import { api } from '../api/client.js';

export function TeamMembersModal({ isOpen, onClose, members, onTeamChanged }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [skills, setSkills] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editSkills, setEditSkills] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteMember, setConfirmDeleteMember] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Team member name is required.');
      return;
    }

    setCreating(true);
    try {
      await api.team.create({
        name: name.trim(),
        role: role.trim(),
        skills: skills.trim()
      });
      setName('');
      setRole('');
      setSkills('');
      await onTeamChanged();
    } catch (err) {
      setError(err.message || 'Could not add team member.');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(member) {
    setError('');
    setEditingId(member.id);
    setEditName(member.name || '');
    setEditRole(member.role || '');
    setEditSkills(member.skills || '');
  }

  async function handleSaveEdit(memberId) {
    setError('');
    if (!editName.trim()) {
      setError('Team member name cannot be blank.');
      return;
    }
    setSavingEdit(true);
    try {
      await api.team.update(memberId, {
        name: editName.trim(),
        role: editRole.trim(),
        skills: editSkills.trim()
      });
      setEditingId(null);
      await onTeamChanged();
    } catch (err) {
      setError(err.message || 'Could not update team member.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteMember) return;
    setError('');
    setDeletingId(confirmDeleteMember.id);
    try {
      await api.team.delete(confirmDeleteMember.id);
      setConfirmDeleteMember(null);
      await onTeamChanged();
    } catch (err) {
      setError(err.message || 'Could not remove team member.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 id="team-modal-title" className="text-lg font-bold text-slate-900">
                Manage Team Members
              </h2>
              <p className="text-xs text-slate-500">
                Add teammates with optional roles and skills for manual or Gemini AI subtask assignment.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team members dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            {error}
          </div>
        )}

        {/* Add Member Form */}
        <form onSubmit={handleCreate} noValidate className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Add Team Member
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Name * (e.g., Maya Chen)"
              aria-label="Team member name"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role (e.g., Frontend Lead)"
              aria-label="Team member role"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="Skills (e.g., React, CSS, Testing)"
              aria-label="Team member skills"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
              Add Member
            </button>
          </div>
        </form>

        {/* Confirm Remove Banner */}
        {confirmDeleteMember && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-rose-900">
              Remove <span className="font-bold">{confirmDeleteMember.name}</span>? Any subtasks currently
              assigned to them will safely become <span className="font-semibold">Unassigned</span>.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMember(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingId === confirmDeleteMember.id}
                className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingId === confirmDeleteMember.id ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        )}

        {/* Members List */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Team Roster ({members.length})
          </h3>
          {members.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
              No team members added yet. Add your first teammate above.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
              {members.map((member) => (
                <li key={member.id} className="bg-white px-3.5 py-3">
                  {editingId === member.id ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Name *"
                          className="rounded-lg border border-indigo-400 px-2.5 py-1.5 text-sm focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editRole}
                          onChange={(e) => setEditRole(e.target.value)}
                          placeholder="Role"
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editSkills}
                          onChange={(e) => setEditSkills(e.target.value)}
                          placeholder="Skills"
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(member.id)}
                          disabled={savingEdit}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{member.name}</span>
                          {member.role && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                              {member.role}
                            </span>
                          )}
                        </div>
                        {member.skills && (
                          <p className="mt-0.5 text-xs text-slate-500 truncate">
                            Skills: {member.skills}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(member)}
                          aria-label={`Edit ${member.name}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMember(member)}
                          aria-label={`Remove ${member.name}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
