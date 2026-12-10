import React, { useState, useEffect, useMemo } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { TaskModal } from '../components/TaskModal';
import {
  CheckSquare,
  Search,
  Plus,
  Columns,
  Table as TableIcon,
  List as ListIcon,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Clock,
  MessageSquare,
  Paperclip,
  Play,
  Bookmark,
  Download,
  SlidersHorizontal,
} from 'lucide-react';

const PRIORITY_COLORS = {
  urgent: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  high: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  medium: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  low: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
};

const DEFAULT_COLUMNS = [
  { key: 'open', name: 'Open', color: '#64748b', type: 'open' },
  { key: 'active', name: 'Active', color: '#3b82f6', type: 'active' },
  { key: 'on_hold', name: 'On Hold', color: '#f59e0b', type: 'blocked' },
  { key: 'qa_round', name: 'QA round', color: '#8b5cf6', type: 'review' },
  { key: 'done', name: 'Done', color: '#10b981', type: 'done' },
];

// Normalize legacy statuses onto workflow columns when displaying
const normalizeStatusKey = (st, colKeys) => {
  if (colKeys.includes(st)) return st;
  const map = {
    todo: 'open',
    backlog: 'open',
    in_progress: 'active',
    blocked: 'on_hold',
    in_review: 'qa_round',
    done: 'done',
  };
  const mapped = map[st];
  return mapped && colKeys.includes(mapped) ? mapped : colKeys[0] || 'open';
};

