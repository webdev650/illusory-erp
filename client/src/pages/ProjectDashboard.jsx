import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import {
  LayoutDashboard,
  FolderKanban,
  AlertTriangle,
  Clock,
  Rocket,
  Video,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';

export function ProjectDashboard() {
  const [data, setData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (projId = '') => {
    setLoading(true);
    setError('');
    try {
      const qs = projId ? `?project=${projId}` : '';
      const res = await api.get(`/projects/dashboard${qs}`);
      setData(res.data?.data || null);
      if (!projId && res.data?.data?.projects) {
        setProjects(res.data.data.projects);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load project dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('');
  }, []);

  if (loading && !data) {
    return (
      <div className="p-4 sm:p-6 space-y-4">
        <div className="h-10 w-64 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      </div>
    );
  }

  const counts = data?.counts || {};
  const tasksByStatus = Object.entries(data?.tasksByStatus || {});
  const issuesBySeverity = Object.entries(data?.issuesBySeverity || {});

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <LayoutDashboard className="w-6 h-6 text-[var(--brand-500)]" />
            Project Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Scope: <span className="font-medium capitalize">{data?.roleScope?.replace('_', ' ')}</span> · Visibility-enforced metrics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProject}
            onChange={(e) => {
              setSelectedProject(e.target.value);
              load(e.target.value);
            }}
            className="h-10 px-3 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
          >
            <option value="">All Visible Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/projects"
          className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] hover:border-[var(--brand-500)] transition"
        >
          <div className="flex items-center justify-between text-[var(--text-secondary)] text-xs font-medium">
            <span>ACTIVE PROJECTS</span>
            <FolderKanban className="w-4 h-4 text-[var(--brand-500)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{counts.projects || 0}</div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">{counts.tasks || 0} total tasks</div>
        </Link>

        <Link
          to="/tasks"
          className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] hover:border-[var(--brand-500)] transition"
        >
          <div className="flex items-center justify-between text-[var(--text-secondary)] text-xs font-medium">
            <span>OVERDUE & DUE TODAY</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {counts.overdueTasks || 0} <span className="text-sm font-normal text-[var(--text-secondary)]">/ {counts.dueTodayTasks || 0} today</span>
          </div>
          <div className="mt-1 text-xs text-red-400">{counts.blockedTasks || 0} blocked / on hold</div>
        </Link>

        <Link
          to="/projects/issues"
          className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] hover:border-[var(--brand-500)] transition"
        >
          <div className="flex items-center justify-between text-[var(--text-secondary)] text-xs font-medium">
            <span>OPEN ISSUES</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{counts.issues || 0}</div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">Click to inspect issue tracker</div>
        </Link>

        <Link
          to="/projects/releases"
          className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] hover:border-[var(--brand-500)] transition"
        >
          <div className="flex items-center justify-between text-[var(--text-secondary)] text-xs font-medium">
            <span>RELEASES & MEETINGS</span>
            <Rocket className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {counts.releasesPendingApproval || 0} <span className="text-sm font-normal text-[var(--text-secondary)]">pending</span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] flex items-center gap-1">
            <Video className="w-3.5 h-3.5" /> {counts.meetingsToday || 0} meetings today
          </div>
        </Link>
      </div>

      {/* Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Tasks by Status</h2>
          {tasksByStatus.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No tasks in current scope.</p>
          ) : (
            <div className="space-y-2">
              {tasksByStatus.map(([status, count]) => {
                const pct = counts.tasks ? Math.round((count / counts.tasks) * 100) : 0;
                return (
                  <div key={status} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="capitalize text-[var(--text-primary)]">{status.replace(/_/g, ' ')}</span>
                      <span className="text-[var(--text-secondary)]">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div className="h-full bg-[var(--brand-500)] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Issues by Severity</h2>
          {issuesBySeverity.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No open issues reported.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {issuesBySeverity.map(([sev, count]) => (
                <div key={sev} className="p-3 rounded-lg bg-[var(--surface-muted)] flex items-center justify-between">
                  <span className="text-xs font-medium capitalize text-[var(--text-primary)]">{sev}</span>
                  <span className="text-base font-bold text-[var(--text-primary)]">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Team Workload (respects >= 3 group privacy) */}
      <div className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Team Workload (Open Tasks)</h2>
          <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" /> Groups under 3 hidden for non-Super Admins
          </span>
        </div>
        {(!data?.workload || data.workload.length === 0) ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No workload breakdown available (either fewer than 3 assignees or no open tasks).
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.workload.map((w) => (
              <div key={w.employeeId} className="p-3 rounded-lg border border-[var(--border-color)] flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--text-primary)]">{w.name}</span>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--brand-500)]/15 text-[var(--brand-500)]">
                  {w.openTasks} open
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Project Health Table */}
      <div className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Project Health</h2>
        {(data?.projects || []).length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No projects in your scope.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-3">Project</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2 pr-3">Progress</th>
                  <th className="py-2 pr-3">Health</th>
                  {data?.canViewBudget && <th className="py-2 pr-3">Budget (INR)</th>}
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <tr key={p._id} className="border-b border-[var(--border-color)]/60">
                    <td className="py-2.5 pr-3 font-medium text-[var(--text-primary)]">
                      <Link to={`/projects/${p._id}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{p.category || 'General'}</td>
                    <td className="py-2.5 pr-3 uppercase text-xs">{p.mode || 'free'}</td>
                    <td className="py-2.5 pr-3">
                      {p.doneCount}/{p.taskCount} tasks
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          p.health === 'on_track'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : p.health === 'at_risk'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" /> {p.health.replace('_', ' ')}
                      </span>
                    </td>
                    {data?.canViewBudget && (
                      <td className="py-2.5 pr-3 font-mono">
                        {p.budget?.amount != null ? `₹${(p.budget.amount / 100).toLocaleString('en-IN')}` : '—'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default ProjectDashboard;
