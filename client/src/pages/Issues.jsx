import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import {
  AlertTriangle,
  Plus,
  Search,
  Play,
  Square,
  Columns,
  Table as TableIcon,
  Settings2,
  X,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ISSUE_STATUSES = ['open', 'in_progress', 'in_review', 'resolved', 'closed', 'reopened'];

export function Issues() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('issue.create');
  const canUpdate = hasPermission('issue.update');

  const [issues, setIssues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('table'); // table | kanban
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    project: true,
    timer: true,
    status: true,
    owners: true,
    assignees: true,
    issueType: true,
    severity: true,
    priority: true,
    created: true,
    due: true,
  });

  const [filters, setFilters] = useState({
    project: '',
    status: '',
    hasRunningTimer: '',
    search: '',
    startDate: '',
    dueDate: '',
  });

  const [selectedIssue, setSelectedIssue] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newIssue, setNewIssue] = useState({
    title: '',
    project: '',
    issueType: 'bug',
    severity: 'medium',
    priority: 'medium',
    description: '',
  });
  const [toast, setToast] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.project) params.set('project', filters.project);
      if (filters.status) params.set('status', filters.status);
      if (filters.hasRunningTimer) params.set('hasRunningTimer', filters.hasRunningTimer);
      if (filters.search) params.set('search', filters.search);
      if (filters.startDate) params.set('startDate', filters.startDate);
      if (filters.dueDate) params.set('dueDate', filters.dueDate);

      const [issRes, projRes] = await Promise.all([
        api.get(`/issues?${params.toString()}`),
        api.get('/projects'),
      ]);
      setIssues(issRes.data?.data?.items || []);
      setTotal(issRes.data?.data?.pagination?.total || 0);
      setProjects(projRes.data?.data?.projects || projRes.data?.data || []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load issues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [filters.project, filters.status, filters.hasRunningTimer]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/issues', newIssue);
      setShowCreateModal(false);
      setNewIssue({ title: '', project: '', issueType: 'bug', severity: 'medium', priority: 'medium', description: '' });
      notify('Issue created');
      fetchData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to create issue');
    }
  };

  const toggleTimer = async (issue, e) => {
    e?.stopPropagation();
    try {
      if (issue.activeTimer) {
        await api.post(`/issues/${issue._id}/timer/stop`);
        notify('Timer stopped and logged');
      } else {
        await api.post(`/issues/${issue._id}/timer/start`);
        notify('Timer started');
      }
      fetchData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Timer action failed');
    }
  };

  const updateStatus = async (issueId, status) => {
    try {
      await api.put(`/issues/${issueId}`, { status });
      fetchData();
      if (selectedIssue?._id === issueId) {
        const res = await api.get(`/issues/${issueId}`);
        setSelectedIssue(res.data?.data);
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Update failed');
    }
  };

  const postComment = async () => {
    if (!commentText.trim() || !selectedIssue) return;
    try {
      const res = await api.post(`/issues/${selectedIssue._id}/comments`, { text: commentText });
      setSelectedIssue(res.data?.data);
      setCommentText('');
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to post comment');
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1440px] mx-auto">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-rose-500" />
            Issues
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Track bugs, defects, client feedback, and project risks across your assigned projects.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-color)] overflow-hidden">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-2 text-xs flex items-center gap-1 min-h-[40px] ${
                viewMode === 'table' ? 'bg-[var(--brand-600)] text-white' : 'bg-[var(--surface-card)] text-[var(--text-secondary)]'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" /> Table
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-2 text-xs flex items-center gap-1 min-h-[40px] ${
                viewMode === 'kanban' ? 'bg-[var(--brand-600)] text-white' : 'bg-[var(--surface-card)] text-[var(--text-secondary)]'
              }`}
            >
              <Columns className="w-3.5 h-3.5" /> Kanban
            </button>
          </div>

          <div className="relative">
            <button
              onClick={() => setShowColumnMenu((v) => !v)}
              className="p-2.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] min-h-[40px]"
              title="Configure columns"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            {showColumnMenu && (
              <div className="absolute right-0 mt-1 w-48 p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] shadow-xl z-30 space-y-1.5">
                <div className="text-xs font-semibold text-[var(--text-primary)] mb-1">Columns</div>
                {Object.keys(visibleCols).map((col) => (
                  <label key={col} className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibleCols[col]}
                      onChange={() => setVisibleCols((prev) => ({ ...prev, [col]: !prev[col] }))}
                    />
                    <span className="capitalize">{col.replace(/([A-Z])/g, ' $1')}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {canCreate && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 rounded-lg bg-[var(--brand-600)] hover:bg-[var(--brand-700)] text-white text-sm font-medium flex items-center gap-1.5 min-h-[40px]"
            >
              <Plus className="w-4 h-4" /> New Issue
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <select
          value={filters.project}
          onChange={(e) => setFilters((f) => ({ ...f, project: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>

        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
        >
          <option value="">All Statuses</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>

        <select
          value={filters.hasRunningTimer}
          onChange={(e) => setFilters((f) => ({ ...f, hasRunningTimer: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
        >
          <option value="">Running Timer: Any</option>
          <option value="yes">Running Timer: Yes</option>
          <option value="no">Running Timer: No</option>
        </select>

        <input
          type="date"
          value={filters.startDate}
          onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
          title="Start date"
        />

        <input
          type="date"
          value={filters.dueDate}
          onChange={(e) => setFilters((f) => ({ ...f, dueDate: e.target.value }))}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
          title="Due date"
        />

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search issues..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && fetchData()}
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>

      {/* Empty State */}
      {!loading && issues.length === 0 ? (
        <div className="p-12 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] flex flex-col items-center justify-center text-center">
          <svg width="88" height="88" viewBox="0 0 88 88" fill="none" className="mb-3 opacity-80">
            <rect x="14" y="18" width="60" height="52" rx="10" stroke="currentColor" strokeWidth="2" className="text-[var(--border-color)]" />
            <circle cx="44" cy="40" r="10" stroke="currentColor" strokeWidth="2" className="text-[var(--brand-500)]" />
            <path d="M44 36v5M44 45h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="text-[var(--brand-500)]" />
            <path d="M28 58h32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-[var(--text-secondary)]" />
          </svg>
          <p className="text-sm font-medium text-[var(--text-primary)]">No data found</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">No issues match your current filters.</p>
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {ISSUE_STATUSES.map((st) => {
            const colItems = issues.filter((i) => i.status === st);
            return (
              <div key={st} className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--text-secondary)]">
                  <span>{st.replace('_', ' ')}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)]">{colItems.length}</span>
                </div>
                {colItems.map((iss) => (
                  <div
                    key={iss._id}
                    onClick={() => setSelectedIssue(iss)}
                    className="p-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] cursor-pointer hover:border-[var(--brand-500)] space-y-1.5"
                  >
                    <div className="text-[11px] font-mono text-[var(--brand-500)]">{iss.issueCode}</div>
                    <div className="text-xs font-medium text-[var(--text-primary)] line-clamp-2">{iss.title}</div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span className="capitalize">{iss.severity}</span>
                      <span>{iss.project?.name}</span>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)] bg-[var(--surface-muted)]/50">
                  <th className="p-3">Issue Title</th>
                  {visibleCols.project && <th className="p-3">Project</th>}
                  {visibleCols.timer && <th className="p-3">Timer</th>}
                  {visibleCols.status && <th className="p-3">Status</th>}
                  {visibleCols.issueType && <th className="p-3">Type</th>}
                  {visibleCols.severity && <th className="p-3">Severity</th>}
                  {visibleCols.priority && <th className="p-3">Priority</th>}
                  {visibleCols.due && <th className="p-3">Due</th>}
                </tr>
              </thead>
              <tbody>
                {issues.map((iss) => (
                  <tr
                    key={iss._id}
                    onClick={() => setSelectedIssue(iss)}
                    className="border-b border-[var(--border-color)]/60 hover:bg-[var(--surface-muted)]/40 cursor-pointer"
                  >
                    <td className="p-3 font-medium text-[var(--text-primary)]">
                      <span className="font-mono text-xs text-[var(--brand-500)] mr-2">{iss.issueCode}</span>
                      {iss.title}
                    </td>
                    {visibleCols.project && <td className="p-3 text-[var(--text-secondary)]">{iss.project?.name}</td>}
                    {visibleCols.timer && (
                      <td className="p-3">
                        <button
                          onClick={(e) => toggleTimer(iss, e)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium min-h-[32px] ${
                            iss.activeTimer
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-[var(--surface-muted)] text-[var(--text-primary)]'
                          }`}
                        >
                          {iss.activeTimer ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          {iss.loggedMinutes || 0}m
                        </button>
                      </td>
                    )}
                    {visibleCols.status && (
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-xs capitalize bg-[var(--surface-muted)]">
                          {iss.status.replace('_', ' ')}
                        </span>
                      </td>
                    )}
                    {visibleCols.issueType && <td className="p-3 capitalize">{iss.issueType.replace('_', ' ')}</td>}
                    {visibleCols.severity && <td className="p-3 capitalize">{iss.severity}</td>}
                    {visibleCols.priority && <td className="p-3 capitalize">{iss.priority}</td>}
                    {visibleCols.due && (
                      <td className="p-3 text-xs text-[var(--text-secondary)]">
                        {iss.dueDate ? new Date(iss.dueDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 text-xs text-[var(--text-secondary)] border-t border-[var(--border-color)]">
            Showing {issues.length} of {total} entries
          </div>
        </div>
      )}

      {/* Issue Drawer */}
      {selectedIssue && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-lg bg-[var(--surface-card)] h-full overflow-y-auto p-5 space-y-4 border-l border-[var(--border-color)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-[var(--brand-500)]">{selectedIssue.issueCode}</div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">{selectedIssue.title}</h2>
              </div>
              <button onClick={() => setSelectedIssue(null)} className="p-2 rounded-lg hover:bg-[var(--surface-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              {canUpdate && (
                <select
                  value={selectedIssue.status}
                  onChange={(e) => updateStatus(selectedIssue._id, e.target.value)}
                  className="h-9 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
                >
                  {ISSUE_STATUSES.map((s) => (
                    <option key={s} value={s}>{s.replace('_', ' ')}</option>
                  ))}
                </select>
              )}
              <button
                onClick={(e) => toggleTimer(selectedIssue, e)}
                className="h-9 px-3 rounded-lg bg-[var(--brand-600)] text-white text-xs flex items-center gap-1"
              >
                {selectedIssue.activeTimer ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {selectedIssue.activeTimer ? 'Stop Timer' : 'Start Timer'} ({selectedIssue.loggedMinutes || 0}m)
              </button>
            </div>

            <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
              {selectedIssue.description || 'No description provided.'}
            </p>

            <div className="border-t border-[var(--border-color)] pt-3 space-y-3">
              <h3 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1">
                <MessageSquare className="w-3.5 h-3.5" /> Comments ({selectedIssue.comments?.length || 0})
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(selectedIssue.comments || []).map((c, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-[var(--surface-muted)] text-xs">
                    <div className="text-[var(--text-primary)]">{c.text}</div>
                    <div className="text-[10px] text-[var(--text-secondary)] mt-1">
                      {new Date(c.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </div>
                  </div>
                ))}
              </div>
              {canUpdate && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add a comment..."
                    className="flex-1 h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
                  />
                  <button onClick={postComment} className="px-4 h-10 rounded-lg bg-[var(--brand-600)] text-white text-xs">
                    Send
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl bg-[var(--surface-card)] border border-[var(--border-color)] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">Create Issue</h2>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              placeholder="Issue title"
              value={newIssue.title}
              onChange={(e) => setNewIssue((v) => ({ ...v, title: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            />
            <select
              required
              value={newIssue.project}
              onChange={(e) => setNewIssue((v) => ({ ...v, project: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            >
              <option value="">Select Project</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newIssue.issueType}
                onChange={(e) => setNewIssue((v) => ({ ...v, issueType: e.target.value }))}
                className="h-10 px-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
              >
                <option value="bug">Bug</option>
                <option value="defect">Defect</option>
                <option value="client_feedback">Client Feedback</option>
                <option value="risk">Risk</option>
              </select>
              <select
                value={newIssue.severity}
                onChange={(e) => setNewIssue((v) => ({ ...v, severity: e.target.value }))}
                className="h-10 px-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
              >
                <option value="low">Low Sev</option>
                <option value="medium">Med Sev</option>
                <option value="high">High Sev</option>
                <option value="critical">Critical</option>
              </select>
              <select
                value={newIssue.priority}
                onChange={(e) => setNewIssue((v) => ({ ...v, priority: e.target.value }))}
                className="h-10 px-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
              >
                <option value="low">Low Pri</option>
                <option value="medium">Med Pri</option>
                <option value="high">High Pri</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <textarea
              rows={3}
              placeholder="Steps to reproduce or details..."
              value={newIssue.description}
              onChange={(e) => setNewIssue((v) => ({ ...v, description: e.target.value }))}
              className="w-full p-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm font-medium">
                Create Issue
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default Issues;
