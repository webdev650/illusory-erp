import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { WidgetCard } from '../ui';
import { Video, ArrowRight } from 'lucide-react';
import { formatISTTime, toISTInputDate } from '../../utils/dateTime';

export const TodaysMeetingsWidget = ({ dragHandleProps }) => {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const todayIst = toISTInputDate();
        const fromIso = new Date(`${todayIst}T00:00:00+05:30`).toISOString();
        const toIso = new Date(`${todayIst}T23:59:59+05:30`).toISOString();
        const res = await api.get(`/meetings/my?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`);
        if (res.success && Array.isArray(res.data)) {
          setMeetings(res.data.filter((m) => m.status !== 'cancelled'));
        }
      } catch {
        // Ignore
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <WidgetCard
      title="Today's Meetings"
      subtitle="Studio syncs & client calls (IST)"
      icon={Video}
      iconColor="text-purple-600 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-300"
      dragHandleProps={dragHandleProps}
      loading={loading}
      empty={meetings.length === 0}
      emptyMessage="No meetings scheduled for today."
      actions={
        <Link to="/meetings" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5">
          Calendar <ArrowRight className="w-3 h-3" />
        </Link>
      }
    >
      <div className="space-y-2">
        {meetings.slice(0, 4).map((m) => (
          <Link
            key={m._id}
            to="/meetings"
            className="block p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 hover:border-purple-300 transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{m.title}</span>
              <span className="text-[11px] font-mono text-purple-600 shrink-0">
                {formatISTTime(m.startAt)}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5">
              {m.room?.name ? `Room: ${m.room.name}` : m.locationType === 'online' ? 'Online Meeting' : 'Hybrid'}
            </p>
          </Link>
        ))}
      </div>
    </WidgetCard>
  );
};

export default TodaysMeetingsWidget;
