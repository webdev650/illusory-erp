import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import api from '../../api/axios';

export default function DelegatedAccessBanner() {
  const [grants, setGrants] = useState([]);
  const [openDetails, setOpenDetails] = useState(false);

  const fetchGrants = () => {
    api
      .get('/delegations/my')
      .then((res) => {
        if (res.data?.success) setGrants(res.data.data?.activeGrants || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchGrants();
    const timer = setInterval(fetchGrants, 60000);
    const onFocus = () => fetchGrants();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  if (!grants.length) return null;

  const primary = grants[0];
  const untilIST = new Date(primary.endAt).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <>
      <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-medium">
          <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          Delegated access from <strong>{primary.grantor?.name || 'Super Admin'}</strong> until{' '}
          <strong>{untilIST} IST</strong>. Actions are recorded.
        </span>
        <button
          type="button"
          onClick={() => setOpenDetails(true)}
          className="rounded-md bg-amber-600/20 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-600/30"
        >
          View Details ({grants.length})
        </button>
      </div>

      {openDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Delegated Access</h3>
              <button type="button" onClick={() => setOpenDetails(false)} aria-label="Close">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto text-xs">
              {grants.map((g) => (
                <div key={g._id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    From: {g.grantor?.name} ({g.scope})
                  </div>
                  <div className="text-slate-500">
                    Until: {new Date(g.endAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </div>
                  <div className="text-slate-500">Reason: {g.reason}</div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(g.includes?.permissions || []).map((p) => (
                      <span key={p} className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px]">
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
