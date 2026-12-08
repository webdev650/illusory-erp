import React, { useState, useEffect, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { resolveRoleMenu } from '../config/modules';
import api from '../api/axios';
import {
  Home,
  Users,
  User,
  ShieldCheck,
  UserCheck,
  CheckSquare,
  CreditCard,
  Briefcase,
  UserPlus,
  TrendingUp,
  Box,
  Plane,
  Clock,
  BarChart3,
  HelpCircle,
  Wrench,
  Settings,
  DollarSign,
  Building2,
  Video,
  Sparkles,
  Star,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LayoutDashboard,
  FileText,
  AlertTriangle,
  Heart,
  GraduationCap,
  Target,
  X,
  Calendar,
  CalendarDays,
  Edit2,
  Eye,
} from 'lucide-react';

const ICON_MAP = {
  Home,
  Users,
  User,
  ShieldCheck,
  UserCheck,
  CheckSquare,
  CreditCard,
  Briefcase,
  UserPlus,
  TrendingUp,
  Box,
  Plane,
  Clock,
  BarChart3,
  HelpCircle,
  Wrench,
  Settings,
  DollarSign,
  Building2,
  Video,
  Sparkles,
  LayoutDashboard,
  FileText,
  AlertTriangle,
  Heart,
  GraduationCap,
  Target,
  Calendar,
  CalendarDays,
  Edit2,
  Eye,
};

// Coloured rounded-square icon tiles matching the reference design
const MODULE_TILE_COLORS = {
  home: 'bg-brand-600 text-white',
  hrms: 'bg-teal-500 text-white',
  hr: 'bg-emerald-600 text-white',
  projects: 'bg-purple-600 text-white',
  tasks: 'bg-indigo-600 text-white',
  clients: 'bg-sky-600 text-white',
  payroll: 'bg-green-600 text-white',
  recruitment: 'bg-pink-600 text-white',
  crm: 'bg-amber-600 text-white',
  assets: 'bg-cyan-600 text-white',
  travel_expense: 'bg-rose-600 text-white',
  activity_tracker: 'bg-violet-600 text-white',
  reports: 'bg-fuchsia-600 text-white',
  support: 'bg-orange-500 text-white',
  utilities: 'bg-slate-600 text-white',
  configurations: 'bg-zinc-600 text-white',
  finance: 'bg-lime-600 text-white',
  meetings: 'bg-pink-500 text-white',
};

export const Sidebar = ({ isMobileOpen, setIsMobileOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const { preferences, togglePinModule, toggleSidebarCollapse } = usePreferences();

  const [menuSearch, setMenuSearch] = useState('');
  const [expandedKeys, setExpandedKeys] = useState({});
  const [favOpen, setFavOpen] = useState(false);
  const [customRoleMenu, setCustomRoleMenu] = useState(null);

  const [previewRole, setPreviewRole] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('previewRole') || null : null
  );

  useEffect(() => {
    const syncPreviewRole = () => setPreviewRole(localStorage.getItem('previewRole') || null);
    window.addEventListener('previewRoleChanged', syncPreviewRole);
    return () => window.removeEventListener('previewRoleChanged', syncPreviewRole);
  }, []);

  const effectiveRole = previewRole || role || 'employee';
  const isCollapsed = preferences?.sidebarCollapsed ?? false;
  const pinnedList = preferences?.pinnedModules || [];

  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [utilitiesUnreadCount, setUtilitiesUnreadCount] = useState(0);

  // Load MongoDB role-to-menu mapping & badges
  useEffect(() => {
    let isMounted = true;
    const fetchMenuAndBadges = async () => {
      try {
        const [menuRes, appRes, utilRes] = await Promise.all([
          !previewRole ? api.get('/configurations/menu-access/my-menu').catch(() => null) : null,
          api.get('/approvals/pending-for-me').catch(() => null),
          api.get('/utilities/unread-count').catch(() => null),
        ]);
        if (isMounted && menuRes?.success && menuRes.data && !previewRole) {
          setCustomRoleMenu(menuRes.data);
        } else if (isMounted && previewRole) {
          setCustomRoleMenu(null);
        }
        if (isMounted && appRes?.success && Array.isArray(appRes.data)) {
          setPendingApprovalsCount(appRes.data.length);
        }
        if (isMounted && utilRes?.success && utilRes.data) {
          setUtilitiesUnreadCount(Number(utilRes.data.unreadAnnouncements || 0));
        }
      } catch {
        // Ignore offline/unauth
      }
    };
    fetchMenuAndBadges();
    const interval = setInterval(fetchMenuAndBadges, 45000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [previewRole, role]);

  const visibleModules = useMemo(() => {
    return resolveRoleMenu({ roleKey: effectiveRole, user, customConfig: customRoleMenu });
  }, [effectiveRole, user, customRoleMenu]);

  const moduleList = useMemo(
    () => visibleModules.filter((m) => m.key !== 'home'),
    [visibleModules]
  );

  const favouriteModules = useMemo(
    () => visibleModules.filter((m) => m.key !== 'home' && pinnedList.includes(m.key)),
    [visibleModules, pinnedList]
  );

  // Auto-expand active module based on current route
  useEffect(() => {
    const path = location.pathname;
    for (const mod of moduleList) {
      const childMatch = (mod.children || []).some((c) => path.startsWith(c.path));
      if (path.startsWith(mod.path) || childMatch) {
        setExpandedKeys((prev) => ({ ...prev, [mod.key]: true }));
      }
    }
  }, [location.pathname, moduleList]);

  const filteredModules = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return moduleList;
    return moduleList
      .map((m) => {
        const modMatches = m.label.toLowerCase().includes(q);
        const matchingChildren = (m.children || []).filter((c) =>
          c.label.toLowerCase().includes(q)
        );
        if (modMatches) return m;
        if (matchingChildren.length > 0) return { ...m, children: matchingChildren };
        return null;
      })
      .filter(Boolean);
  }, [moduleList, menuSearch]);

  const toggleExpand = (key) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const sidebarWidthClass = isCollapsed && !isMobileOpen ? 'w-[68px]' : 'w-[230px]';

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Single 230px Collapsible Sidebar */}
      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 flex flex-col bg-[#141720] text-slate-300 border-r border-slate-800/90 transition-all duration-300 ease-in-out select-none ${sidebarWidthClass} ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top Brand Row */}
        <div className="h-16 px-3.5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          <div
            onClick={() => {
              navigate('/');
              setIsMobileOpen(false);
            }}
            className="flex items-center space-x-2.5 cursor-pointer min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-700/70 flex items-center justify-center p-1 shrink-0 shadow-sm">
              <img src="/logo.png" alt="Illusory ERP" className="w-full h-full object-contain rounded-lg" />
            </div>
            {(!isCollapsed || isMobileOpen) && (
              <div className="min-w-0">
                <span className="text-sm font-extrabold tracking-tight text-white block truncate">
                  Illusory ERP
                </span>
                <span className="text-[10px] text-slate-400 block truncate">
                  Design Studios
                </span>
              </div>
            )}
          </div>

          <button
            onClick={toggleSidebarCollapse}
            className="hidden lg:flex w-7 h-7 rounded-lg items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Navigation Content */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2 no-scrollbar">
          {/* Home (Active = Filled Primary Pill) */}
          <NavLink
            to="/"
            end
            onClick={() => setIsMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center ${isCollapsed && !isMobileOpen ? 'justify-center px-2' : 'space-x-3 px-3'} py-2.5 rounded-xl text-xs font-bold transition-all min-h-[44px] ${
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`
            }
            title="Home"
          >
            <Home className="w-4 h-4 shrink-0" />
            {(!isCollapsed || isMobileOpen) && <span>Home</span>}
          </NavLink>

          {/* Favourites */}
          {(!isCollapsed || isMobileOpen) && (
            <div>
              <button
                type="button"
                onClick={() => setFavOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800/60 hover:text-white transition-colors min-h-[40px] cursor-pointer"
              >
                <span className="flex items-center space-x-3">
                  <Star className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Favourites</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 transition-transform ${favOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {favOpen && (
                <div className="pl-7 pr-1 py-1 space-y-1">
                  {favouriteModules.length === 0 ? (
                    <p className="text-[11px] text-slate-500 px-2 py-1">No favourites pinned</p>
                  ) : (
                    favouriteModules.map((fav) => (
                      <NavLink
                        key={`fav-${fav.key}`}
                        to={fav.children?.[0]?.path || fav.path}
                        onClick={() => setIsMobileOpen(false)}
                        className="block px-2.5 py-1.5 rounded-lg text-[11px] text-slate-400 hover:text-white hover:bg-slate-800/70 truncate"
                      >
                        {fav.label}
                      </NavLink>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* Divider */}
          <div className="border-t border-slate-800/90 my-2" />

          {/* Role-Based Modules */}
          <div className="space-y-1">
            {filteredModules.map((mod) => {
              const Icon = ICON_MAP[mod.icon] || Sparkles;
              const tileColor = MODULE_TILE_COLORS[mod.key] || 'bg-slate-700 text-white';
              const hasChildren = Array.isArray(mod.children) && mod.children.length > 0;
              const isExpanded = Boolean(expandedKeys[mod.key] || menuSearch.trim());
              const isModuleActive =
                location.pathname.startsWith(mod.path) ||
                (mod.children || []).some((c) => location.pathname.startsWith(c.path));

              return (
                <div key={mod.key} className="space-y-0.5">
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        if (isCollapsed && !isMobileOpen) {
                          navigate(mod.children?.[0]?.path || mod.path);
                          return;
                        }
                        if (hasChildren) {
                          toggleExpand(mod.key);
                        } else {
                          navigate(mod.path);
                          setIsMobileOpen(false);
                        }
                      }}
                      title={mod.label}
                      className={`w-full flex items-center ${
                        isCollapsed && !isMobileOpen ? 'justify-center px-2' : 'justify-between px-2.5'
                      } py-2 rounded-xl text-xs font-semibold transition-colors min-h-[44px] cursor-pointer ${
                        isModuleActive
                          ? 'bg-slate-800/90 text-white'
                          : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <span
                          className={`relative w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${tileColor}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {mod.key === 'hrms' && pendingApprovalsCount > 0 && (
                            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-500 text-slate-950 font-bold text-[8px] rounded-full flex items-center justify-center">
                              {pendingApprovalsCount > 9 ? '9+' : pendingApprovalsCount}
                            </span>
                          )}
                          {mod.key === 'utilities' && utilitiesUnreadCount > 0 && (
                            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-500 text-white font-bold text-[8px] rounded-full flex items-center justify-center">
                              {utilitiesUnreadCount > 9 ? '9+' : utilitiesUnreadCount}
                            </span>
                          )}
                        </span>
                        {(!isCollapsed || isMobileOpen) && (
                          <span className="truncate">{mod.label}</span>
                        )}
                      </div>

                      {(!isCollapsed || isMobileOpen) && hasChildren && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-500 transition-transform shrink-0 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      )}
                    </button>
                  </div>

                  {/* Expandable Submenu Links */}
                  {(!isCollapsed || isMobileOpen) && hasChildren && isExpanded && (
                    <div className="pl-9 pr-1 py-1 space-y-0.5">
                      {mod.children.map((child) => {
                        const ChildIcon = ICON_MAP[child.icon] || LayoutDashboard;
                        return (
                          <NavLink
                            key={child.key || child.path}
                            to={child.path}
                            onClick={() => setIsMobileOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors min-h-[36px] ${
                                isActive
                                  ? 'bg-brand-600/20 text-brand-300 font-semibold'
                                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                              }`
                            }
                          >
                            <span className="flex items-center space-x-2 truncate">
                              <ChildIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{child.label}</span>
                            </span>
                            {child.status === 'soon' && (
                              <span className="text-[9px] px-1 py-0.5 rounded bg-slate-800 text-slate-400">
                                Soon
                              </span>
                            )}
                          </NavLink>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => togglePinModule(mod.key)}
                        className="w-full text-left px-2.5 py-1 text-[10px] text-slate-500 hover:text-amber-400 cursor-pointer"
                      >
                        {pinnedList.includes(mod.key) ? '★ Unpin from Favourites' : '☆ Pin to Favourites'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Role Preview Switcher for Admins/HR */}
        {(!isCollapsed || isMobileOpen) && ['super_admin', 'hr', 'admin'].includes(role) && (
          <div className="px-3 py-2 border-t border-slate-800/70">
            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 mb-1">
              <span className="flex items-center gap-1">
                <Eye className="w-3 h-3 text-brand-400" />
                Preview As:
              </span>
              {previewRole && (
                <button
                  onClick={() => {
                    setPreviewRole(null);
                    localStorage.removeItem('previewRole');
                    window.dispatchEvent(new Event('previewRoleChanged'));
                  }}
                  className="text-[10px] text-brand-400 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <select
              value={previewRole || ''}
              onChange={(e) => {
                const val = e.target.value || null;
                setPreviewRole(val);
                if (val) localStorage.setItem('previewRole', val);
                else localStorage.removeItem('previewRole');
                window.dispatchEvent(new Event('previewRoleChanged'));
              }}
              className="w-full text-[11px] py-1 px-2 rounded-lg bg-slate-800 text-slate-200 border border-slate-700 focus:outline-none"
            >
              <option value="">Actual Role ({role})</option>
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="hr">HR</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </div>
        )}

        {/* Bottom "Search menu" Box */}
        {(!isCollapsed || isMobileOpen) && (
          <div className="p-2.5 border-t border-slate-800/80 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search menu"
                aria-label="Search menu"
                className="w-full bg-slate-900/90 text-xs text-slate-200 placeholder-slate-500 rounded-xl pl-8 pr-2.5 py-2 border border-slate-800 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>
        )}
      </aside>
    </>
  );
};

export default Sidebar;
