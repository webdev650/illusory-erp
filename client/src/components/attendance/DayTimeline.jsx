import React, { useEffect, useState } from 'react';
import { Clock, LogIn, LogOut, Coffee, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { formatTimeIST } from '../../utils/dateTime';

const KIND_STYLES = {
  login: { icon: LogIn, color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-500/10' },
  logout: { icon: LogOut, color: 'text-slate-500 dark:text-slate-400', bg: 'bg-slate-500/10' },
  in: { icon: Clock, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10' },
  out: { icon: Clock, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/10' },
  break_in: { icon: Coffee, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10' },
  break_out: { icon: Coffee, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-500/10' },
};

export default function DayTimeline({ employeeId, date, showSeconds = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!employeeId || !date) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get(`/attendance/day-timeline?employeeId=${encodeURIComponent(employeeId)}&date=${encodeURIComponent(date)}`)
      .then((res) => {
        if (!active) return;
        if (res.success) setData(res.data);
        else setError(res.message || 'Unable to load day timeline');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load day timeline');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [employeeId, date]);

  if (loading) {
    return <div className="text-xs text-slate-500 dark:text-slate-400 py-3">Loading day timeline...</div>;
  }
  if (error) {
    return <div className="text-xs text-rose-500 py-2">{error}</div>;
  }
  if (!data || !data.events?.length) {
    return <div className="text-xs text-slate-500 dark:text-slate-400 py-2">No login or punch events for this date.</div>;
  }

  return (
    <div className="space-y-2.5">
      {data.dayStatus?.status === 'LOG_ERROR' && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Log Error: no clock-out recorded for this day.</span>
        </div>
      )}
      <ol className="space-y-2">
        {data.events.map((ev, idx) => {
          const cfg = KIND_STYLES[ev.kind] || KIND_STYLES.in;
          const Icon = cfg.icon;
          const timeLabel = formatTimeIST
            ? formatTimeIST(ev.time, showSeconds)
            : new Date(ev.time).toLocaleTimeString('en-IN', {
                timeZone: 'Asia/Kolkata',
                hour: 'numeric',
                minute: '2-digit',
                ...(showSeconds ? { second: '2-digit' } : {}),
              });
          return (
            <li key={`${ev.kind}-${ev.time}-${idx}`} className="flex items-start gap-2.5 text-xs">
              <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${cfg.bg} ${cfg.color}`}>
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-100">{ev.label}</span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">{timeLabel}</span>
                </div>
                {ev.meta?.lateReasonLabel && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Late ({ev.meta.lateMinutes}m): {ev.meta.lateReasonLabel}
                    {ev.meta.lateNote ? ` — ${ev.meta.lateNote}` : ''}
                  </p>
                )}
                {Array.isArray(ev.meta?.breakWarnings) && ev.meta.breakWarnings.length > 0 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    {ev.meta.breakWarnings.join(' · ')}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
