import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useOutletContext } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

// Widgets
import WelcomeBannerWidget from '../components/widgets/WelcomeBannerWidget';
import HRKpiWidget from '../components/widgets/HRKpiWidget';
import AttendanceWidget from '../components/widgets/AttendanceWidget';
import MyTasksWidget from '../components/widgets/MyTasksWidget';
import TasksDueTodayWidget from '../components/widgets/TasksDueTodayWidget';
import WeeklyHoursWidget from '../components/widgets/WeeklyHoursWidget';
import MyProjectsWidget from '../components/widgets/MyProjectsWidget';
import LeaveBalanceWidget from '../components/widgets/LeaveBalanceWidget';
import TeamOnLeaveWidget from '../components/widgets/TeamOnLeaveWidget';
import PendingApprovalsWidget from '../components/widgets/PendingApprovalsWidget';
import AnnouncementsWidget from '../components/widgets/AnnouncementsWidget';
import HolidaysWidget from '../components/widgets/HolidaysWidget';
import CelebrationsWidget from '../components/widgets/CelebrationsWidget';
import ChartsWidget from '../components/widgets/ChartsWidget';
import MyTicketsWidget from '../components/widgets/MyTicketsWidget';
import PendingPoliciesWidget from '../components/widgets/PendingPoliciesWidget';
import TodaysMeetingsWidget from '../components/widgets/TodaysMeetingsWidget';
import MyRequestsWidget from '../components/widgets/MyRequestsWidget';
import SortableWidget from '../components/widgets/SortableWidget';

import { Button } from '../components/ui';
import {
  SlidersHorizontal,
  RotateCcw,
  RefreshCw,
  GripVertical,
  Check,
  Sparkles,
} from 'lucide-react';

