import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { WidgetCard } from '../ui';
import { FileCheck2, ArrowRight } from 'lucide-react';
import { formatISTDate } from '../../utils/dateTime';

const STATUS_STYLE = {
  pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  approved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  rejected: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  cancelled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

export const MyRequestsWidget = ({ dragHandleProps }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/approvals/my-requests');
        if (res.success && Array.isArray(res.data)) {
          setRequests(res.data);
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
      title="My Requests Status"
      subtitle="Leave, remote work & regularization status"
      icon={FileCheck2}
      iconColor="text-teal-600 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-300"
      dragHandleProps={dragHandleProps}
      loading={loading}
      empty={requests.length === 0}
      emptyMessage="Nothing here yet"
      actions={
        <Link to="/hrms/letters" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5">
          View all <ArrowRight className="w-3 h-3" />
        </Link>
      }
    >
      <div className="space-y-2">
        {requests.slice(0, 4).map((r) => (
          <div
            key={r._id}
            className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                {r.title || r.type?.replace(/_/g, ' ')}
              </p>
              <p className="text-[10px] text-slate-400">
                {formatISTDate(r.createdAt)}
              </p>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${STATUS_STYLE[r.status] || STATUS_STYLE.pending}`}>
              {r.status}
            </span>
          </div>
        ))}
      </div>
    </WidgetCard>
  );
};

export default MyRequestsWidget;
