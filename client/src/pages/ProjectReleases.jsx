import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { Rocket, Plus, CheckCircle2, XCircle, ShieldCheck, X, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProjectReleases() {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission('release.create');
  const canQa = hasPermission('release.qa');
  const canApprove = hasPermission('release.approve');

  const [releases, setReleases] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ releaseStatus: '', qaStatus: '', managerStatus: '', version: '' });
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    project: '',
    version: '1.0.0',
    platform: 'web',
    releaseType: 'minor',
    description: '',
    releaseNotes: '',
  });
  const [toast, setToast] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filters.releaseStatus) qs.set('releaseStatus', filters.releaseStatus);
      if (filters.qaStatus) qs.set('qaStatus', filters.qaStatus);
      if (filters.managerStatus) qs.set('managerStatus', filters.managerStatus);
      if (filters.version) qs.set('version', filters.version);

      const [relRes, projRes] = await Promise.all([
        api.get(`/releases?${qs.toString()}`),
        api.get('/projects'),
      ]);
      setReleases(relRes.data?.data?.items || []);
      setProjects(projRes.data?.data?.projects || projRes.data?.data || []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load releases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters.releaseStatus, filters.qaStatus, filters.managerStatus]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/releases', form);
      setShowCreate(false);
      notify('Release request created with default Test Scenario checklist');
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to create release');
    }
  };

  const updateChecklistItem = async (itemId, status) => {
    if (!selected) return;
    try {
      const res = await api.put(`/releases/${selected._id}/qa`, {
        checklistUpdates: [{ _id: itemId, status }],
      });
      setSelected(res.data?.data);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update checklist');
    }
  };

  const setQaStatus = async (qaStatus) => {
    if (!selected) return;
    try {
      const res = await api.put(`/releases/${selected._id}/qa`, { qaStatus });
      setSelected(res.data?.data);
      notify(`QA status set to ${qaStatus}`);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update QA status');
    }
  };

  const handleManagerDecision = async (decision) => {
    if (!selected) return;
    try {
      const res = await api.post(`/releases/${selected._id}/approve`, { decision });
      setSelected(res.data?.data);
      notify(`Release ${decision}`);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Approval action failed');
    }
  };

  const markReleased = async () => {
    if (!selected) return;
    try {
      const res = await api.patch(`/releases/${selected._id}/status`, { releaseStatus: 'released' });
      setSelected(res.data?.data);
      notify('Release marked as released');
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Cannot mark released yet');
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1440px] mx-auto">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Rocket className="w-6 h-6 text-[var(--brand-500)]" />
            Project Release
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Project Approvals · Semantic releases with QA Test Scenario checklist and manager sign-off.
          </p>
        </div>

        {canCreate && (
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-lg bg-[var(--brand-600)] hover:bg-[var(--brand-700)] text-white text-sm font-medium flex items-center gap-1.5 min-h-[40px]"
          >
            <Plus className="w-4 h-4" /> Create Release
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <input
          placeholder="Search version (e.g. 1.2.0)..."
          value={filters.version}
          onChange={(e) => setFilters((f) => ({ ...f, version: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && load()}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        />
        <select
          value={filters.releaseStatus}
          onChange={(e) => setFilters((f) => ({ ...f, releaseStatus: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        >
          <option value="">All Release Statuses</option>
          {['planned', 'ready', 'released', 'rolled_back', 'cancelled'].map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>
        <select
          value={filters.qaStatus}
          onChange={(e) => setFilters((f) => ({ ...f, qaStatus: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        >
          <option value="">All QA Statuses</option>
          {['pending', 'in_testing', 'passed', 'failed'].map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>
        <select
          value={filters.managerStatus}
          onChange={(e) => setFilters((f) => ({ ...f, managerStatus: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        >
          <option value="">All Manager Statuses</option>
          {['pending', 'approved', 'rejected'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] overflow-hidden">
        {!loading && releases.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
            No release requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)] bg-[var(--surface-muted)]/50">
                  <th className="p-3">Project</th>
                  <th className="p-3">Version</th>
                  <th className="p-3">Platform</th>
                  <th className="p-3">Release Type</th>
                  <th className="p-3">QA Status</th>
                  <th className="p-3">Manager Status</th>
                  <th className="p-3">Release Status</th>
                  <th className="p-3">Date (IST)</th>
                </tr>
              </thead>
              <tbody>
                {releases.map((r) => (
                  <tr
                    key={r._id}
                    onClick={() => setSelected(r)}
                    className="border-b border-[var(--border-color)]/60 hover:bg-[var(--surface-muted)]/40 cursor-pointer"
                  >
                    <td className="p-3 font-medium text-[var(--text-primary)]">{r.project?.name}</td>
                    <td className="p-3 font-mono text-[var(--brand-500)]">v{r.version}</td>
                    <td className="p-3 uppercase text-xs">{r.platform}</td>
                    <td className="p-3 capitalize">{r.releaseType}</td>
                    <td className="p-3 capitalize">{r.qaStatus.replace('_', ' ')}</td>
                    <td className="p-3 capitalize">{r.managerStatus}</td>
                    <td className="p-3 capitalize font-medium">{r.releaseStatus.replace('_', ' ')}</td>
                    <td className="p-3 text-xs text-[var(--text-secondary)]">
                      {r.appliedReleaseDate ? new Date(r.appliedReleaseDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Release Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-xl bg-[var(--surface-card)] h-full overflow-y-auto p-5 space-y-4 border-l border-[var(--border-color)]">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-mono text-[var(--brand-500)]">
                  {selected.project?.name} · {selected.platform.toUpperCase()}
                </div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">Release v{selected.version}</h2>
              </div>
              <button onClick={() => setSelected(null)} className="p-2 rounded-lg hover:bg-[var(--surface-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[var(--surface-muted)]">
                <div className="text-[var(--text-secondary)]">QA</div>
                <div className="font-semibold capitalize">{selected.qaStatus.replace('_', ' ')}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--surface-muted)]">
                <div className="text-[var(--text-secondary)]">Manager</div>
                <div className="font-semibold capitalize">{selected.managerStatus}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--surface-muted)]">
                <div className="text-[var(--text-secondary)]">Release</div>
                <div className="font-semibold capitalize">{selected.releaseStatus}</div>
              </div>
            </div>

            {selected.description && (
              <p className="text-xs text-[var(--text-secondary)]">{selected.description}</p>
            )}

            {/* QA Controls */}
            {canQa && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setQaStatus('in_testing')}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 text-xs font-medium"
                >
                  Mark In Testing
                </button>
                <button
                  onClick={() => setQaStatus('passed')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-xs font-medium flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> QA Passed
                </button>
                <button
                  onClick={() => setQaStatus('failed')}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 text-xs font-medium flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" /> QA Failed
                </button>
              </div>
            )}

            {/* Manager Approval Controls (Self-approval blocked) */}
            {canApprove && String(selected.addedByUser) !== String(user?._id) && (
              <div className="flex flex-wrap gap-2 border-t border-[var(--border-color)] pt-3">
                <button
                  onClick={() => handleManagerDecision('approved')}
                  className="px-3 py-1.5 rounded-lg bg-[var(--brand-600)] text-white text-xs font-medium flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Manager Approve
                </button>
                <button
                  onClick={() => handleManagerDecision('rejected')}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
                >
                  Reject
                </button>
                {selected.qaStatus === 'passed' && selected.managerStatus === 'approved' && selected.releaseStatus !== 'released' && (
                  <button
                    onClick={markReleased}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                  >
                    Mark Released
                  </button>
                )}
              </div>
            )}

            {/* Test Scenario Checklist */}
            <div className="border-t border-[var(--border-color)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1">
                <ClipboardCheck className="w-4 h-4" /> QA Checklist ({selected.checklist?.length || 0} Test Scenarios)
              </h3>
              <div className="space-y-2">
                {(selected.checklist || []).map((item) => (
                  <div key={item._id} className="p-2.5 rounded-lg bg-[var(--surface-muted)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)]">{item.title}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">{item.expectedBehaviour}</div>
                    </div>
                    {canQa ? (
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => updateChecklistItem(item._id, 'pass')}
                          className={`px-2 py-1 rounded text-[11px] ${
                            item.status === 'pass' ? 'bg-emerald-600 text-white' : 'bg-[var(--surface-card)]'
                          }`}
                        >
                          Pass
                        </button>
                        <button
                          onClick={() => updateChecklistItem(item._id, 'fail')}
                          className={`px-2 py-1 rounded text-[11px] ${
                            item.status === 'fail' ? 'bg-rose-600 text-white' : 'bg-[var(--surface-card)]'
                          }`}
                        >
                          Fail
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] capitalize">{item.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Release Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-md rounded-2xl bg-[var(--surface-card)] border border-[var(--border-color)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">New Release Request</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              required
              value={form.project}
              onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            >
              <option value="">Select Project</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                placeholder="1.0.0"
                value={form.version}
                onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))}
                className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
              />
              <select
                value={form.platform}
                onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))}
                className="h-10 px-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
              >
                {['web', 'android', 'ios', 'backend', 'other'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                value={form.releaseType}
                onChange={(e) => setForm((f) => ({ ...f, releaseType: e.target.value }))}
                className="h-10 px-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
              >
                {['major', 'minor', 'patch', 'hotfix'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              placeholder="Release notes & summary..."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full p-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm font-medium">
                Create Release
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default ProjectReleases;
