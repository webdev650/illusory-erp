import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { formatIST } from '../utils/dateTime';
import { Card, PageHeader, Button } from '../components/ui';
import { KeyRound, ShieldCheck, Copy, Check } from 'lucide-react';

export const AccountSetup = () => {
  const [rows, setRows] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tempCred, setTempCred] = useState(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/hr/account-setup');
      if (res.success && res.data) {
        setRows(res.data.rows || []);
        setShifts(res.data.shifts || []);
      }
    } catch (err) {
      setMsg(err.message || 'Unable to load account setup');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleResetPassword = async (empId) => {
    try {
      const res = await api.post(`/hr/account-setup/${empId}/reset-password`);
      if (res.success) {
        setTempCred(res.data);
        setCopied(false);
        load();
      }
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleUpdate = async (empId, payload) => {
    try {
      const res = await api.patch(`/hr/account-setup/${empId}`, payload);
      if (res.success) {
        setMsg('Updated shift / manager successfully');
        load();
      }
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <PageHeader
        title="HR Account Setup"
        subtitle="Audit logins, reset 7-day temporary passwords, assign 7.75h shifts, and set reporting managers"
      />

      {msg && (
        <div className="p-3 rounded-2xl bg-brand-50 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="font-bold">✕</button>
        </div>
      )}

      {tempCred && (
        <Card className="p-4 border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" /> Temporary Password Generated (Shown Once — Expires {formatIST(tempCred.expiresAt)})
            </span>
            <button onClick={() => setTempCred(null)} className="text-xs font-bold text-slate-500">✕</button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>Email: <strong>{tempCred.email}</strong></span>
            <code className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border font-mono font-bold">
              {tempCred.temporaryPassword}
            </code>
            <Button
              size="sm"
              variant="outline"
              icon={copied ? Check : Copy}
              onClick={() => {
                navigator.clipboard.writeText(tempCred.temporaryPassword);
                setCopied(true);
              }}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="p-3">Employee</th>
              <th className="p-3">Role / Login</th>
              <th className="p-3">Shift (7.75h)</th>
              <th className="p-3">Reporting Manager</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-400">Loading staff accounts...</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r._id}>
                  <td className="p-3">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {r.name}{' '}
                      {r.isDemo && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[9px] uppercase">
                          Demo
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">{r.email}</p>
                  </td>
                  <td className="p-3">
                    <span className="capitalize font-semibold">{r.roleKey || 'No login'}</span>
                    {r.mustChangePassword && (
                      <span className="block text-[10px] text-amber-600 font-semibold">Temp password pending</span>
                    )}
                  </td>
                  <td className="p-3">
                    <select
                      value={r.shift?._id || ''}
                      onChange={(e) => handleUpdate(r._id, { shiftId: e.target.value || null })}
                      className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <option value="">Default / Unassigned</option>
                      {shifts.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} ({((s.workingMinutes || 465) / 60).toFixed(2)}h)
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-3">
                    <select
                      value={r.reportingManager?._id || ''}
                      onChange={(e) => handleUpdate(r._id, { reportingManagerId: e.target.value || null })}
                      className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <option value="">No Manager</option>
                      {rows
                        .filter((m) => m._id !== r._id)
                        .map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="p-3 text-right">
                    {r.hasLogin && (
                      <Button size="sm" variant="outline" icon={KeyRound} onClick={() => handleResetPassword(r._id)}>
                        Reset Temp Password
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export default AccountSetup;
