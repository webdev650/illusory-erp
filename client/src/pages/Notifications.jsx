import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { formatIST } from '../utils/dateTime';
import { Card, PageHeader, Button } from '../components/ui';
import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Notifications = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications?limit=50');
      if (res.success) setItems(res.data?.notifications || res.data || []);
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (n) => {
    try {
      await api.patch(`/notifications/${n._id}/read`);
      setItems((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      if (n.link) navigate(n.link);
    } catch {
      if (n.link) navigate(n.link);
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <PageHeader
        title="Notifications"
        subtitle="Announcements, ticket replies, meeting invites, and approvals"
        actions={
          <Button variant="outline" size="sm" icon={CheckCheck} onClick={markAllRead}>
            Mark All Read
          </Button>
        }
      />

      {loading ? (
        <Card className="p-8 text-center text-xs text-slate-400">Loading notifications...</Card>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Bell className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">All caught up!</p>
          <p className="text-xs text-slate-400">You have no notifications right now.</p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n._id}
              onClick={() => markRead(n)}
              className={`p-4 cursor-pointer transition-colors ${
                n.isRead
                  ? 'opacity-80'
                  : 'border-brand-400/70 bg-brand-50/30 dark:bg-brand-950/20'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-brand-600" />}
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {n.type}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{n.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>
                <span className="text-[10px] text-slate-400 whitespace-nowrap">{formatIST(n.createdAt)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default Notifications;
