import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatIST, formatISTDate } from '../utils/dateTime';
import { Card, PageHeader, Button } from '../components/ui';
import {
  Sparkles,
  FileText,
  ShieldCheck,
  Calendar,
  HelpCircle,
  Users,
  Search,
  Download,
  CheckCircle2,
  Pin,
  Plus,
  ExternalLink,
  Cake,
  Award,
  Eye,
  Upload,
} from 'lucide-react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const Utilities = () => {
  const { role, hasPermission, isViewAs } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const canManageUtilities =
    ['super_admin', 'admin', 'hr'].includes(role) ||
    hasPermission(['announcement.manage', 'document.manage', 'policy.manage', 'faq.manage', 'calendar.manage']);

  const pathTab = (() => {
    if (location.pathname.includes('/documents')) return 'documents';
    if (location.pathname.includes('/policies')) return 'policies';
    if (location.pathname.includes('/holidays') || location.pathname.includes('/calendar')) return 'holidays';
    if (location.pathname.includes('/faqs')) return 'faqs';
    if (location.pathname.includes('/directory')) return 'directory';
    return 'announcements';
  })();

  const [activeTab, setActiveTab] = useState(pathTab);
  useEffect(() => {
    setActiveTab(pathTab);
  }, [pathTab]);

  const [announcements, setAnnouncements] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [folders, setFolders] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [calendarData, setCalendarData] = useState({ holidays: [], events: [], birthdays: [], anniversaries: [] });
  const [faqs, setFaqs] = useState([]);
  const [quickLinks, setQuickLinks] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [docCategory, setDocCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Composer modals for HR/Admin
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState('all');
  const [annPinned, setAnnPinned] = useState(false);
  const [annReqAck, setAnnReqAck] = useState(false);

  const [policyReport, setPolicyReport] = useState(null);

  const [showDocModal, setShowDocModal] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCatForm, setDocCatForm] = useState('policy');
  const [docFile, setDocFile] = useState(null);

  const loadTabData = async (tab) => {
    setLoading(true);
    setErrorMsg('');
    try {
      if (tab === 'announcements') {
        const res = await api.get(`/utilities/announcements?search=${encodeURIComponent(searchTerm)}`);
        if (res.success) setAnnouncements(res.data?.announcements || []);
      } else if (tab === 'documents') {
        const res = await api.get(
          `/utilities/documents?category=${encodeURIComponent(docCategory)}&search=${encodeURIComponent(searchTerm)}`
        );
        if (res.success) {
          setFolders(res.data?.folders || []);
          setDocuments(res.data?.documents || []);
        }
      } else if (tab === 'policies') {
        const res = await api.get('/utilities/policies');
        if (res.success) setPolicies(res.data || []);
      } else if (tab === 'holidays') {
        const res = await api.get('/utilities/calendar');
        if (res.success) setCalendarData(res.data || { holidays: [], events: [], birthdays: [], anniversaries: [] });
      } else if (tab === 'faqs') {
        const res = await api.get(`/utilities/faqs?q=${encodeURIComponent(searchTerm)}`);
        if (res.success) {
          setFaqs(res.data?.faqs || []);
          setQuickLinks(res.data?.quickLinks || []);
        }
      } else if (tab === 'directory') {
        const res = await api.get(`/utilities/directory?search=${encodeURIComponent(searchTerm)}`);
        if (res.success) setDirectory(res.data || []);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load section');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTabData(activeTab);
  }, [activeTab, searchTerm, docCategory]);

  const switchTab = (key) => {
    setSearchTerm('');
    navigate(`/utilities/${key === 'holidays' ? 'holidays' : key}`);
  };

  const handleMarkAnnRead = async (id) => {
    if (isViewAs) return;
    try {
      const res = await api.post(`/utilities/announcements/${id}/read`);
      if (res.success) setAnnouncements((prev) => prev.map((a) => (a._id === id ? res.data : a)));
    } catch {
      // Ignore
    }
  };

  const handleAckAnn = async (id) => {
    if (isViewAs) return;
    try {
      const res = await api.post(`/utilities/announcements/${id}/acknowledge`);
      if (res.success) setAnnouncements((prev) => prev.map((a) => (a._id === id ? res.data : a)));
    } catch {
      // Ignore
    }
  };

  const handleCreateAnnouncement = async (e) => {
    e.preventDefault();
    if (isViewAs) return;
    try {
      const res = await api.post('/utilities/announcements', {
        title: annTitle,
        body: annBody,
        audience: annAudience,
        pinned: annPinned,
        requiresAcknowledgement: annReqAck,
      });
      if (res.success) {
        setShowAnnModal(false);
        setAnnTitle('');
        setAnnBody('');
        loadTabData('announcements');
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSignedDownload = async (doc) => {
    try {
      const linkRes = await api.post(`/utilities/documents/${doc._id}/signed-url`, {
        version: doc.currentVersion,
      });
      if (linkRes.success) {
        const token = encodeURIComponent(linkRes.data.token);
        const dlRes = await api.get(`/utilities/documents/${doc._id}/download?token=${token}`);
        if (dlRes.success && dlRes.data?.url) {
          window.open(dlRes.data.url, '_blank', 'noopener,noreferrer');
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Download permission denied or link expired');
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (isViewAs || !docFile) return;
    try {
      const fd = new FormData();
      fd.append('title', docTitle);
      fd.append('category', docCatForm);
      fd.append('file', docFile);
      const res = await api.post('/utilities/documents', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.success) {
        setShowDocModal(false);
        setDocTitle('');
        setDocFile(null);
        loadTabData('documents');
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAckPolicy = async (id) => {
    if (isViewAs) return;
    try {
      const res = await api.post(`/utilities/policies/${id}/acknowledge`);
      if (res.success) {
        loadTabData('policies');
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleViewPolicyReport = async (id) => {
    try {
      const res = await api.get(`/utilities/policies/${id}/report`);
      if (res.success) setPolicyReport(res.data);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const tabs = [
    { key: 'announcements', label: 'Announcements', icon: Sparkles },
    { key: 'documents', label: 'Documents & Forms', icon: FileText },
    { key: 'policies', label: 'Policy Hub', icon: ShieldCheck },
    { key: 'holidays', label: 'Holidays & Calendar', icon: Calendar },
    { key: 'faqs', label: 'FAQs & Links', icon: HelpCircle },
    { key: 'directory', label: 'Directory', icon: Users },
  ];

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <PageHeader
        title="Studio Utilities"
        subtitle="Company announcements, official documents, policies, holidays, and directory"
        actions={
          canManageUtilities && activeTab === 'announcements' && !isViewAs ? (
            <Button variant="primary" size="sm" icon={Plus} onClick={() => setShowAnnModal(true)}>
              New Announcement
            </Button>
          ) : canManageUtilities && activeTab === 'documents' && !isViewAs ? (
            <Button variant="primary" size="sm" icon={Upload} onClick={() => setShowDocModal(true)}>
              Upload Document
            </Button>
          ) : null
        }
      />

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="font-bold ml-3">✕</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => switchTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search bar where supported */}
      {['announcements', 'documents', 'faqs', 'directory'].includes(activeTab) && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          {activeTab === 'documents' && (
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <option value="">All Categories</option>
              <option value="policy">Policies</option>
              <option value="form">Forms</option>
              <option value="template">Templates</option>
              <option value="handbook">Handbooks</option>
            </select>
          )}
        </div>
      )}

      {/* ANNOUNCEMENTS TAB */}
      {activeTab === 'announcements' && (
        <div className="space-y-4">
          {announcements.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slate-400">
              {loading ? 'Loading announcements...' : 'No active announcements.'}
            </Card>
          ) : (
            announcements.map((a) => (
              <Card
                key={a._id}
                className={`p-5 space-y-3 ${a.pinned ? 'border-brand-300 dark:border-brand-800' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.pinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-100 text-brand-700">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                      )}
                      {!a.hasRead && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          Unread
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">{formatIST(a.publishAt || a.createdAt)}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{a.title}</h3>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {!a.hasRead && !isViewAs && (
                      <Button size="sm" variant="outline" onClick={() => handleMarkAnnRead(a._id)}>
                        Mark Read
                      </Button>
                    )}
                    {a.requiresAcknowledgement && !a.hasAcknowledged && !isViewAs && (
                      <Button size="sm" variant="primary" onClick={() => handleAckAnn(a._id)}>
                        Acknowledge
                      </Button>
                    )}
                    {a.hasAcknowledged && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                        <CheckCircle2 className="w-4 h-4" /> Acknowledged
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: a.body }}
                />

                {/* Read receipts visible ONLY to HR & Super Admin */}
                {Array.isArray(a.readReceipts) && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> Read by {a.readCount || a.readReceipts.length} staff
                    </span>
                    {a.requiresAcknowledgement && (
                      <span>Acknowledged: {a.acknowledgedCount || a.acknowledgements?.length || 0}</span>
                    )}
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* DOCUMENTS & FORMS TAB */}
      {activeTab === 'documents' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.length === 0 ? (
            <Card className="col-span-full p-8 text-center text-xs text-slate-400">
              No permitted documents match your filter yet.
            </Card>
          ) : (
            documents.map((doc) => (
              <Card key={doc._id} className="p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {doc.category}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">v{doc.currentVersion}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{doc.title}</h3>
                  {doc.description && <p className="text-xs text-slate-500 line-clamp-2">{doc.description}</p>}
                </div>
                <Button size="sm" variant="outline" icon={Download} onClick={() => handleSignedDownload(doc)}>
                  Secure Download
                </Button>
              </Card>
            ))
          )}
        </div>
      )}

      {/* POLICY HUB TAB */}
      {activeTab === 'policies' && (
        <div className="space-y-4">
          {policies.map((pol) => (
            <Card key={pol._id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-600">{pol.code}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      v{pol.version}
                    </span>
                    {pol.isSample && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                        SAMPLE — HR to upload official file
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400">Effective {formatISTDate(pol.effectiveDate)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{pol.title}</h3>
                  {pol.summary && <p className="text-xs text-slate-500">{pol.summary}</p>}
                </div>

                <div className="flex flex-wrap gap-2 items-center">
                  {canManageUtilities && (
                    <Button size="sm" variant="outline" onClick={() => handleViewPolicyReport(pol._id)}>
                      HR Report ({pol.acknowledgedCount || 0})
                    </Button>
                  )}
                  {pol.acknowledgedByMe ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4" /> Acknowledged
                    </span>
                  ) : pol.requiresAcknowledgement && !isViewAs ? (
                    <Button size="sm" variant="primary" onClick={() => handleAckPolicy(pol._id)}>
                      I Have Read &amp; Understood
                    </Button>
                  ) : null}
                </div>
              </div>
              {pol.content && (
                <div
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-700 dark:text-slate-200"
                  dangerouslySetInnerHTML={{ __html: pol.content }}
                />
              )}
            </Card>
          ))}

          {policyReport && (
            <Card className="p-5 space-y-3 border-brand-300">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Acknowledgement Report — {policyReport.policy.title}
                </h4>
                <button onClick={() => setPolicyReport(null)} className="text-xs font-bold text-slate-400">
                  Close ✕
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Acknowledged: <strong>{policyReport.acknowledgedCount}</strong> / {policyReport.totalStaff} active staff (Pending: {policyReport.pendingCount})
              </p>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {policyReport.rows.map((r) => (
                  <div key={r.employee._id} className="py-2 flex items-center justify-between">
                    <span>
                      {r.employee.personal?.firstName} {r.employee.personal?.lastName} ({r.employee.employeeId})
                    </span>
                    <span className={r.acknowledged ? 'text-emerald-600 font-bold' : 'text-amber-600 font-semibold'}>
                      {r.acknowledged ? `Acknowledged ${formatISTDate(r.acknowledgedAt)}` : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* HOLIDAYS & COMPANY CALENDAR TAB */}
      {activeTab === 'holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-600" /> Studio Holidays ({calendarData.year})
            </h3>
            {calendarData.holidays?.length === 0 ? (
              <p className="text-xs text-slate-400">No holidays scheduled.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {calendarData.holidays.map((h) => (
                  <div key={h._id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{h.name}</span>
                    <span className="text-slate-500">{formatISTDate(h.date)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Cake className="w-4 h-4 text-rose-500" /> Birthdays &amp; Work Anniversaries (Day &amp; Month)
              </h3>
              <button
                type="button"
                onClick={() => navigate('/hrms/employees')}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-700"
              >
                + Add / Update
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase text-slate-400">Birthdays</p>
                {(calendarData.birthdays || []).map((b, i) => (
                  <div key={i} className="flex justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <span className="font-medium truncate">{b.name}</span>
                    <span className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="text-slate-500">
                        {b.day} {MONTHS[(b.month || 1) - 1]}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(b._id || b.employeeId ? `/hrms/employees/${b._id || b.employeeId}` : '/hrms/employees')}
                        className="text-[11px] font-semibold text-brand-600 hover:underline"
                      >
                        Edit
                      </button>
                    </span>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase text-slate-400">Work Anniversaries</p>
                {(calendarData.anniversaries || []).map((a, i) => (
                  <div key={i} className="flex justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <span className="font-medium truncate">{a.name}</span>
                    <span className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="text-slate-500">
                        {a.day} {MONTHS[(a.month || 1) - 1]}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(a._id || a.employeeId ? `/hrms/employees/${a._id || a.employeeId}` : '/hrms/employees')}
                        className="text-[11px] font-semibold text-brand-600 hover:underline"
                      >
                        Edit
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* FAQS & QUICK LINKS TAB */}
      {activeTab === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Frequently Asked Questions</h3>
            {faqs.map((f) => (
              <Card key={f._id} className="p-4 space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-brand-600">{f.category}</span>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{f.question}</p>
                <div className="text-xs text-slate-600 dark:text-slate-300" dangerouslySetInnerHTML={{ __html: f.answer }} />
              </Card>
            ))}
          </div>
          <div className="lg:col-span-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Quick Links</h3>
            {quickLinks.map((ql) => (
              <Card
                key={ql._id}
                onClick={() => (ql.url.startsWith('/') ? navigate(ql.url) : window.open(ql.url, '_blank', 'noopener,noreferrer'))}
                className="p-4 cursor-pointer hover:border-brand-400 transition-colors flex items-center justify-between"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{ql.title}</p>
                  <p className="text-[11px] text-slate-400">{ql.description}</p>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* STUDIO DIRECTORY TAB (PUBLIC CARD ONLY) */}
      {activeTab === 'directory' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {directory.map((person) => (
            <Card key={person._id} className="p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{person.name}</p>
                {person.availabilityStatus && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 capitalize">
                    {person.availabilityStatus.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <p className="text-xs text-brand-600 font-semibold">{person.designation || 'Team Member'}</p>
              {person.department?.name && (
                <p className="text-[11px] text-slate-400">Dept: {person.department.name}</p>
              )}
              {person.officialEmail && <p className="text-[11px] text-slate-500">{person.officialEmail}</p>}
              {person.phone && <p className="text-[11px] text-slate-500">{person.phone}</p>}
            </Card>
          ))}
        </div>
      )}

      {/* HR New Announcement Modal */}
      {showAnnModal && (
        <Modal isOpen={showAnnModal} onClose={() => setShowAnnModal(false)} title="Publish Announcement">
          <form onSubmit={handleCreateAnnouncement} className="space-y-3">
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <textarea
              rows={4}
              required
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Message body..."
              className="w-full p-3 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <select
                value={annAudience}
                onChange={(e) => setAnnAudience(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="all">All Staff</option>
              </select>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} /> Pinned
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={annReqAck} onChange={(e) => setAnnReqAck(e.target.checked)} />
              Require Employee Acknowledgement
            </label>
            <Button type="submit" variant="primary" size="sm">Publish</Button>
          </form>
        </Modal>
      )}

      {/* HR Document Upload Modal */}
      {showDocModal && (
        <Modal isOpen={showDocModal} onClose={() => setShowDocModal(false)} title="Upload Library Document">
          <form onSubmit={handleUploadDoc} className="space-y-3">
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <select
              value={docCatForm}
              onChange={(e) => setDocCatForm(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value="policy">Policy</option>
              <option value="form">Form</option>
              <option value="template">Template</option>
              <option value="handbook">Handbook</option>
            </select>
            <input
              type="file"
              required
              accept=".jpg,.jpeg,.png,.pdf"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="text-xs"
            />
            <Button type="submit" variant="primary" size="sm">Upload Document</Button>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default Utilities;