export const Home = () => {
  const { user, role, hasPermission } = useAuth();
  const { preferences, updatePreferences, resetLayout } = usePreferences();
  const outletCtx = useOutletContext();
  const [isCustomizeMode, setIsCustomizeMode] = useState(false);
  const [previewRole, setPreviewRole] = useState(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('previewRole') || null : null;
  });

  React.useEffect(() => {
    const syncPreviewRole = () => {
      setPreviewRole(localStorage.getItem('previewRole') || null);
    };
    window.addEventListener('previewRoleChanged', syncPreviewRole);
    return () => window.removeEventListener('previewRoleChanged', syncPreviewRole);
  }, []);

  const [refreshTick, setRefreshTick] = useState(0);

  const effectiveRole = previewRole || role || 'employee';
  const hasEmployeeProfile = Boolean(user?.employee?._id || user?.employee);
  const isAttendanceTracked = user?.employee?.employment?.attendanceTracked !== false;
  const shouldShowAttendance = effectiveRole !== 'super_admin' && hasEmployeeProfile && isAttendanceTracked;

  const isAdminOrHr = ['super_admin', 'admin', 'hr'].includes(effectiveRole) || (!previewRole && hasPermission('dashboard.read'));
  const isManagerOrAdmin = ['super_admin', 'admin', 'hr', 'project_manager', 'manager'].includes(effectiveRole);
  const isEmployeeRole = effectiveRole === 'employee';

  // Setup DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Default layout tailored per role (Employee Home matches Section 1 spec)
  const defaultLeftLayout = isEmployeeRole
    ? [
        'welcome',
        'my_tasks',
        'tasks_due',
        'leave_balance',
        'upcoming_holidays',
        'announcements',
        'celebrations',
        'my_requests',
      ]
    : [
        'welcome',
        isAdminOrHr ? 'kpi' : null,
        'todays_meetings',
        'my_tasks',
        'tasks_due',
        'my_tickets',
        'pending_policies',
        'weekly_hours',
        'my_projects',
        'leave_balance',
        isManagerOrAdmin ? 'team_on_leave' : null,
        'pending_approvals',
        'announcements',
        'charts',
      ].filter(Boolean);

  const homeLayout = preferences?.homeLayout?.length
    ? preferences.homeLayout
    : defaultLeftLayout;

  const hiddenWidgets = preferences?.hiddenWidgets || [];

  // Filter widgets by visibility and permissions
  const activeWidgetIds = useMemo(() => {
    return homeLayout.filter((widgetId) => {
      if (hiddenWidgets.includes(widgetId)) return false;
      if (widgetId === 'kpi' && !isAdminOrHr) return false;
      if (widgetId === 'team_on_leave' && !isManagerOrAdmin) return false;
      return true;
    });
  }, [homeLayout, hiddenWidgets, isAdminOrHr, isManagerOrAdmin]);

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = activeWidgetIds.indexOf(active.id);
      const newIndex = activeWidgetIds.indexOf(over.id);
      const reordered = arrayMove(activeWidgetIds, oldIndex, newIndex);
      updatePreferences({ homeLayout: reordered });
    }
  };

  // Render widget by key
  const renderWidget = (id) => {
    switch (id) {
      case 'welcome':
        return <WelcomeBannerWidget />;
      case 'kpi':
        return isAdminOrHr ? <HRKpiWidget /> : null;
      case 'my_tasks':
        return <MyTasksWidget />;
      case 'tasks_due':
        return <TasksDueTodayWidget />;
      case 'weekly_hours':
        return <WeeklyHoursWidget />;
      case 'my_projects':
        return <MyProjectsWidget />;
      case 'leave_balance':
        return <LeaveBalanceWidget />;
      case 'team_on_leave':
        return isManagerOrAdmin ? <TeamOnLeaveWidget /> : null;
      case 'pending_approvals':
        return <PendingApprovalsWidget />;
      case 'my_requests':
        return <MyRequestsWidget />;
      case 'my_tickets':
        return <MyTicketsWidget />;
      case 'pending_policies':
        return <PendingPoliciesWidget />;
      case 'todays_meetings':
        return <TodaysMeetingsWidget />;
      case 'announcements':
        return <AnnouncementsWidget />;
      case 'upcoming_holidays':
        return <HolidaysWidget />;
      case 'celebrations':
        return <CelebrationsWidget />;
      case 'charts':
        return <ChartsWidget />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6" key={refreshTick}>
      {/* Mobile Top Attendance Card (<1024px): Prominent Clock-in right at the top */}
      {shouldShowAttendance && (
        <div className="lg:hidden mb-4">
          <AttendanceWidget />
        </div>
      )}

      {/* Two-Column Main Layout: LEFT (Banner + Widgets) & RIGHT (Toolbar + Attendance) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Wide widget stack (7 cols on lg, 8 cols on xl) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6 min-w-0">
          {activeWidgetIds.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-3xl border border-dashed border-slate-200 dark:border-slate-700">
              <Sparkles className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-base font-semibold text-slate-700 dark:text-slate-200">Nothing here yet</p>
              <p className="text-xs text-slate-400 mt-1">Click Customize above to add widgets to your workspace.</p>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={activeWidgetIds}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-6">
                  {activeWidgetIds.map((id) => (
                    <SortableWidget
                      key={id}
                      id={id}
                      isCustomizeMode={isCustomizeMode}
                    >
                      {renderWidget(id)}
                    </SortableWidget>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* RIGHT COLUMN: Toolbar ("Drag to reorder", Reset Layout, Refresh, Customise) + Attendance Card */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => setIsCustomizeMode(!isCustomizeMode)}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                isCustomizeMode
                  ? 'text-brand-600 dark:text-brand-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              title="Toggle drag-to-reorder mode"
            >
              <GripVertical className="w-3.5 h-3.5" />
              <span>{isCustomizeMode ? 'Finish reordering' : 'Drag to reorder'}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                icon={RotateCcw}
                onClick={() => resetLayout()}
                title="Reset Layout"
              >
                Reset Layout
              </Button>
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                title="Refresh widgets"
                aria-label="Refresh"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => outletCtx?.onOpenCustomizeDrawer?.() || setIsCustomizeMode((v) => !v)}
                className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                title="Customise widgets"
                aria-label="Customise"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Top fixed Attendance Widget (shown on desktop only for tracked non-SA staff) */}
          {shouldShowAttendance && (
            <div className="hidden lg:block">
              <AttendanceWidget />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
