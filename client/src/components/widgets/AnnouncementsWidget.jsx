import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { WidgetCard } from '../ui';
import { Megaphone, ArrowRight } from 'lucide-react';
import { formatISTDate } from '../../utils/dateTime';

export const AnnouncementsWidget = ({ dragHandleProps }) => {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnnouncements = async () => {
      try {
        const res = await api.get('/utilities/announcements?limit=4');
        if (res.success && res.data?.announcements) {
          setAnnouncements(res.data.announcements);
        }
      } catch {
        // Ignore
      } finally {
        setLoading(false);
      }
    };
    fetchAnnouncements();
  }, []);

  const stripHtml = (s = '') => String(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  return (
    <WidgetCard
      title="Studio Announcements"
      subtitle="Latest updates from studio leadership"
      icon={Megaphone}
      iconColor="text-rose-600 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300"
      dragHandleProps={dragHandleProps}
      loading={loading}
      empty={announcements.length === 0}
      emptyMessage="No announcements published currently."
      actions={
        <Link to="/utilities/announcements" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5">
          View all <ArrowRight className="w-3 h-3" />
        </Link>
      }
    >
      <div className="space-y-2.5">
        {announcements.slice(0, 3).map((item) => (
          <Link
            key={item._id}
            to="/utilities/announcements"
            className="block p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 hover:border-brand-300 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                {!item.hasRead && <span className="inline-block w-1.5 h-1.5 rounded-full bg-brand-600 mr-1.5" />}
                {item.title}
              </span>
              <span className="text-[10px] text-slate-400 shrink-0">
                {formatISTDate(item.publishAt || item.createdAt)}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {stripHtml(item.body || item.content || '')}
            </p>
          </Link>
        ))}
      </div>
    </WidgetCard>
  );
};

export default AnnouncementsWidget;
