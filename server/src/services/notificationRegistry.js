export const MANDATORY_CATEGORIES = new Set(['approvals', 'delegation', 'security']);

export const NOTIFICATION_EVENTS = {
  'task.assigned': { module: 'tasks', category: 'tasks', priority: 'normal', sound: 'normal', title: 'New task assigned: {{title}}', link: '/tasks/{{id}}', groupKey: 'task.assigned' },
  'task.reassigned': { module: 'tasks', category: 'tasks', priority: 'normal', sound: 'normal', title: 'Task reassigned: {{title}}', link: '/tasks/{{id}}', groupKey: 'task.reassigned' },
  'task.unassigned': { module: 'tasks', category: 'tasks', priority: 'normal', sound: 'normal', title: 'You were unassigned from {{title}}', link: '/tasks/{{id}}', groupKey: 'task.unassigned' },
  'task.updated': { module: 'tasks', category: 'tasks', priority: 'normal', sound: 'normal', title: 'Task updated: {{title}}', link: '/tasks/{{id}}', groupKey: 'task.updated' },
  'task.comment': { module: 'tasks', category: 'tasks', priority: 'normal', sound: 'normal', title: 'New comment on {{title}}', link: '/tasks/{{id}}', groupKey: 'task.comment' },
  'task.mention': { module: 'tasks', category: 'tasks', priority: 'high', sound: 'high', title: 'You were mentioned on {{title}}', link: '/tasks/{{id}}', groupKey: 'task.mention' },
  'issue.assigned': { module: 'issues', category: 'issues', priority: 'normal', sound: 'normal', title: 'Issue assigned: {{title}}', link: '/project/issues', groupKey: 'issue.assigned' },
  'issue.status': { module: 'issues', category: 'issues', priority: 'normal', sound: 'normal', title: 'Issue status changed: {{title}}', link: '/project/issues', groupKey: 'issue.status' },
  'release.qa': { module: 'releases', category: 'releases', priority: 'high', sound: 'high', title: 'Release needs QA/Approval: {{title}}', link: '/project/releases', groupKey: 'release.qa' },
  'approval.requested': { module: 'approvals', category: 'approvals', priority: 'high', sound: 'high', title: 'Approval requested: {{title}}', link: '/approvals', groupKey: 'approval.requested' },
  'approval.decided': { module: 'approvals', category: 'approvals', priority: 'normal', sound: 'normal', title: 'Approval {{status}}: {{title}}', link: '/approvals', groupKey: 'approval.decided' },
  'leave.decided': { module: 'leave', category: 'leave_attendance', priority: 'normal', sound: 'normal', title: 'Leave request {{status}}', link: '/hrms/leave/apply', groupKey: 'leave.decided' },
  'ticket.assigned': { module: 'support', category: 'support', priority: 'high', sound: 'high', title: 'Support ticket assigned: {{title}}', link: '/support', groupKey: 'ticket.assigned' },
  'ticket.replied': { module: 'support', category: 'support', priority: 'normal', sound: 'normal', title: 'New reply on ticket {{title}}', link: '/support', groupKey: 'ticket.replied' },
  'meeting.invited': { module: 'meetings', category: 'meetings', priority: 'normal', sound: 'normal', title: 'Meeting invitation: {{title}}', link: '/meetings', groupKey: 'meeting.invited' },
  'meeting.changed': { module: 'meetings', category: 'meetings', priority: 'normal', sound: 'normal', title: 'Meeting updated: {{title}}', link: '/meetings', groupKey: 'meeting.changed' },
  'meeting.cancelled': { module: 'meetings', category: 'meetings', priority: 'high', sound: 'high', title: 'Meeting cancelled: {{title}}', link: '/meetings', groupKey: 'meeting.cancelled' },
  'delegation.granted': { module: 'delegation', category: 'delegation', priority: 'high', sound: 'high', title: 'Delegated access granted by {{actor}}', link: '/', groupKey: 'delegation.granted' },
  'delegation.ended': { module: 'delegation', category: 'delegation', priority: 'high', sound: 'high', title: 'Delegated access ended', link: '/', groupKey: 'delegation.ended' },
  'letter.issued': { module: 'letters', category: 'hr_neutral', priority: 'normal', sound: 'normal', title: 'A new letter has been issued to you', link: '/hrms/letters', groupKey: 'letter.issued' },
  'asset.assigned': { module: 'assets', category: 'hr_neutral', priority: 'normal', sound: 'normal', title: 'Asset assigned: {{title}}', link: '/assets', groupKey: 'asset.assigned' },
  'policy.acknowledge': { module: 'utilities', category: 'utilities', priority: 'normal', sound: 'normal', title: 'Policy to acknowledge: {{title}}', link: '/utilities/policies', groupKey: 'policy.acknowledge' },
  'announcement.published': { module: 'utilities', category: 'utilities', priority: 'normal', sound: 'normal', title: 'Announcement: {{title}}', link: '/utilities/announcements', groupKey: 'announcement.published' },
  'crm.assigned': { module: 'crm', category: 'crm', priority: 'normal', sound: 'normal', title: 'CRM item assigned: {{title}}', link: '/crm', groupKey: 'crm.assigned' },
  'hr.notice': { module: 'hr', category: 'hr_neutral', priority: 'high', sound: 'high', title: 'You have a new HR notice to review', link: '/my-profile', groupKey: 'hr.notice' },
};

export const renderEventTitle = (key, vars = {}) => {
  const def = NOTIFICATION_EVENTS[key];
  if (!def) return vars.title || 'New notification';
  return def.title.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
};
