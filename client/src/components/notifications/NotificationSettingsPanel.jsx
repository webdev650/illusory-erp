import React, { useEffect, useState } from 'react';
import { Bell, Volume2, VolumeX, Lock } from 'lucide-react';
import api from '../../api/axios';
import { playNotificationSound, unlockNotificationAudio } from '../../utils/notificationSound';

const CATEGORY_LABELS = [
  ['tasks', 'Tasks & Mentions', false],
  ['issues', 'Project Issues', false],
  ['releases', 'Project Releases', false],
  ['approvals', 'Approvals Waiting', true],
  ['leave_attendance', 'Leave & Attendance', false],
  ['support', 'Support Tickets', false],
  ['meetings', 'Meetings', false],
  ['delegation', 'Access Delegation', true],
  ['security', 'Security Alerts', true],
  ['utilities', 'Announcements & Policies', false],
  ['crm', 'CRM Leads & Deals', false],
];

export default function NotificationSettingsPanel() {
  const [pref, setPref] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get('/notifications/preferences').then((res) => {
      if (res.data?.success) setPref(res.data.data);
    });
  }, []);

  const savePref = async (patch) => {
    setSaving(true);
    setMsg('');
    try {
      const res = await api.put('/notifications/preferences', patch);
      if (res.data?.success) {
        setPref(res.data.data);
        setMsg('Notification settings saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!pref) return <div className="text-xs text-slate-500 p-4">Loading notification settings...</div>;

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Bell className="h-4 w-4 text-brand-600" /> Real-Time Notification &amp; Sound Settings
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await unlockNotificationAudio();
              await playNotificationSound('normal', pref.volume ?? 0.7);
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Test Sound
          </button>
          <button
            type="button"
            onClick={() => savePref({ mutedUntil: new Date(Date.now() + 3600000).toISOString() })}
            className="rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2.5 py-1 text-[11px] font-semibold"
          >
            Mute 1 Hour
          </button>
        </div>
      </div>

      {msg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{msg}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
          <span className="flex items-center gap-2 font-medium">
            {pref.soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-500" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            Notification Sound
          </span>
          <input
            type="checkbox"
            checked={Boolean(pref.soundEnabled)}
            onChange={(e) => savePref({ soundEnabled: e.target.checked })}
          />
        </label>

        <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 p-3">
          <span className="font-medium">Volume ({Math.round((pref.volume ?? 0.7) * 100)}%)</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={pref.volume ?? 0.7}
            onChange={(e) => savePref({ volume: Number(e.target.value) })}
          />
        </label>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase text-slate-400">Categories</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {CATEGORY_LABELS.map(([key, label, mandatory]) => (
            <label key={key} className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
              <span className="flex items-center gap-1.5">
                {label}
                {mandatory && <Lock className="h-3 w-3 text-slate-400" title="Mandatory" />}
              </span>
              <input
                type="checkbox"
                disabled={mandatory || saving}
                checked={mandatory ? true : pref.categories?.[key] !== false}
                onChange={(e) => savePref({ categories: { [key]: e.target.checked } })}
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
