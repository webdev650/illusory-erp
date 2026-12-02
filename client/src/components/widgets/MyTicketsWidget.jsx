import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { WidgetCard } from '../ui';
import { HelpCircle, ArrowRight } from 'lucide-react';
import { formatISTDate } from '../../utils/dateTime';

export const MyTicketsWidget = ({ dragHandleProps }) => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/support/tickets/my?limit=5');
        if (res.success) setTickets(res.data?.tickets || []);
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
      title="My Support Tickets"
      subtitle="Recent IT & HR helpdesk requests"
      icon={HelpCircle}
      iconColor="text-brand-600 bg-brand-50 dark:bg-brand-950/40 dark:text-brand-300"
      dragHandleProps={dragHandleProps}
      loading={loading}
      empty={tickets.length === 0}
      emptyMessage="No support tickets raised."
      actions={
        <Link to="/support" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5">
          Open <ArrowRight className="w-3 h-3" />
        </Link>
      }
    >
      <div className="space-y-2">
        {tickets.slice(0, 4).map((t) => (
          <Link
            key={t._id}
            to={`/support?ticket=${t._id}`}
            className="block p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 hover:border-brand-300 transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-brand-600">{t.ticketNo}</span>
              <span className="text-[10px] font-bold uppercase text-slate-500">{t.status.replace(/_/g, ' ')}</span>
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-0.5">{t.subject}</p>
            <p className="text-[10px] text-slate-400">Due {formatISTDate(t.dueAt)}</p>
          </Link>
        ))}
      </div>
    </WidgetCard>
  );
};

export default MyTicketsWidget;