export const Tasks = () => {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission('task.create');
  const canUpdate = hasPermission('task.update');

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('board'); // board | table | list
  const [scopeFilter, setScopeFilter] = useState('all'); // all | assigned_to_me | created_by_me | following | overdue | due_today | blocked
  const [projectFilter, setProjectFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(20);
  const [unassignedCollapsed, setUnassignedCollapsed] = useState(true);
  const [collapsedCols, setCollapsedCols] = useState({});
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [quickAddCol, setQuickAddCol] = useState(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const [toast, setToast] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [tasksRes, projRes, cfgRes] = await Promise.all([
        api.get('/tasks?limit=100'),
        api.get('/projects'),
        api.get('/projects/config'),
      ]);
      const tData = tasksRes.data?.data;
      setTasks(Array.isArray(tData) ? tData : tData?.tasks || tData?.items || []);
      const pData = projRes.data?.data;
      setProjects(Array.isArray(pData) ? pData : pData?.projects || []);
      setConfig(cfgRes.data?.data?.config || null);
      setWorkflows(cfgRes.data?.data?.workflows || []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const columns = useMemo(() => {
    if (projectFilter) {
      const proj = projects.find((p) => p._id === projectFilter);
      const wf = workflows.find((w) => w._id === proj?.workflow) || workflows.find((w) => w.category === proj?.category);
      if (wf?.statuses?.length) return wf.statuses;
    }
    return workflows[0]?.statuses || DEFAULT_COLUMNS;
  }, [projectFilter, projects, workflows]);

  const colKeys = useMemo(() => columns.map((c) => c.key), [columns]);
  const myEmpId = user?.employee?._id || user?.employee;

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    return tasks.filter((t) => {
      if (projectFilter && String(t.project?._id || t.project) !== projectFilter) return false;
      if (typeFilter && t.type !== typeFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        const match =
          t.title?.toLowerCase().includes(q) ||
          t.taskCode?.toLowerCase().includes(q) ||
          t.project?.name?.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (scopeFilter === 'assigned_to_me' && myEmpId) {
        if (!(t.assignees || []).some((a) => String(a._id || a) === String(myEmpId))) return false;
      } else if (scopeFilter === 'created_by_me' && myEmpId) {
        if (String(t.reporter?._id || t.reporter) !== String(myEmpId)) return false;
      } else if (scopeFilter === 'following' && myEmpId) {
        if (!(t.followers || []).some((f) => String(f._id || f) === String(myEmpId))) return false;
      } else if (scopeFilter === 'overdue') {
        if (!t.dueDate || new Date(t.dueDate) >= now || t.status === 'done') return false;
      } else if (scopeFilter === 'due_today') {
        if (!t.dueDate) return false;
        const d = new Date(t.dueDate);
        if (d < now || d > endOfToday) return false;
      } else if (scopeFilter === 'blocked') {
        if (!['on_hold', 'blocked'].includes(t.status)) return false;
      }
      return true;
    });
  }, [tasks, projectFilter, typeFilter, search, scopeFilter, myEmpId]);

  const unassignedTasks = useMemo(
    () => filteredTasks.filter((t) => !t.assignees || t.assignees.length === 0),
    [filteredTasks]
  );

  const handleStatusMove = async (taskId, nextStatus) => {
    if (!canUpdate) return;
    try {
      await api.patch(`/tasks/${taskId}/status`, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status: nextStatus } : t)));
      notify('Task moved');
    } catch (err) {
      notify(err?.response?.data?.message || 'Transition blocked by workflow or permissions');
    }
  };

  const handleQuickAdd = async (colKey) => {
    if (!quickTitle.trim()) return;
    const targetProject = projectFilter || projects[0]?._id;
    if (!targetProject) {
      notify('Select or create a project first');
      return;
    }
    try {
      await api.post('/tasks', {
        title: quickTitle.trim(),
        project: targetProject,
        status: colKey,
        type: typeFilter || 'task',
      });
      setQuickTitle('');
      setQuickAddCol(null);
      notify('Task created');
      fetchAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to create task');
    }
  };

  const saveCurrentView = async () => {
    try {
      await api.put('/preferences', {
        savedTaskViews: [{ name: `View (${scopeFilter})`, scopeFilter, projectFilter, typeFilter, viewMode }],
      });
      setShowMoreMenu(false);
      notify('View saved to your preferences');
    } catch {
      notify('Could not save view');
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Code', 'Title', 'Project', 'Status', 'Priority', 'Due Date (IST)'],
      ...filteredTasks.map((t) => [
        t.taskCode || '',
        `"${(t.title || '').replace(/"/g, '""')}"`,
        `"${(t.project?.name || '').replace(/"/g, '""')}"`,
        t.status,
        t.priority,
        t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '',
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tasks-export.csv';
    a.click();
    URL.revokeObjectURL(url);
    setShowMoreMenu(false);
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1440px] mx-auto">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm shadow-lg">
          {toast}
        </div>
      )}

      {/* Header + View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <CheckSquare className="w-6 h-6 text-[var(--brand-500)]" />
            Tasks
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Workflow-driven Kanban board, table, and list views scoped to your projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-color)] overflow-hidden">
            {[
              { id: 'board', label: 'Board', icon: Columns },
              { id: 'table', label: 'Table', icon: TableIcon },
              { id: 'list', label: 'List', icon: ListIcon },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  onClick={() => setViewMode(v.id)}
                  className={`px-3 py-2 text-xs flex items-center gap-1 min-h-[40px] ${
                    viewMode === v.id
                      ? 'bg-[var(--brand-600)] text-white'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {v.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowMobileFilters((v) => !v)}
            className="sm:hidden px-3 py-2 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-xs flex items-center gap-1 min-h-[40px]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
          </button>

          <div className="relative">
            <button
              onClick={() => setShowMoreMenu((v) => !v)}
              className="p-2.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-[var(--text-secondary)] min-h-[40px]"
              title="More options"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {showMoreMenu && (
              <div className="absolute right-0 mt-1 w-44 p-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] shadow-xl z-30 text-xs space-y-1">
                <button onClick={exportCsv} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--surface-muted)] flex items-center gap-2">
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button onClick={saveCurrentView} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--surface-muted)] flex items-center gap-2">
                  <Bookmark className="w-3.5 h-3.5" /> Save View
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div
        className={`${
          showMobileFilters ? 'grid' : 'hidden sm:grid'
        } grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)]`}
      >
        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        >
          <option value="all">All Tasks</option>
          <option value="assigned_to_me">Assigned to me</option>
          <option value="created_by_me">Created by me</option>
          <option value="following">Following</option>
          <option value="overdue">Overdue</option>
          <option value="due_today">Due today</option>
          <option value="blocked">Blocked / On Hold</option>
        </select>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
        >
          <option value="">All Task Types</option>
          {(config?.taskTypes || []).map((tt) => (
            <option key={tt.key} value={tt.key}>{tt.label}</option>
          ))}
        </select>

        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by code, title, project..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
          />
        </div>
      </div>

      {/* Board / Table / List */}
      {loading ? (
        <div className="h-64 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] animate-pulse" />
      ) : viewMode === 'board' ? (
        <div className="space-y-2">
          <div className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between">
            <span>Hold Shift + mouse wheel to scroll horizontally</span>
            <span>{filteredTasks.length} tasks</span>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-4 items-start">
            {/* Collapsible UnAssigned Strip */}
            <div
              className={`shrink-0 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] transition-all ${
                unassignedCollapsed ? 'w-12 py-3 flex flex-col items-center' : 'w-64 p-3 space-y-2'
              }`}
            >
              <button
                onClick={() => setUnassignedCollapsed((v) => !v)}
                className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]"
                title="Toggle UnAssigned"
              >
                {unassignedCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                {!unassignedCollapsed && <span>UnAssigned ({unassignedTasks.length})</span>}
              </button>
              {unassignedCollapsed ? (
                <span className="mt-4 text-[11px] font-semibold text-[var(--text-secondary)] [writing-mode:vertical-rl] rotate-180">
                  UnAssigned ({unassignedTasks.length})
                </span>
              ) : (
                unassignedTasks.map((t) => (
                  <div
                    key={t._id}
                    onClick={() => setSelectedTask(t)}
                    className="p-2.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs cursor-pointer"
                  >
                    <div className="font-mono text-[10px] text-[var(--brand-500)]">{t.taskCode}</div>
                    <div className="font-medium text-[var(--text-primary)]">{t.title}</div>
                  </div>
                ))
              )}
            </div>

            {/* Workflow Columns */}
            {columns.map((col) => {
              const colTasks = filteredTasks.filter(
                (t) => normalizeStatusKey(t.status, colKeys) === col.key
              );
              const isCollapsed = collapsedCols[col.key];
              return (
                <div
                  key={col.key}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const taskId = e.dataTransfer.getData('text/plain');
                    if (taskId) handleStatusMove(taskId, col.key);
                  }}
                  className={`shrink-0 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] transition-all ${
                    isCollapsed ? 'w-12 py-3 flex flex-col items-center' : 'w-72 sm:w-80 p-3 space-y-2.5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    {!isCollapsed && (
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white truncate"
                          style={{ backgroundColor: col.color || '#6366f1' }}
                        >
                          {col.name}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">{colTasks.length}</span>
                      </div>
                    )}
                    <button
                      onClick={() => setCollapsedCols((p) => ({ ...p, [col.key]: !p[col.key] }))}
                      className="p-1 rounded hover:bg-[var(--surface-muted)] text-[var(--text-secondary)]"
                    >
                      {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                    </button>
                  </div>

                  {!isCollapsed && (
                    <>
                      {canCreate && (
                        <div>
                          {quickAddCol === col.key ? (
                            <div className="space-y-1.5">
                              <input
                                autoFocus
                                placeholder="Task title..."
                                value={quickTitle}
                                onChange={(e) => setQuickTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleQuickAdd(col.key);
                                  if (e.key === 'Escape') setQuickAddCol(null);
                                }}
                                className="w-full h-9 px-2.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
                              />
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => handleQuickAdd(col.key)}
                                  className="px-2.5 py-1 rounded bg-[var(--brand-600)] text-white text-xs"
                                >
                                  Add
                                </button>
                                <button
                                  onClick={() => setQuickAddCol(null)}
                                  className="px-2.5 py-1 rounded border border-[var(--border-color)] text-xs"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => setQuickAddCol(col.key)}
                              className="w-full py-1.5 rounded-lg border border-dashed border-[var(--border-color)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> Quick Add
                            </button>
                          )}
                        </div>
                      )}

                      {colTasks.length === 0 ? (
                        <div className="py-8 flex flex-col items-center text-center opacity-70">
                          <svg width="56" height="56" viewBox="0 0 56 56" fill="none" className="mb-2">
                            <rect x="10" y="12" width="36" height="26" rx="6" stroke="currentColor" strokeWidth="1.5" className="text-[var(--border-color)]" />
                            <path d="M18 22h20M18 28h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="text-[var(--text-secondary)]" />
                          </svg>
                          <span className="text-xs text-[var(--text-secondary)]">No tasks here yet</span>
                        </div>
                      ) : (
                        colTasks.map((t) => {
                          const isOverdue = t.dueDate && new Date(t.dueDate) < new Date() && col.type !== 'done';
                          return (
                            <div
                              key={t._id}
                              draggable={canUpdate}
                              onDragStart={(e) => e.dataTransfer.setData('text/plain', t._id)}
                              onClick={() => setSelectedTask(t)}
                              className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-color)] hover:border-[var(--brand-500)] cursor-pointer space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-[var(--brand-500)]">{t.taskCode}</span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] border capitalize ${PRIORITY_COLORS[t.priority] || ''}`}>
                                  {t.priority}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-[var(--text-primary)] line-clamp-2">
                                {t.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                                <span className="px-2 py-0.5 rounded bg-[var(--surface-card)]">{t.project?.name}</span>
                                <span className="capitalize">{t.type}</span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-color)]/50">
                                <div className="flex items-center gap-2">
                                  {t.dueDate && (
                                    <span className={`flex items-center gap-0.5 ${isOverdue ? 'text-rose-400 font-medium' : ''}`}>
                                      {isOverdue ? <AlertTriangle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                      {new Date(t.dueDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })}
                                    </span>
                                  )}
                                  {t.checklist?.length > 0 && (
                                    <span>
                                      {t.checklist.filter((c) => c.done).length}/{t.checklist.length}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  {t.attachments?.length > 0 && <Paperclip className="w-3 h-3" />}
                                  {t.commentCount > 0 && <MessageSquare className="w-3 h-3" />}
                                  <Play className="w-3 h-3 opacity-60" />
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)] bg-[var(--surface-muted)]/50">
                  <th className="p-3">Code</th>
                  <th className="p-3">Title</th>
                  <th className="p-3">Project</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Priority</th>
                  <th className="p-3">Due Date (IST)</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.slice(0, pageSize).map((t) => (
                  <tr
                    key={t._id}
                    onClick={() => setSelectedTask(t)}
                    className="border-b border-[var(--border-color)]/60 hover:bg-[var(--surface-muted)]/40 cursor-pointer"
                  >
                    <td className="p-3 font-mono text-xs text-[var(--brand-500)]">{t.taskCode}</td>
                    <td className="p-3 font-medium text-[var(--text-primary)]">{t.title}</td>
                    <td className="p-3 text-[var(--text-secondary)]">{t.project?.name}</td>
                    <td className="p-3">
                      <select
                        value={t.status}
                        disabled={!canUpdate}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => handleStatusMove(t._id, e.target.value)}
                        className="h-8 px-2 rounded bg-[var(--surface-muted)] border border-[var(--border-color)] text-xs"
                      >
                        {columns.map((c) => (
                          <option key={c.key} value={c.key}>{c.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 capitalize">{t.priority}</td>
                    <td className="p-3 text-xs text-[var(--text-secondary)]">
                      {t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between text-xs text-[var(--text-secondary)] border-t border-[var(--border-color)]">
            <span>Showing {Math.min(pageSize, filteredTasks.length)} of {filteredTasks.length} tasks</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-8 px-2 rounded bg-[var(--surface-muted)] border border-[var(--border-color)]"
            >
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        </div>
      )}

      {selectedTask && (
        <TaskModal
          task={selectedTask}
          isOpen={Boolean(selectedTask)}
          onClose={() => setSelectedTask(null)}
          onUpdated={() => {
            setSelectedTask(null);
            fetchAll();
          }}
        />
      )}
    </div>
  );
};

export default Tasks;
