import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileText,
  Award,
  DollarSign,
  Bell,
  MessageSquare,
  Building2,
  LogOut,
  Sliders,
  FileCheck2,
  Compass,
  Clock,
  Send,
  Database,
  UserCheck,
  Shield,
  Stamp,
  Quote,
  Globe,
  PanelLeftClose,
  PanelLeftOpen,
  ClipboardCheck
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

const SidebarLogoutButton: React.FC<{ collapsed: boolean }> = ({ collapsed }) => {
  const { logout, language } = useApp();
  const label = language === 'BN' ? 'লগআউট / প্রস্থান' : 'Log Out / Exit Portal';
  return (
    <button
      onClick={logout}
      title={collapsed ? label : undefined}
      className={`group flex w-full items-center rounded-xl border border-rose-500/25 bg-rose-500/[0.08] py-2.5 text-xs font-semibold text-rose-600 transition-all duration-200 hover:border-rose-500/50 hover:bg-rose-500 hover:text-white hover:shadow-[0_10px_24px_-10px_rgba(239,68,68,0.55)] dark:border-rose-500/25 dark:bg-rose-500/[0.09] dark:text-rose-400 dark:hover:bg-rose-500 dark:hover:text-white cursor-pointer ${
        collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
      }`}
    >
      <LogOut className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  );
};

