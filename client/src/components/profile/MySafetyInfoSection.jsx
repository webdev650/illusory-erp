import React, { useEffect, useState } from 'react';
import { ShieldAlert, Lock, Trash2, Save, Eye } from 'lucide-react';
import { api } from '../../services/api';

const FIELD_LABELS = [
  ['medicalConditions', 'Medical conditions'],
  ['allergies', 'Allergies'],
  ['regularMedication', 'Regular medication'],
  ['bloodGroupNotes', 'Blood group notes'],
  ['doctorName', 'Doctor name'],
  ['doctorPhone', 'Doctor phone'],
  ['healthInsuranceDetails', 'Health insurance details'],
  ['secondEmergencyContact', 'Second emergency contact'],
  ['trustedPersonToCall', 'Trusted person to call'],
  ['accessibilityNeeds', 'Accessibility or disability needs'],
  ['homeSafetyNotes', 'Home or travel safety notes'],
  ['freeNotes', 'Free notes'],
];

export default function MySafetyInfoSection() {
  const [fields, setFields] = useState({});
  const [exists, setExists] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [emergencyEnabled, setEmergencyEnabled] = useState(false);
  const [sharedFields, setSharedFields] = useState([]);
  const [accessLogs, setAccessLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [infoRes, logRes] = await Promise.all([
        api.get('/safety-info/my'),
        api.get('/safety-info/my/access-logs'),
      ]);
      if (infoRes.success) {
        setExists(Boolean(infoRes.data?.exists));
        setFields(infoRes.data?.fields || {});
        setConsentAccepted(Boolean(infoRes.data?.consent?.accepted));
        setEmergencyEnabled(Boolean(infoRes.data?.emergencyCard?.enabled));
        setSharedFields(infoRes.data?.emergencyCard?.sharedFields || []);
      }
      if (logRes.success) {
        setAccessLogs(logRes.data || []);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Unable to load safety information' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!consentAccepted) {
      setStatusMsg({ type: 'error', text: 'Please accept the privacy notice before saving.' });
      return;
    }
    try {
      setSaving(true);
      setStatusMsg(null);
      const res = await api.put('/safety-info/my', {
        fields,
        consentAccepted,
        emergencyCard: { enabled: emergencyEnabled, sharedFields },
      });
      if (res.success) {
        setExists(true);
        setStatusMsg({ type: 'success', text: 'Safety information saved securely.' });
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to save safety information' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      setSaving(true);
      const res = await api.delete('/safety-info/my');
      if (res.success) {
        setExists(false);
        setFields({});
        setConsentAccepted(false);
        setEmergencyEnabled(false);
        setSharedFields([]);
        setConfirmDelete(false);
        setStatusMsg({ type: 'success', text: 'Safety information permanently deleted.' });
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to delete safety information' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-4 text-xs text-slate-500 dark:text-slate-400">Loading safety information...</div>;
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900/60 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <ShieldAlert className="h-4 w-4 text-violet-500" />
            My Safety Information
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Optional &amp; encrypted at rest. Visible only to you and the Super Admin (via logged reveal-with-reason). HR, managers, and colleagues cannot see this section.
          </p>
        </div>
        {!exists && (
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-500 dark:text-slate-400">
            Nothing added yet
          </span>
        )}
      </div>

      {statusMsg && (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            statusMsg.type === 'error'
              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FIELD_LABELS.map(([key, label]) => (
            <label key={key} className="block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
              <input
                type="text"
                value={fields[key] || ''}
                onChange={(e) => setFields((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>
          ))}
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700/70 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
          <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
            />
            <span>
              <Lock className="inline h-3 w-3 mr-1 text-violet-500" />
              I understand this information is optional, encrypted at rest, visible only to me and the company administrator (with logged reason), and can be deleted permanently at any time.
            </span>
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={emergencyEnabled}
              onChange={(e) => setEmergencyEnabled(e.target.checked)}
              className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
            />
            <span>Share selected emergency fields with my direct manager (default OFF)</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Safety Info'}
          </button>

          {exists && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Permanently
            </button>
          )}

          {confirmDelete && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </form>

      <div className="border-t border-slate-200 dark:border-slate-700/70 pt-4">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Eye className="h-3.5 w-3.5 text-slate-400" />
          Who accessed my safety information
        </h4>
        {accessLogs.length === 0 ? (
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">No one has accessed your safety information.</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-xs">
            {accessLogs.map((log) => (
              <li key={log._id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5">
                <span className="text-slate-700 dark:text-slate-200">
                  <strong>{log.actor?.name || 'Admin'}</strong> — {log.reason}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
