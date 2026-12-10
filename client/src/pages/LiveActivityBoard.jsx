import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  Activity,
  Clock,
  Coffee,
  Eye,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Timer,
  ExternalLink,
  Shield,
} from 'lucide-react';

export const LiveActivityBoard = () => {
  const { startViewAs } = useAuth();
  const { toast } = useToast();
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewAsPrompt, setViewAsPrompt] = useState(null); // { userId, employeeId, name, roleKey }
  const [viewAsReason, setViewAsReason] = useState('');

  const fetchBoard = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get('/admin/live-activity');
      if (res.success && res.data) {
        setBoard(res.data);
      }
    } catch (err) {
      console.error('Failed to load live activity board', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBoard();
    const interval = setInterval(() => fetchBoard(true), 30000); // 30s live polling
    return () => clearInterval(interval);
  }, [fetchBoard]);

  const formatTimeIST = (iso) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleConfirmViewAs = async (e) => {
    e.preventDefault();
    if (!viewAsPrompt) return;
    try {
      await startViewAs({
        targetUserId: viewAsPrompt.userId,
        targetEmployeeId: viewAsPrompt.employeeId,
        reason: viewAsReason.trim(),
      });
      setViewAsPrompt(null);
      setViewAsReason('');
    } catch (err) {
      toast.error(err.message || 'Failed to start View-As session');
    }
  };

  const employees = board?.employees || [];
  const filtered = employees.filter((row) => {
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      row.name.toLowerCase().includes(q) ||
      row.employeeCode?.toLowerCase().includes(q) ||
      row.department?.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  const stats = {
    clockedIn: employees.filter((e) => e.status === 'Clocked In').length,
    onBreak: employees.filter((e) => e.status === 'On Break').length,
    clockedOut: employees.filter((e) => e.status === 'Clocked Out').length,
    late: employees.filter((e) => e.isLate).length,
    runningTimers: employees.filter((e) => Boolean(e.runningTimer)).length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-brand-600" />
            <span>All Employees Today — Live Activity</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Read-only real-time board (updates every 30s) • IST ({board?.date || 'Today'})
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchBoard()}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Now</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Clocked In', value: stats.clockedIn, color: 'text-emerald-600' },
          { label: 'On Break', value: stats.onBreak, color: 'text-amber-600' },
          { label: 'Clocked Out', value: stats.clockedOut, color: 'text-slate-600 dark:text-slate-300' },
          { label: 'Late Today', value: stats.late, color: 'text-rose-600' },
          { label: 'Active Timers', value: stats.runningTimers, color: 'text-brand-600' },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k.label}</span>
            <p className={`text-2xl font-extrabold mt-1 ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name, code, or department..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="Clocked In">Clocked In</option>
          <option value="On Break">On Break</option>
          <option value="Clocked Out">Clocked Out</option>
          <option value="Not Clocked In">Not Clocked In</option>
          <option value="On Leave">On Leave</option>
          <option value="Remote">Remote</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 overflow-x-auto shadow-sm">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 text-slate-400 uppercase font-bold text-[10px]">
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-3">First In</th>
              <th className="py-3 px-3">Last Punch</th>
              <th className="py-3 px-3">Breaks</th>
              <th className="py-3 px-3">Worked</th>
              <th className="py-3 px-3">Status & Flags</th>
              <th className="py-3 px-3">Activity Tracker</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="8" className="py-10 text-center text-slate-400">
                  {loading ? 'Loading live board...' : 'No matching employees found.'}
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.employeeId} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{row.name}</span>
                      {row.isProtected && (
                        <Shield className="w-3.5 h-3.5 text-brand-500" title="Protected Subject" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {row.employeeCode} • {row.department}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono">{formatTimeIST(row.firstPunch)}</td>
                  <td className="py-3 px-3 font-mono">
                    {formatTimeIST(row.lastPunch)}
                    {row.lastPunchType && (
                      <span className="block text-[10px] text-slate-400 uppercase">{row.lastPunchType}</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    {row.breaks?.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                        <Coffee className="w-3 h-3" />
                        {row.breaks.length} break{row.breaks.length > 1 ? 's' : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono font-semibold">{row.workedFormatted}</td>
                  <td className="py-3 px-3 space-y-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        row.status === 'Clocked In'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : row.status === 'On Break'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {row.status}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {row.isLate && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 text-[10px] font-semibold">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Late {row.lateMinutes}m
                        </span>
                      )}
                      {row.isEarlyExit && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-semibold">
                          Early Exit
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {row.runningTimer ? (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <Timer className="w-3.5 h-3.5 animate-pulse shrink-0" />
                        <span className="truncate max-w-[140px]">
                          {row.runningTimer.task || row.runningTimer.project || 'Running'}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {row.trackerMinutesToday > 0 ? `${row.trackerMinutesToday}m logged` : 'Idle'}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        to={`/hrms/employees/${row.employeeId}?tab=live-activity`}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Live</span>
                      </Link>
                      {row.userId && (
                        <button
                          type="button"
                          onClick={() =>
                            setViewAsPrompt({
                              userId: row.userId,
                              employeeId: row.employeeId,
                              name: row.name,
                              roleKey: row.roleKey,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View As</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* View As Confirmation Modal (Reason mandatory when target is another Super Admin) */}
      {viewAsPrompt && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-700 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-5 h-5 text-brand-600" />
              <span>View as {viewAsPrompt.name}</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              This opens the ERP in <strong>read-only mode</strong> exactly as {viewAsPrompt.name} sees it. This
              session will be recorded in the Super Admin AccessLog.
              {viewAsPrompt.roleKey === 'super_admin' &&
                ' A reason is strictly mandatory because this account is another Super Admin.'}
            </p>
            <form onSubmit={handleConfirmViewAs} className="space-y-3">
              <input
                type="text"
                required={viewAsPrompt.roleKey === 'super_admin'}
                value={viewAsReason}
                onChange={(e) => setViewAsReason(e.target.value)}
                placeholder={
                  viewAsPrompt.roleKey === 'super_admin'
                    ? 'Reason (mandatory for Super Admin)...'
                    : 'Reason (optional)...'
                }
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setViewAsPrompt(null)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer"
                >
                  Start Read-Only View
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LiveActivityBoard;
