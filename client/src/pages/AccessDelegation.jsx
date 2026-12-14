import React, { useEffect, useState } from 'react';
import { Shield, Plus, XCircle, Copy, FileText } from 'lucide-react';
import api from '../api/axios';
import { PageHeader, Card } from '../components/ui';

const STATUS_BADGES = {
  scheduled: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  active: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  expired: 'bg-slate-500/10 text-slate-500',
  revoked: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

export default function AccessDelegation() {
  const [grants, setGrants] = useState([]);
  const [awayLogs, setAwayLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('grants');

  const loadAll = async () => {
    try {
      setLoading(true);
      const [gRes, wRes] = await Promise.all([
        api.get('/delegations'),
        api.get('/delegations/while-away-report'),
      ]);
      if (gRes.data?.success) setGrants(gRes.data.data || []);
      if (wRes.data?.success) setAwayLogs(wRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRevoke = async (id) => {
    await api.post(`/delegations/${id}/revoke`, { revokeReason: 'Revoked by Super Admin' });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Access Delegation"
        subtitle="Grant time-bound, auditable access to active team members"
        icon={Shield}
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('grants')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'grants' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Access Grants ({grants.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('away')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'away' ? 'bg-brand-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          While You Were Away ({awayLogs.length})
        </button>
      </div>

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Loading delegations...</Card>
      ) : tab === 'grants' ? (
        <Card className="p-5 overflow-x-auto">
          {grants.length === 0 ? (
            <p className="text-xs text-slate-500">No access delegations created yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-400 uppercase text-[11px]">
                  <th className="py-2 pr-3">Grantee</th>
                  <th className="py-2 pr-3">Scope</th>
                  <th className="py-2 pr-3">Window (IST)</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Ends on Return</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {grants.map((g) => (
                  <tr key={g._id}>
                    <td className="py-2.5 pr-3 font-medium">{g.grantee?.name || g.grantee?.email}</td>
                    <td className="py-2.5 pr-3">{g.scope}</td>
                    <td className="py-2.5 pr-3 text-slate-500">
                      {new Date(g.startAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} →{' '}
                      {new Date(g.endAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_BADGES[g.status] || ''}`}>
                        {g.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">{g.endsOnGrantorReturn ? 'Yes' : 'No'}</td>
                    <td className="py-2.5">
                      {(g.status === 'active' || g.status === 'scheduled') && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(g._id)}
                          className="inline-flex items-center gap-1 text-rose-600 hover:underline font-semibold"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Revoke now
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      ) : (
        <Card className="p-5 overflow-x-auto">
          {awayLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No actions recorded under your delegations yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-400 uppercase text-[11px]">
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Resource</th>
                  <th className="py-2">Time (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {awayLogs.map((l) => (
                  <tr key={l._id}>
                    <td className="py-2.5 pr-3 font-medium">{l.actor?.name || l.actor?.email}</td>
                    <td className="py-2.5 pr-3">{l.action}</td>
                    <td className="py-2.5 pr-3">{l.resource}</td>
                    <td className="py-2.5 text-slate-500">
                      {new Date(l.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
}