export const Sidebar: React.FC = () => {
  const { role, activeTab, setActiveTab, language, systemSettings, currentStudent } = useApp();
  const isBN = language === 'BN';

  // Presentation-only collapse state (does not alter routes or permissions)
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    label: string;
    badge?: string;
    top: number;
    left: number;
  } | null>(null);

  // Master Admin Navigation (Full Institutional Control)
  const adminNav: NavItem[] = [
    { id: 'dashboard', label: isBN ? 'সিস্টেম সেন্ট্রাল কন্ট্রোল' : 'Master Admin Control', icon: LayoutDashboard },
    { id: 'registered_users_db', label: isBN ? 'ইউজার নিয়ন্ত্রণ ও এক্সপোর্ট' : 'User Control & DB', icon: Database, badge: 'Full Access' },
    { id: 'settings', label: isBN ? 'সিস্টেম ও ক্যাম্পাস সেটিংস' : 'Campus & System Settings', icon: Sliders, badge: 'Config' },
    { id: 'materials_teacher', label: isBN ? 'স্টাডি পোর্টাল রিসোর্স' : 'Study Portal & E-Library', icon: BookOpen, badge: 'E-Study' },
    { id: 'students', label: isBN ? 'শিক্ষার্থী ডাটাবেজ' : 'Student Database', icon: GraduationCap },
    { id: 'teachers', label: isBN ? 'শিক্ষক ও স্টাফ তালিকা' : 'Faculty & Staff', icon: Users, badge: 'Audit' },
    { id: 'academic', label: isBN ? 'বিভাগ ও সেমিস্টার' : 'Depts & Semesters', icon: BookOpen },
    { id: 'class_allocations', label: isBN ? 'শিক্ষক ক্লাস বণ্টন' : 'Class Allocation', icon: ClipboardCheck },
    { id: 'syllabus_bteb', label: isBN ? 'বিটিইবি সিলেবাস ও বিষয়' : 'BTEB Syllabus & Subjects', icon: BookOpen, badge: '2022' },
    { id: 'attendance_admin', label: isBN ? 'তারিখভিত্তিক হাজিরা' : 'Date-wise Attendance', icon: CheckCircle2 },
    { id: 'results_teacher', label: isBN ? 'পরীক্ষা ও ফলাফল হাব' : 'Exam & Result Suite', icon: Award, badge: 'BTEB' },
    { id: 'notices_admin', label: isBN ? 'নোটিশ ও ইভেন্টস' : 'Notices & Events', icon: Bell },
    { id: 'bteb_notices', label: isBN ? 'BTEB নোটিশ বোর্ড' : 'BTEB Notice Board', icon: Globe, badge: 'Live' },
    { id: 'leaves_admin', label: isBN ? 'ছুটির আবেদন নিয়ন্ত্রণ' : 'Leave Approvals', icon: FileCheck2 },
    { id: 'fees_admin', label: isBN ? 'সেমিস্টার ফি ও ফরম ফিলাপ' : 'Semester Fee & Form Fill-up', icon: DollarSign },
    { id: 'push_notif', label: isBN ? 'জরুরি ব্রডকাস্ট অ্যালার্ট' : 'Broadcast Alerts', icon: Send },
    { id: 'directory', label: isBN ? 'ক্যাম্পাস ডিরেক্টরি' : 'Campus Directory', icon: Building2 },
    { id: 'profile', label: isBN ? 'অ্যাডমিন প্রোফাইল' : 'Master Admin Profile', icon: Shield }
  ];

  // Principal Navigation (Institutional Executive Panel)
  const principalNav: NavItem[] = [
    { id: 'dashboard', label: isBN ? 'অধ্যক্ষ এক্সিকিউটিভ ড্যাশবোর্ড' : 'Principal Overview', icon: LayoutDashboard },
    { id: 'registered_users_db', label: isBN ? 'নিবন্ধিত ইউজার ডাটাবেজ' : 'Registered Users DB', icon: Database, badge: 'Live' },
    { id: 'teachers', label: isBN ? 'শিক্ষক ও কর্মকর্তা তালিকা' : 'Faculty & Staff List', icon: Users },
    { id: 'class_allocations', label: isBN ? 'শিক্ষক ক্লাস বণ্টন' : 'Class Allocation', icon: ClipboardCheck },
    { id: 'attendance_admin', label: isBN ? 'তারিখভিত্তিক হাজিরা' : 'Date-wise Attendance', icon: CheckCircle2 },
    { id: 'approvals_principal', label: isBN ? 'ছুটি ও অনুমোদন বোর্ড' : 'Executive Approvals', icon: FileCheck2, badge: 'Action' },
    { id: 'circulars_principal', label: isBN ? 'অফিসিয়াল সার্কুলার' : 'Official Circulars', icon: Stamp, badge: 'Official' },
    { id: 'speech_principal', label: isBN ? 'অধ্যক্ষের বাণী ও ভিশন' : "Principal's Speech & Vision", icon: Quote },
    { id: 'profile_principal', label: isBN ? 'অধ্যক্ষের প্রোফাইল ও সিল' : 'Official Profile & Seal', icon: UserCheck },
    { id: 'materials_teacher', label: isBN ? 'স্টাডি পোর্টাল হাব' : 'Study Portal Hub', icon: BookOpen, badge: 'E-Study' },
    { id: 'results_teacher', label: isBN ? 'পরীক্ষা ও ফলাফল হাব' : 'Exam & Result Suite', icon: Award, badge: 'BTEB' },
    { id: 'notices_admin', label: isBN ? 'ক্যাম্পাস নোটিশবোর্ড' : 'Campus Notices', icon: Bell },
    { id: 'bteb_notices', label: isBN ? 'BTEB নোটিশ বোর্ড' : 'BTEB Notice Board', icon: Globe, badge: 'Live' },
    { id: 'directory', label: isBN ? 'অনুষদ ও শিক্ষক ডিরেক্টরি' : 'Faculty Directory', icon: Building2 },
    { id: 'chat', label: isBN ? 'যোগাযোগ ও মেসেজ' : 'Messages & Chat', icon: MessageSquare }
  ];

  const hodNav: NavItem[] = [
    { id: 'dashboard', label: isBN ? 'বিভাগীয় ওভারভিউ' : 'Head of Dept Overview', icon: LayoutDashboard },
    { id: 'registered_users_db', label: isBN ? 'নিবন্ধিত ডাটাবেজ' : 'Registered DB & Exports', icon: Database, badge: 'Users' },
    { id: 'materials_teacher', label: isBN ? 'স্টাডি পোর্টাল ও রিসোর্স' : 'Study Portal & Resources', icon: BookOpen, badge: 'E-Study' },
    { id: 'profile', label: isBN ? 'আমার প্রোফাইল' : 'My Registered Profile', icon: UserCheck },
    { id: 'faculty_hod', label: isBN ? 'বিভাগীয় শিক্ষকবৃন্দ' : 'Department Faculty', icon: Users, badge: '24' },
    { id: 'students_hod', label: isBN ? 'বিভাগীয় শিক্ষার্থী' : 'Dept Students Audit', icon: GraduationCap, badge: '480' },
    { id: 'routine_hod', label: isBN ? 'রুটিন ও বিষয়সমূহ' : 'Routine & Subjects', icon: Clock },
    { id: 'class_allocations', label: isBN ? 'শিক্ষক ক্লাস বণ্টন' : 'Class Allocation', icon: ClipboardCheck },
    { id: 'attendance_admin', label: isBN ? 'তারিখভিত্তিক হাজিরা' : 'Date-wise Attendance', icon: CheckCircle2 },
    { id: 'syllabus_bteb', label: isBN ? 'বিটিইবি সিলেবাস ও বিষয়' : 'BTEB Syllabus & Subjects', icon: BookOpen, badge: '2022' },
    { id: 'leaves_hod', label: isBN ? 'ছুটির আবেদন অনুমোদন' : 'Dept Leave Approvals', icon: FileCheck2 },
    { id: 'results_hod', label: isBN ? 'ফলাফল যাচাই' : 'Results Verification', icon: Award },
    { id: 'fees_admin', label: isBN ? 'সেমিস্টার ফি ও ফরম ফিলাপ' : 'Semester Fee & Form Fill-up', icon: DollarSign },
    { id: 'notices_hod', label: isBN ? 'বিভাগীয় নোটিশ' : 'Dept Announcements', icon: Bell },
    { id: 'bteb_notices', label: isBN ? 'BTEB নোটিশ বোর্ড' : 'BTEB Notice Board', icon: Globe, badge: 'Live' },
    { id: 'directory', label: isBN ? 'শিক্ষক ডিরেক্টরি' : 'Faculty Directory', icon: Building2 }
  ];

  const teacherNav: NavItem[] = [
    { id: 'dashboard', label: isBN ? 'শিক্ষক ড্যাশবোর্ড' : 'Teacher Dashboard', icon: LayoutDashboard },
    { id: 'materials_teacher', label: isBN ? 'স্টাডি পোর্টাল হাব' : 'Study Portal Hub', icon: BookOpen, badge: 'E-Study' },
    { id: 'profile', label: isBN ? 'আমার প্রোফাইল' : 'My Registered Profile', icon: UserCheck },
    { id: 'attendance_teacher', label: isBN ? 'তারিখভিত্তিক হাজিরা' : 'Date-wise Attendance', icon: CheckCircle2 },
    { id: 'class_allocations', label: isBN ? 'শিক্ষক ক্লাস বণ্টন' : 'Class Allocation', icon: ClipboardCheck },
    { id: 'assignments_teacher', label: isBN ? 'অ্যাসাইনমেন্ট ও মার্কস' : 'Assignments & Marking', icon: FileText },
    { id: 'routine_teacher', label: isBN ? 'ক্লাস রুটিন' : 'Class Timetable', icon: Clock },
    { id: 'syllabus_bteb', label: isBN ? 'বিটিইবি সিলেবাস ও বিষয়' : 'BTEB Syllabus & Subjects', icon: BookOpen, badge: '2022' },
    { id: 'results_teacher', label: isBN ? 'পরীক্ষা ও ফলাফল হাব' : 'Exam & Result Suite', icon: Award, badge: 'BTEB' },
    { id: 'fees_admin', label: isBN ? 'সেমিস্টার ফি ও ফরম ফিলাপ' : 'Semester Fee & Form Fill-up', icon: DollarSign },
    { id: 'notices', label: isBN ? 'ক্যাম্পাস নোটিশ' : 'Campus Notices', icon: Bell },
    { id: 'bteb_notices', label: isBN ? 'BTEB নোটিশ বোর্ড' : 'BTEB Notice Board', icon: Globe, badge: 'Live' },
    { id: 'chat', label: isBN ? 'শিক্ষার্থী মেসেজ' : 'Student Messages', icon: MessageSquare, badge: 'Live' },
    { id: 'directory', label: isBN ? 'শিক্ষক ডিরেক্টরি' : 'Faculty Directory', icon: Building2 }
  ];

  const studentNav: NavItem[] = [
    { id: 'dashboard', label: isBN ? 'শিক্ষার্থী ড্যাশবোর্ড' : 'Student Dashboard', icon: LayoutDashboard },
    { id: 'materials_student', label: isBN ? 'স্টাডি পোর্টাল' : 'Study Portal', icon: BookOpen, badge: 'E-Study' },
    { id: 'profile', label: isBN ? 'আমার প্রোফাইল' : 'My Registered Profile', icon: UserCheck },
    { id: 'attendance_student', label: isBN ? 'উপস্থিতি খাতা' : 'Attendance Log', icon: CheckCircle2 },
    { id: 'routine_student', label: isBN ? 'রুটিন ও পরীক্ষা' : 'Routine & Exams', icon: Calendar },
    { id: 'syllabus_bteb', label: isBN ? 'বিটিইবি সিলেবাস ও বিষয়' : 'BTEB Syllabus & Subjects', icon: BookOpen, badge: '2022' },
    { id: 'assignments_student', label: isBN ? 'আমার অ্যাসাইনমেন্ট' : 'My Assignments', icon: FileText },
    { id: 'results_student', label: isBN ? 'ফলাফল, মিডটার্ম ও কুইজ' : 'Results, Midterm & Quiz', icon: Award },
    { id: 'fees_student', label: isBN ? 'সেমিস্টার ফি ও ফরম ফিলাপ' : 'Semester Fee & Form Fill-up', icon: DollarSign },
    { id: 'bteb_notices', label: isBN ? 'BTEB নোটিশ বোর্ড' : 'BTEB Notice Board', icon: Globe, badge: 'Live' },
    { id: 'leaves_student', label: isBN ? 'ছুটির আবেদন' : 'Leave Applications', icon: FileCheck2 },
    { id: 'chat', label: isBN ? 'শিক্ষককে মেসেজ' : 'Message Teachers', icon: MessageSquare },
    { id: 'directory', label: isBN ? 'শিক্ষক ডিরেক্টরি' : 'Faculty Directory', icon: Building2 },
    { id: 'campus_info', label: isBN ? 'ক্যাম্পাস তথ্য' : 'Campus Map & Info', icon: Compass }
  ];

  const currentNav =
    role === 'ADMIN'
      ? adminNav
      : role === 'PRINCIPAL'
      ? principalNav
      : role === 'HOD'
      ? hodNav
      : role === 'TEACHER'
      ? teacherNav
      : studentNav;

  const getWorkspaceTitle = () => {
    if (role === 'ADMIN') return isBN ? 'মাস্টার অ্যাডমিন প্যানেল (সর্বময় নিয়ন্ত্রণ)' : 'Master Admin Panel';
    if (role === 'PRINCIPAL') return isBN ? 'অধ্যক্ষ প্যানেল (Executive)' : 'Principal Executive Panel';
    if (role === 'HOD') return isBN ? 'বিভাগীয় প্রধান (HOD)' : 'Department Head (HOD)';
    if (role === 'TEACHER') return isBN ? 'শিক্ষক ওয়ার্কস্পেস' : 'Teacher Workspace';
    return isBN ? 'শিক্ষার্থী পোর্টাল' : 'Student Portal';
  };

  const getBadgeStyle = (badge: string, isActive: boolean) => {
    if (isActive) {
      return 'bg-white/20 text-white border-white/25';
    }
    const lower = badge.toLowerCase();
    if (lower === 'live') {
      return 'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/[0.14] dark:text-emerald-300 dark:border-emerald-400/25';
    }
    if (lower === 'bteb' || lower === '2022') {
      return 'bg-cyan-500/10 text-cyan-700 border-cyan-500/25 dark:bg-cyan-500/[0.12] dark:text-cyan-300 dark:border-cyan-400/25';
    }
    if (lower === 'action' || lower === 'official') {
      return 'bg-amber-500/12 text-amber-700 border-amber-500/25 dark:bg-amber-500/[0.14] dark:text-amber-300 dark:border-amber-400/25';
    }
    return 'bg-purple-500/10 text-purple-700 border-purple-500/25 dark:bg-purple-500/[0.14] dark:text-purple-200 dark:border-purple-400/25';
  };

  const handleTooltipShow = (e: React.MouseEvent<HTMLButtonElement>, item: NavItem) => {
    if (!isCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({
      label: item.label,
      badge: item.badge,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  };

  return (
    <>
      <aside
        className={`hidden md:flex sticky top-[82px] ml-3 my-3 h-[calc(100vh-96px)] shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/84 shadow-[0_18px_44px_-20px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-white/[0.09] dark:bg-[#0D1528]/88 dark:shadow-[0_24px_56px_-18px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.07)] ${
          isCollapsed ? 'w-[74px]' : 'md:w-[208px] lg:w-64 xl:w-[272px]'
        }`}
      >
        {/* Top Luminous Accent Hairline */}
        <div
          className="pointer-events-none h-[2px] w-full shrink-0 opacity-85"
          style={{
            background: 'linear-gradient(90deg, #FF9500 0%, #C026D3 52%, #22D3EE 100%)',
          }}
        />

        {/* Institute Logo & Collapse Header */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-slate-200/70 dark:border-white/[0.07] ${
            isCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sgpi-btn-gradient text-white shadow-[0_8px_20px_-6px_rgba(255,149,0,0.5)]">
              <GraduationCap className="h-5 w-5 text-white" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <h1 className="text-[13.5px] font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] truncate">
                  {isBN ? 'ক্যাম্পাস পোর্টাল' : 'SGPI Portal'}
                </h1>
                <p className="text-[10.5px] font-medium text-slate-500 dark:text-[#94A3B8] truncate">
                  {isBN ? 'শরীয়তপুর পলিটেকনিক' : 'Shariatpur Polytechnic'}
                </p>
              </div>
            )}
          </div>

          {!isCollapsed && (
            <button
              type="button"
              onClick={() => {
                setIsCollapsed(true);
                setHoveredTooltip(null);
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-100/70 text-slate-500 transition-all hover:border-orange-400/40 hover:text-[#FF9500] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-400 dark:hover:text-[#F8FAFC] cursor-pointer"
              title={isBN ? 'সাইডবার সংকুচিত করুন' : 'Collapse sidebar'}
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed */}
        {isCollapsed && (
          <div className="flex justify-center pt-2.5 pb-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsCollapsed(false);
                setHoveredTooltip(null);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-100/70 text-slate-500 transition-all hover:border-orange-400/45 hover:text-[#FF9500] dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-slate-400 dark:hover:text-[#F8FAFC] cursor-pointer"
              title={isBN ? 'সাইডবার বড় করুন' : 'Expand sidebar'}
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Workspace Info Card */}
        {!isCollapsed && (
          <div className="mx-3 mt-3.5 mb-2 shrink-0 rounded-xl border border-slate-200/75 bg-slate-50/90 px-3 py-2.5 dark:border-white/[0.07] dark:bg-[#070B16]/68 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-[#94A3B8]">
                {isBN ? 'সক্রিয় প্যানেল' : 'Workspace'}
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
            </div>
            <div className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] truncate">
              {getWorkspaceTitle()}
            </div>
          </div>
        )}

        {/* Navigation Section Caption */}
        {!isCollapsed && (
          <div className="px-4 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400/90 dark:text-slate-500 shrink-0">
            {isBN ? 'নেভিগেশন' : 'Navigation'}
          </div>
        )}

        {/* Navigation List */}
        <nav
          className={`flex-1 space-y-1 overflow-y-auto py-1.5 ${
            isCollapsed ? 'px-2' : 'px-2.5'
          }`}
          onScroll={() => setHoveredTooltip(null)}
        >
          {currentNav.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                onMouseEnter={e => handleTooltipShow(e, item)}
                onMouseLeave={() => setHoveredTooltip(null)}
                onFocus={e =>
                  isCollapsed &&
                  setHoveredTooltip({
                    label: item.label,
                    badge: item.badge,
                    top: e.currentTarget.getBoundingClientRect().top + e.currentTarget.getBoundingClientRect().height / 2,
                    left: e.currentTarget.getBoundingClientRect().right + 12,
                  })
                }
                onBlur={() => setHoveredTooltip(null)}
                className={`group relative flex w-full items-center rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                } ${
                  isActive
                    ? 'sgpi-btn-gradient font-semibold text-white'
                    : 'font-medium text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:bg-white/[0.06] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {/* Animated Active Left Indicator Bar */}
                {isActive && !isCollapsed && (
                  <span className="absolute -left-2.5 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-[#FF9500] via-[#A855F7] to-[#22D3EE] shadow-[0_0_10px_rgba(255,149,0,0.8)]" />
                )}

                <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                      isActive
                        ? 'text-white scale-105'
                        : 'text-slate-400 dark:text-slate-500 group-hover:scale-110 group-hover:text-[#FF9500] dark:group-hover:text-[#FF9500]'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!isCollapsed && item.badge && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide shrink-0 ml-1.5 ${getBadgeStyle(
                      item.badge,
                      isActive
                    )}`}
                  >
                    {item.badge.toLowerCase() === 'live' && !isActive && (
                      <span className="h-1 w-1 rounded-full bg-emerald-400 animate-pulse" />
                    )}
                    {item.badge}
                  </span>
                )}

                {/* Tiny badge dot in collapsed mode */}
                {isCollapsed && item.badge && (
                  <span
                    className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                      isActive ? 'bg-white' : 'bg-[#FF9500] shadow-[0_0_6px_rgba(255,149,0,0.9)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div
          className={`shrink-0 border-t border-slate-200/75 dark:border-white/[0.07] space-y-2 ${
            isCollapsed ? 'p-2' : 'p-3'
          }`}
        >
          <SidebarLogoutButton collapsed={isCollapsed} />
          {!isCollapsed && (
            <div className="rounded-lg border border-slate-200/70 bg-slate-50/75 px-2.5 py-1.5 text-center text-[10.5px] font-medium text-slate-500 dark:border-white/[0.05] dark:bg-white/[0.03] dark:text-[#94A3B8]">
              {role === 'STUDENT' && currentStudent?.session
                ? isBN
                  ? `শিক্ষাবর্ষ: ${currentStudent.session}`
                  : `Session: ${currentStudent.session}`
                : isBN
                ? `শিক্ষাবর্ষ ${systemSettings.academicYear || '2026'}`
                : `Academic Session ${systemSettings.academicYear || '2026'}`}
            </div>
          )}
        </div>
      </aside>

      {/* Floating Glass Tooltip for Collapsed Sidebar (never clipped by overflow-y-auto) */}
      {isCollapsed && hoveredTooltip && (
        <div
          className="edu-tooltip-in pointer-events-none fixed z-50 flex items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200/85 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.28)] backdrop-blur-xl dark:border-white/[0.12] dark:bg-[#0B1222]/96 dark:text-[#F8FAFC] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.88)]"
          style={{
            top: hoveredTooltip.top,
            left: hoveredTooltip.left,
          }}
        >
          <span>{hoveredTooltip.label}</span>
          {hoveredTooltip.badge && (
            <span className="rounded-md bg-purple-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-600 dark:text-[#A855F7]">
              {hoveredTooltip.badge}
            </span>
          )}
        </div>
      )}
    </>
  );
};
