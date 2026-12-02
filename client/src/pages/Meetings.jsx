import React, { useEffect, useState, useMemo } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatIST, formatISTTime, formatISTDate, istDateTimeToUtcIso, toISTInputDate } from '../utils/dateTime';
import { Card, PageHeader, Button, Modal } from '../components/ui';
import {
  Video,
  Plus,
  Calendar as CalendarIcon,
  List,
  Clock,
  MapPin,
  Users,
  Check,
  X,
  CheckSquare,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

export const Meetings = () => {
  const { isViewAs, user } = useAuth();
  const [viewMode, setViewMode] = useState('list'); // list | day | week | month
  const [selectedDate, setSelectedDate] = useState(toISTInputDate());
  const [meetings, setMeetings] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [colleagues, setColleagues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeMeeting, setActiveMeeting] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Create Meeting Modal
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(toISTInputDate());
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('12:00');
  const [locationType, setLocationType] = useState('online');
  const [roomId, setRoomId] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [projectId, setProjectId] = useState('');
  const [recurrenceFreq, setRecurrenceFreq] = useState('none');
  const [recurrenceCount, setRecurrenceCount] = useState(1);
  const [selectedAttendeeIds, setSelectedAttendeeIds] = useState([]);
  const [guestsText, setGuestsText] = useState('');
  const [agenda, setAgenda] = useState('');
  const [freeSlotsData, setFreeSlotsData] = useState(null);
  const [creating, setCreating] = useState(false);

  // Minutes & Action Items Editor
  const [minutesDraft, setMinutesDraft] = useState('');
  const [newActionTitle, setNewActionTitle] = useState('');
  const [actionProjectChoice, setActionProjectChoice] = useState('');

  const myEmpId = user?.employee?._id || user?.employee || '';

  const loadAll = async () => {
    setLoading(true);
    try {
      const [mRes, rRes, dirRes, pRes] = await Promise.all([
        api.get('/meetings/my'),
        api.get('/meetings/rooms'),
        api.get('/utilities/directory').catch(() => ({ success: false })),
        api.get('/projects').catch(() => ({ success: false })),
      ]);
      if (mRes.success) setMeetings(mRes.data || []);
      if (rRes.success) setRooms(rRes.data || []);
      if (dirRes.success) setColleagues(dirRes.data || []);
      if (pRes.success) setProjects(pRes.data?.projects || pRes.data || []);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load meetings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openMeetingDetail = async (id) => {
    try {
      const res = await api.get(`/meetings/${id}`);
      if (res.success) {
        setActiveMeeting(res.data);
        setMinutesDraft(res.data.minutes || '');
        setActionProjectChoice(res.data.project?._id || projects[0]?._id || '');
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCheckFreeSlots = async () => {
    try {
      const ids = selectedAttendeeIds.join(',');
      const res = await api.get(`/meetings/free-slots?employeeIds=${encodeURIComponent(ids)}&date=${dateStr}`);
      if (res.success) setFreeSlotsData(res.data);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    if (isViewAs) return;
    setCreating(true);
    setErrorMsg('');
    try {
      const startIso = istDateTimeToUtcIso(dateStr, startTime);
      const endIso = istDateTimeToUtcIso(dateStr, endTime);
      const guests = guestsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [name, email] = line.split(',').map((s) => s?.trim());
          return name && email ? { name, email } : null;
        })
        .filter(Boolean);

      const res = await api.post('/meetings', {
        title,
        startAt: startIso,
        endAt: endIso,
        locationType,
        room: roomId || null,
        meetingLink,
        project: projectId || null,
        attendeeIds: selectedAttendeeIds,
        guests,
        agenda,
        recurrence: { frequency: recurrenceFreq, interval: 1, count: Number(recurrenceCount) || 1 },
      });

      if (res.success) {
        setShowCreate(false);
        setTitle('');
        setAgenda('');
        setSelectedAttendeeIds([]);
        setFreeSlotsData(null);
        await loadAll();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to schedule meeting');
    } finally {
      setCreating(false);
    }
  };

  const handleRsvp = async (meetingId, status) => {
    if (isViewAs) return;
    try {
      const res = await api.patch(`/meetings/${meetingId}/respond`, { status });
      if (res.success) {
        await loadAll();
        if (activeMeeting?._id === meetingId) openMeetingDetail(meetingId);
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSaveMinutes = async () => {
    if (!activeMeeting || isViewAs) return;
    try {
      const res = await api.patch(`/meetings/${activeMeeting._id}/minutes`, { minutes: minutesDraft });
      if (res.success) openMeetingDetail(activeMeeting._id);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddActionItem = async () => {
    if (!activeMeeting || !newActionTitle.trim() || isViewAs) return;
    try {
      const updated = [
        ...(activeMeeting.actionItems || []).map((a) => ({
          _id: a._id,
          title: a.title,
          assignee: a.assignee?._id || a.assignee || null,
          dueDate: a.dueDate || null,
          completed: a.completed,
          linkedTask: a.linkedTask?._id || a.linkedTask || null,
        })),
        { title: newActionTitle.trim(), assignee: myEmpId || null, completed: false },
      ];
      const res = await api.patch(`/meetings/${activeMeeting._id}/minutes`, { actionItems: updated });
      if (res.success) {
        setNewActionTitle('');
        openMeetingDetail(activeMeeting._id);
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCreateTaskFromAction = async (itemId) => {
    if (!activeMeeting || isViewAs) return;
    try {
      const res = await api.post(`/meetings/${activeMeeting._id}/action-items/${itemId}/create-task`, {
        projectId: activeMeeting.project?._id || actionProjectChoice || projects[0]?._id,
      });
      if (res.success) {
        openMeetingDetail(activeMeeting._id);
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  // Filtered list by view mode (day/week/month/list)
  const visibleMeetings = useMemo(() => {
    if (viewMode === 'list') return meetings;
    const base = new Date(`${selectedDate}T00:00:00+05:30`);
    return meetings.filter((m) => {
      const mDate = toISTInputDate(m.startAt);
      if (viewMode === 'day') return mDate === selectedDate;
      if (viewMode === 'week') {
        const diffDays = (new Date(`${mDate}T00:00:00Z`) - new Date(`${selectedDate}T00:00:00Z`)) / 86400000;
        return diffDays >= 0 && diffDays < 7;
      }
      // month
      return mDate.slice(0, 7) === selectedDate.slice(0, 7);
    });
  }, [meetings, viewMode, selectedDate]);

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <PageHeader
        title="My Meetings"
        subtitle="Schedule syncs, check colleague busy times, book rooms without clashes, and convert action items into tasks"
        actions={
          <Button variant="primary" size="sm" icon={Plus} disabled={isViewAs} onClick={() => setShowCreate(true)}>
            Schedule Meeting
          </Button>
        }
      />

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="font-bold ml-3">✕</button>
        </div>
      )}

      {/* Calendar Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'list', label: 'List' },
            { key: 'day', label: 'Day' },
            { key: 'week', label: 'Week' },
            { key: 'month', label: 'Month' },
          ].map((v) => (
            <button
              key={v.key}
              onClick={() => setViewMode(v.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                viewMode === v.key
                  ? 'bg-brand-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {viewMode !== 'list' && (
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          />
        )}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={activeMeeting ? 'lg:col-span-6 space-y-3' : 'lg:col-span-12 space-y-3'}>
          {loading ? (
            <Card className="p-8 text-center text-xs text-slate-400">Loading meetings...</Card>
          ) : visibleMeetings.length === 0 ? (
            <Card className="p-10 text-center space-y-2">
              <Video className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No meetings in this view</p>
              <p className="text-xs text-slate-400">Schedule a meeting or pick another date.</p>
            </Card>
          ) : (
            visibleMeetings.map((m) => {
              const myAtt = (m.attendees || []).find((a) => String(a.employee?._id || a.employee) === String(myEmpId));
              return (
                <Card
                  key={m._id}
                  onClick={() => openMeetingDetail(m._id)}
                  className={`p-4 cursor-pointer hover:border-brand-400 transition-colors space-y-2 ${
                    activeMeeting?._id === m._id ? 'border-brand-500 ring-1 ring-brand-500/30' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{m.title}</h3>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300">
                      {formatISTDate(m.startAt)} • {formatISTTime(m.startAt)} – {formatISTTime(m.endAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    {m.room?.name && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {m.room.name} ({m.roomBookingStatus})
                      </span>
                    )}
                    {m.project?.name && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{m.project.name}</span>
                    )}
                    <span>Attendees: {(m.attendees || []).length + 1}</span>
                  </div>
                  {myAtt && myAtt.status === 'pending' && !isViewAs && (
                    <div className="pt-1 flex gap-2" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="primary" icon={Check} onClick={() => handleRsvp(m._id, 'accepted')}>
                        Accept
                      </Button>
                      <Button size="sm" variant="outline" icon={X} onClick={() => handleRsvp(m._id, 'declined')}>
                        Decline
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>

        {/* Meeting Detail Drawer/Column */}
        {activeMeeting && (
          <Card className="lg:col-span-6 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{activeMeeting.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatIST(activeMeeting.startAt)} – {formatISTTime(activeMeeting.endAt)} (IST)
                </p>
              </div>
              <button onClick={() => setActiveMeeting(null)} className="text-xs font-bold text-slate-400">
                Close ✕
              </button>
            </div>

            {activeMeeting.meetingLink && (
              <a
                href={activeMeeting.meetingLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Join Online Meeting
              </a>
            )}

            {activeMeeting.agenda && (
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase text-slate-400">Agenda</p>
                <div
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs"
                  dangerouslySetInnerHTML={{ __html: activeMeeting.agenda }}
                />
              </div>
            )}

            {/* Meeting Minutes */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase text-slate-400">Minutes of Meeting</p>
              <textarea
                rows={3}
                disabled={isViewAs}
                value={minutesDraft}
                onChange={(e) => setMinutesDraft(e.target.value)}
                placeholder="Notes, decisions made..."
                className="w-full p-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              {!isViewAs && (
                <Button size="sm" variant="outline" onClick={handleSaveMinutes}>
                  Save Minutes
                </Button>
              )}
            </div>

            {/* Action Items -> Convert to Task */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-bold uppercase text-slate-400">Action Items</p>
              {!activeMeeting.project && projects.length > 0 && (
                <select
                  value={actionProjectChoice}
                  onChange={(e) => setActionProjectChoice(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      Task Target Project: {p.name}
                    </option>
                  ))}
                </select>
              )}

              {(activeMeeting.actionItems || []).map((item) => (
                <div
                  key={item._id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-100">{item.title}</span>
                  {item.linkedTask ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      {item.linkedTask.taskCode || 'Task Linked'}
                    </span>
                  ) : !isViewAs ? (
                    <Button size="sm" variant="outline" onClick={() => handleCreateTaskFromAction(item._id)}>
                      Create Task
                    </Button>
                  ) : null}
                </div>
              ))}

              {!isViewAs && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newActionTitle}
                    onChange={(e) => setNewActionTitle(e.target.value)}
                    placeholder="Add action item..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <Button size="sm" variant="primary" onClick={handleAddActionItem}>
                    Add
                  </Button>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>

      {/* SCHEDULE MEETING MODAL */}
      {showCreate && (
        <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Schedule Meeting">
          <form onSubmit={handleCreateMeeting} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Meeting title"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>

            {/* Free-slot finder */}
            <div className="space-y-1.5">
              <Button type="button" size="sm" variant="outline" icon={RefreshCw} onClick={handleCheckFreeSlots}>
                Check Colleagues Busy / Free Slots
              </Button>
              {freeSlotsData && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-[11px] space-y-1">
                  <p className="font-bold">
                    Common Free Slots ({freeSlotsData.date}):{' '}
                    {freeSlotsData.isStudioHoliday ? 'Studio Holiday (All Busy)' : ''}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(freeSlotsData.commonFreeSlots || []).map((s, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold"
                      >
                        {formatISTTime(s.startAt)} – {formatISTTime(s.endAt)}
                      </span>
                    ))}
                    {freeSlotsData.commonFreeSlots?.length === 0 && (
                      <span className="text-rose-600">No common free window — marked busy</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="online">Online Link</option>
                <option value="room">Studio Room</option>
                <option value="hybrid">Room + Online</option>
              </select>

              {(locationType === 'room' || locationType === 'hybrid') ? (
                <select
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">Select Studio Room</option>
                  {rooms.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} (Cap: {r.capacity}){r.requiresApproval ? ' *Approval' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="Google Meet / Zoom URL"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={recurrenceFreq}
                onChange={(e) => setRecurrenceFreq(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              {recurrenceFreq !== 'none' && (
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={recurrenceCount}
                  onChange={(e) => setRecurrenceCount(e.target.value)}
                  placeholder="Occurrences"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              )}
            </div>

            {projects.length > 0 && (
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="">Link Project (optional)</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            )}

            <div>
              <p className="text-[11px] font-bold text-slate-500 mb-1">Invite Colleagues</p>
              <div className="max-h-28 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1">
                {colleagues.map((c) => (
                  <label key={c._id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedAttendeeIds.includes(c._id)}
                      onChange={(e) => {
                        setSelectedAttendeeIds((prev) =>
                          e.target.checked ? [...prev, c._id] : prev.filter((id) => id !== c._id)
                        );
                      }}
                    />
                    <span>{c.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Meeting agenda..."
              className="w-full p-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />

            <Button type="submit" variant="primary" size="sm" disabled={creating}>
              {creating ? 'Scheduling...' : 'Create Meeting'}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default Meetings;
