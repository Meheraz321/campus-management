import React from 'react';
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
  FolderDown,
  Clock,
  Send,
  Database,
  UserCheck,
  Shield,
  Stamp,
  Quote,
  Globe
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

const SidebarLogoutButton: React.FC = () => {
  const { logout, language } = useApp();
  return (
    <button
      onClick={logout}
      className="flex w-full items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-400 dark:hover:bg-rose-900/50 transition-colors"
    >
      <LogOut className="h-4 w-4" />
      <span>{language === 'BN' ? 'লগআউট / প্রস্থান' : 'Log Out / Exit Portal'}</span>
    </button>
  );
};

export const Sidebar: React.FC = () => {
  const { role, activeTab, setActiveTab, language, systemSettings, currentStudent } = useApp();
  const isBN = language === 'BN';

  // Master Admin Navigation (Full Institutional Control)
  const adminNav: NavItem[] = [
    { id: 'dashboard', label: isBN ? 'সিস্টেম সেন্ট্রাল কন্ট্রোল' : 'Master Admin Control', icon: LayoutDashboard },
    { id: 'registered_users_db', label: isBN ? 'ইউজার নিয়ন্ত্রণ ও এক্সপোর্ট' : 'User Control & DB', icon: Database, badge: 'Full Access' },
    { id: 'settings', label: isBN ? 'সিস্টেম ও ক্যাম্পাস সেটিংস' : 'Campus & System Settings', icon: Sliders, badge: 'Config' },
    { id: 'materials_teacher', label: isBN ? 'স্টাডি পোর্টাল রিসোর্স' : 'Study Portal & E-Library', icon: BookOpen, badge: 'E-Study' },
    { id: 'students', label: isBN ? 'শিক্ষার্থী ডাটাবেজ' : 'Student Database', icon: GraduationCap },
    { id: 'teachers', label: isBN ? 'শিক্ষক ও স্টাফ তালিকা' : 'Faculty & Staff', icon: Users, badge: 'Audit' },
    { id: 'academic', label: isBN ? 'বিভাগ ও সেমিস্টার' : 'Depts & Semesters', icon: BookOpen },
    { id: 'syllabus_bteb', label: isBN ? 'বিটিইবি সিলেবাস ও বিষয়' : 'BTEB Syllabus & Subjects', icon: BookOpen, badge: '2022' },
    { id: 'attendance_admin', label: isBN ? 'উপস্থিতি অডিট' : 'Attendance Audit', icon: CheckCircle2 },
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
    { id: 'attendance_teacher', label: isBN ? 'ক্লাস হাজিরা নিন' : 'Mark Class Attendance', icon: CheckCircle2 },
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

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/75 bg-white/90 backdrop-blur-lg transition-colors duration-200 dark:border-slate-800/75 dark:bg-[#0e1426]/90 md:flex">
      {/* Brand Logo Header */}
      <div className="flex h-16 items-center gap-3 border-b border-slate-200/70 px-5 dark:border-slate-800/70">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-600/25 shrink-0">
          <GraduationCap className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {isBN ? 'ক্যাম্পাস পোর্টাল' : 'SGPI Portal'}
          </h1>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {isBN ? 'শরীয়তপুর পলিটেকনিক' : 'Shariatpur Polytechnic'}
          </p>
        </div>
      </div>

      {/* Role Indicator Strip */}
      <div className="mx-4 mt-4 mb-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/50">
        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {isBN ? 'সক্রিয় প্যানেল' : 'Workspace'}
        </div>
        <div className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
          {getWorkspaceTitle()}
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {currentNav.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/25'
                  : 'text-slate-600 hover:bg-slate-100/90 hover:translate-x-0.5 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge && (
                <span className={`text-[10px] font-semibold shrink-0 ml-2 ${
                  isActive
                    ? 'text-white/85'
                    : 'text-indigo-600 dark:text-indigo-400'
                }`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="border-t border-slate-200/80 p-3 space-y-2 dark:border-slate-800">
        <SidebarLogoutButton />
        <div className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
          {role === 'STUDENT' && currentStudent?.session
            ? isBN
              ? `শিক্ষাবর্ষ: ${currentStudent.session}`
              : `Session: ${currentStudent.session}`
            : isBN
            ? `শিক্ষাবর্ষ ${systemSettings.academicYear || '2026'}`
            : `Academic Session ${systemSettings.academicYear || '2026'}`}
        </div>
      </div>
    </aside>
  );
};
