import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatIST } from '../utils/dateTime';
import { Card, PageHeader, Button, Badge, Modal } from '../components/ui';
import {
  HelpCircle,
  Plus,
  Search,
  Send,
  Paperclip,
  RotateCcw,
  Star,
  BookOpen,
  Lock,
  CheckCircle2,
  AlertCircle,
  Clock,
  ThumbsUp,
  ThumbsDown,
  BarChart3,
  Layers,
} from 'lucide-react';

const STATUS_BADGE = {
  open: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  in_progress: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  waiting_for_employee: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300',
  resolved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  closed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  reopened: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
};

const PRIORITY_COLORS = {
  low: 'text-slate-500',
  normal: 'text-blue-600',
  high: 'text-amber-600 font-semibold',
  urgent: 'text-rose-600 font-bold',
};

export const Support = () => {
  const { role, hasPermission, isViewAs } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAgent =
    ['super_admin', 'admin', 'hr', 'it_admin'].includes(role) ||
    hasPermission(['ticket.manage', 'ticket.viewAll', 'ticket.viewTeam']);

  const [activeTab, setActiveTab] = useState('my'); // my | raise | kb | queue | reports
  const [settings, setSettings] = useState(null);
  const [myTickets, setMyTickets] = useState([]);
  const [queueTickets, setQueueTickets] = useState([]);
  const [selectedQueueIds, setSelectedQueueIds] = useState([]);
  const [articles, setArticles] = useState([]);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Active Ticket Detail
  const [activeTicket, setActiveTicket] = useState(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyInternal, setReplyInternal] = useState(false);
  const [replyFiles, setReplyFiles] = useState([]);
  const [replySending, setReplySending] = useState(false);

  // Rating modal/form
  const [rateValue, setRateValue] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);

  // Raise Ticket Form
  const [formCategory, setFormCategory] = useState('HR query');
  const [formPriority, setFormPriority] = useState('normal');
  const [formSubject, setFormSubject] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formFiles, setFormFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadSettingsAndKb = async () => {
    try {
      const [cfgRes, kbRes] = await Promise.all([api.get('/support/settings'), api.get('/support/kb')]);
      if (cfgRes.success) {
        setSettings(cfgRes.data);
        const firstActive = (cfgRes.data.categories || []).find((c) => c.isActive !== false);
        if (firstActive) setFormCategory(firstActive.name);
      }
      if (kbRes.success) setArticles(kbRes.data?.articles || []);
    } catch {
      // Ignore
    }
  };

  const loadMyTickets = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await api.get(`/support/tickets/my?${params.toString()}`);
      if (res.success) setMyTickets(res.data?.tickets || []);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadQueueAndReports = async () => {
    if (!isAgent) return;
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const [qRes, rRes] = await Promise.all([
        api.get(`/support/tickets/queue?${params.toString()}`),
        api.get('/support/reports').catch(() => ({ success: false })),
      ]);
      if (qRes.success) setQueueTickets(qRes.data?.tickets || []);
      if (rRes.success) setReports(rRes.data);
    } catch {
      // Ignore
    }
  };

  const openTicket = async (id) => {
    try {
      const res = await api.get(`/support/tickets/${id}`);
      if (res.success) {
        setActiveTicket(res.data);
        setSearchParams({ ticket: id });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to open ticket');
    }
  };

  useEffect(() => {
    loadSettingsAndKb();
  }, []);

  useEffect(() => {
    loadMyTickets();
    if (isAgent) loadQueueAndReports();
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    const tId = searchParams.get('ticket');
    if (tId) openTicket(tId);
  }, []);

  // Suggest KB articles while user types subject or changes category
  const suggestedArticles = useMemo(() => {
    const query = `${formCategory} ${formSubject}`.toLowerCase();
    return (articles || [])
      .filter((a) => {
        const hay = `${a.title} ${a.category} ${a.summary} ${(a.tags || []).join(' ')}`.toLowerCase();
        if (a.category?.toLowerCase() === formCategory.toLowerCase()) return true;
        if (formSubject.trim().length > 2) {
          return formSubject
            .toLowerCase()
            .split(/\s+/)
            .some((w) => w.length > 2 && hay.includes(w));
        }
        return false;
      })
      .slice(0, 3);
  }, [articles, formCategory, formSubject]);

  const handleRaiseTicket = async (e) => {
    e.preventDefault();
    if (isViewAs) return;
    setErrorMsg('');
    setFeedbackMsg('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('category', formCategory);
      fd.append('priority', formPriority);
      fd.append('subject', formSubject);
      fd.append('description', formDesc);
      for (const f of formFiles) {
        fd.append('attachments', f);
      }
      const res = await api.post('/support/tickets', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.success) {
        setFeedbackMsg(res.message || 'Ticket raised successfully');
        setFormSubject('');
        setFormDesc('');
        setFormFiles([]);
        await loadMyTickets();
        if (isAgent) await loadQueueAndReports();
        setActiveTab('my');
        setActiveTicket(res.data);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!activeTicket || !replyBody.trim() || isViewAs) return;
    setReplySending(true);
    try {
      const fd = new FormData();
      fd.append('body', replyBody);
      fd.append('isInternal', String(replyInternal));
      for (const f of replyFiles) {
        fd.append('attachments', f);
      }
      const res = await api.post(`/support/tickets/${activeTicket._id}/reply`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.success) {
        setActiveTicket(res.data);
        setReplyBody('');
        setReplyInternal(false);
        setReplyFiles([]);
        loadMyTickets();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to send reply');
    } finally {
      setReplySending(false);
    }
  };

  const handleReopen = async () => {
    if (!activeTicket || isViewAs) return;
    try {
      const res = await api.post(`/support/tickets/${activeTicket._id}/reopen`, { reason: 'Reopened by requester' });
      if (res.success) {
        setActiveTicket(res.data);
        loadMyTickets();
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleRate = async () => {
    if (!activeTicket || isViewAs) return;
    setRatingBusy(true);
    try {
      const res = await api.post(`/support/tickets/${activeTicket._id}/rate`, {
        rating: rateValue,
        comment: rateComment,
      });
      if (res.success) setActiveTicket(res.data);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRatingBusy(false);
    }
  };

  const handleAgentStatusChange = async (status) => {
    if (!activeTicket || isViewAs) return;
    try {
      const res = await api.patch(`/support/tickets/${activeTicket._id}/manage`, { status });
      if (res.success) {
        await openTicket(activeTicket._id);
        await loadQueueAndReports();
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleBulkClose = async () => {
    if (!selectedQueueIds.length || isViewAs) return;
    try {
      const res = await api.post('/support/tickets/bulk-close', { ticketIds: selectedQueueIds });
      if (res.success) {
        setSelectedQueueIds([]);
        await loadQueueAndReports();
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleVoteKb = async (id, helpful) => {
    try {
      const res = await api.post(`/support/kb/${id}/vote`, { helpful });
      if (res.success) {
        setArticles((prev) => prev.map((a) => (a._id === id ? res.data : a)));
      }
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <PageHeader
        title="Support Helpdesk"
        subtitle="Raise HR or IT tickets, track SLA progress, and browse help guides"
        actions={
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            disabled={isViewAs}
            onClick={() => {
              setActiveTicket(null);
              setActiveTab('raise');
            }}
          >
            Raise a Ticket
          </Button>
        }
      />

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="font-bold ml-3">✕</button>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
          <span>{feedbackMsg}</span>
          <button onClick={() => setFeedbackMsg('')} className="font-bold ml-3">✕</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'my', label: `My Tickets (${myTickets.length})` },
          { key: 'raise', label: 'Raise a Ticket' },
          { key: 'kb', label: `Knowledge Base (${articles.length})` },
          ...(isAgent
            ? [
                { key: 'queue', label: `Agent Queue (${queueTickets.length})` },
                { key: 'reports', label: 'Helpdesk Reports' },
              ]
            : []),
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              if (tab.key !== 'my' && tab.key !== 'queue') setActiveTicket(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === tab.key
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters for List Views */}
      {(activeTab === 'my' || activeTab === 'queue') && !activeTicket && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ticket number, subject or category..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_for_employee">Waiting for Reply</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
            <option value="reopened">Reopened</option>
          </select>
        </div>
      )}

      {/* ACTIVE TICKET THREAD VIEW */}
      {activeTicket && (
        <Card className="p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                  {activeTicket.ticketNo}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${STATUS_BADGE[activeTicket.status] || ''}`}>
                  {activeTicket.status.replace(/_/g, ' ')}
                </span>
                <span className={`text-xs uppercase ${PRIORITY_COLORS[activeTicket.priority]}`}>
                  {activeTicket.priority}
                </span>
                {activeTicket.isConfidential && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                    <Lock className="w-3 h-3" /> Confidential
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {activeTicket.subject}
              </h2>
              <p className="text-xs text-slate-500">
                Category: <strong>{activeTicket.category}</strong> • Team:{' '}
                <strong className="uppercase">{activeTicket.team}</strong> • SLA Due:{' '}
                <strong>{formatIST(activeTicket.dueAt)}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {['resolved', 'closed'].includes(activeTicket.status) && !isViewAs && (
                <Button variant="outline" size="sm" icon={RotateCcw} onClick={handleReopen}>
                  Reopen
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTicket(null);
                  setSearchParams({});
                }}
              >
                Back to List
              </Button>
            </div>
          </div>

          {/* Agent Controls Bar */}
          {isAgent && !isViewAs && (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 mr-2">Agent Actions:</span>
              {['in_progress', 'waiting_for_employee', 'resolved', 'closed'].map((st) => (
                <button
                  key={st}
                  onClick={() => handleAgentStatusChange(st)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-500 cursor-pointer"
                >
                  Mark {st.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          )}

          {/* Initial Description */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-2">
            <div dangerouslySetInnerHTML={{ __html: activeTicket.description }} />
            {activeTicket.attachments?.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {activeTicket.attachments.map((att, idx) => (
                  <a
                    key={idx}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-brand-600 hover:underline"
                  >
                    <Paperclip className="w-3 h-3" /> {att.fileName}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Conversation Messages */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Conversation ({activeTicket.messages?.length || 0})
            </h3>
            {(activeTicket.messages || []).map((msg) => (
              <div
                key={msg._id}
                className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                  msg.isInternal
                    ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {msg.authorName}{' '}
                    {msg.isInternal && (
                      <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px]">
                        INTERNAL NOTE
                      </span>
                    )}
                  </span>
                  <span>{formatIST(msg.createdAt)}</span>
                </div>
                <div className="text-slate-700 dark:text-slate-200" dangerouslySetInnerHTML={{ __html: msg.body }} />
              </div>
            ))}
          </div>

          {/* Satisfaction Rating once resolved/closed */}
          {['resolved', 'closed'].includes(activeTicket.status) && (
            <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 space-y-2">
              {activeTicket.satisfaction?.rating ? (
                <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Rated <strong>{activeTicket.satisfaction.rating}/5</strong>
                    {activeTicket.satisfaction.comment ? ` — "${activeTicket.satisfaction.comment}"` : ''}
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    How satisfied are you with this resolution?
                  </p>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRateValue(star)}
                        className={`p-1 cursor-pointer ${
                          star <= rateValue ? 'text-amber-500' : 'text-slate-300'
                        }`}
                      >
                        <Star className="w-5 h-5 fill-current" />
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rateComment}
                      onChange={(e) => setRateComment(e.target.value)}
                      placeholder="Optional feedback..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                    <Button size="sm" variant="primary" disabled={ratingBusy || isViewAs} onClick={handleRate}>
                      Submit Rating
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reply Form */}
          {!isViewAs && (
            <form onSubmit={handleSendReply} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {isAgent && settings?.cannedReplies?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Templates:</span>
                  {settings.cannedReplies.map((cr, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setReplyBody((prev) => (prev ? `${prev}\n${cr.body}` : cr.body))}
                      className="px-2 py-1 rounded-lg text-[11px] bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      + {cr.title}
                    </button>
                  ))}
                </div>
              )}
              <textarea
                rows={3}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Write your reply..."
                className="w-full p-3 text-xs rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs text-slate-500 flex items-center gap-1.5 cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>Attach (max 5MB jpg/png/pdf)</span>
                    <input
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.pdf"
                      className="hidden"
                      onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                    />
                  </label>
                  {isAgent && (
                    <label className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replyInternal}
                        onChange={(e) => setReplyInternal(e.target.checked)}
                      />
                      Internal note (hidden from employee)
                    </label>
                  )}
                </div>
                <Button type="submit" size="sm" variant="primary" icon={Send} disabled={replySending}>
                  {replySending ? 'Sending...' : 'Send Reply'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* MY TICKETS LIST */}
      {activeTab === 'my' && !activeTicket && (
        <div className="space-y-3">
          {loading ? (
            <Card className="p-8 text-center text-xs text-slate-400">Loading tickets...</Card>
          ) : myTickets.length === 0 ? (
            <Card className="p-10 text-center space-y-2">
              <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No tickets raised yet</p>
              <p className="text-xs text-slate-400">Need help with HR, Attendance, Payroll or IT? Raise a ticket anytime.</p>
            </Card>
          ) : (
            myTickets.map((t) => (
              <Card
                key={t._id}
                onClick={() => openTicket(t._id)}
                className="p-4 hover:border-brand-400 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-600">{t.ticketNo}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_BADGE[t.status]}`}>
                      {t.status.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] text-slate-400">{t.category}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{t.subject}</p>
                  <p className="text-[11px] text-slate-400">
                    Updated {formatIST(t.updatedAt)} • SLA Due {formatIST(t.dueAt)}
                  </p>
                </div>
                <span className={`text-xs uppercase ${PRIORITY_COLORS[t.priority]}`}>{t.priority}</span>
              </Card>
            ))
          )}
        </div>
      )}

      {/* RAISE TICKET SCREEN + KB SUGGESTIONS */}
      {activeTab === 'raise' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-8 p-5">
            <form onSubmit={handleRaiseTicket} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    {(settings?.categories || []).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  placeholder="Short summary of your request or issue"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={5}
                  required
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Provide dates, tool name, or relevant details..."
                  className="w-full p-3 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Attachments (JPG, PNG, PDF — max 5 MB)
                </label>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={(e) => setFormFiles(Array.from(e.target.files || []))}
                  className="text-xs text-slate-500"
                />
              </div>

              <Button type="submit" variant="primary" size="md" disabled={submitting || isViewAs}>
                {submitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-4 p-5 space-y-3 bg-slate-50/70 dark:bg-slate-900/60">
            <div className="flex items-center gap-2 text-xs font-bold text-brand-600 dark:text-brand-400">
              <BookOpen className="w-4 h-4" />
              <span>Did this answer your question?</span>
            </div>
            {suggestedArticles.length === 0 ? (
              <p className="text-xs text-slate-400">Helpful studio articles will appear here as you choose a category or type.</p>
            ) : (
              suggestedArticles.map((art) => (
                <div key={art._id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{art.title}</p>
                  <p className="text-[11px] text-slate-500">{art.summary}</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('kb')}
                    className="text-[11px] font-bold text-brand-600 hover:underline cursor-pointer"
                  >
                    Read article →
                  </button>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* KNOWLEDGE BASE */}
      {activeTab === 'kb' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {articles.map((art) => (
            <Card key={art._id} className="p-5 space-y-2">
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">
                {art.category}
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{art.title}</h3>
              <div className="text-xs text-slate-600 dark:text-slate-300" dangerouslySetInnerHTML={{ __html: art.body }} />
              <div className="pt-2 flex items-center gap-3 text-xs text-slate-500">
                <button
                  onClick={() => handleVoteKb(art._id, true)}
                  className="inline-flex items-center gap-1 hover:text-emerald-600 cursor-pointer"
                >
                  <ThumbsUp className="w-3.5 h-3.5" /> Helpful ({art.helpfulCount || 0})
                </button>
                <button
                  onClick={() => handleVoteKb(art._id, false)}
                  className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer"
                >
                  <ThumbsDown className="w-3.5 h-3.5" /> ({art.notHelpfulCount || 0})
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* AGENT QUEUE */}
      {activeTab === 'queue' && isAgent && !activeTicket && (
        <div className="space-y-3">
          {selectedQueueIds.length > 0 && (
            <div className="p-3 rounded-xl bg-brand-50 dark:bg-brand-950/40 flex items-center justify-between">
              <span className="text-xs font-bold text-brand-700 dark:text-brand-300">
                {selectedQueueIds.length} ticket(s) selected
              </span>
              <Button size="sm" variant="primary" onClick={handleBulkClose}>
                Bulk Close Selected
              </Button>
            </div>
          )}
          {queueTickets.map((t) => (
            <Card key={t._id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={selectedQueueIds.includes(t._id)}
                  onChange={(e) => {
                    setSelectedQueueIds((prev) =>
                      e.target.checked ? [...prev, t._id] : prev.filter((id) => id !== t._id)
                    );
                  }}
                />
                <div onClick={() => openTicket(t._id)} className="cursor-pointer min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-600">{t.ticketNo}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_BADGE[t.status]}`}>
                      {t.status.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {t.requester?.personal?.firstName} {t.requester?.personal?.lastName} • {t.category}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{t.subject}</p>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => openTicket(t._id)}>
                Open
              </Button>
            </Card>
          ))}
        </div>
      )}

      {/* REPORTS TAB */}
      {activeTab === 'reports' && isAgent && reports && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <p className="text-xs text-slate-400">Open Tickets</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{reports.totalOpen}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-400">SLA Breaches</p>
            <p className="text-2xl font-extrabold text-rose-600 mt-1">{reports.slaBreaches}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-400">Avg Resolution</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{reports.avgResolutionHours}h</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-400">CSAT Average</p>
            <p className="text-2xl font-extrabold text-amber-500 mt-1">
              {reports.avgSatisfaction ? `${reports.avgSatisfaction} / 5` : '—'}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
};

export default Support;
