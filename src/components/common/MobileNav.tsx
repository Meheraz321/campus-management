import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  LayoutDashboard,
  Calendar,
  FileText,
  CheckCircle2,
  Menu,
  X,
  MessageSquare,
  Users,
  GraduationCap,
  FileCheck2
} from 'lucide-react';

export const MobileNav: React.FC = () => {
  const { role, activeTab, setActiveTab, language } = useApp();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const isBN = language === 'BN';

  // Bottom main 4 icons based on role (exact original items & order preserved)
  const getBottomNavItems = () => {
    if (role === 'STUDENT') {
      return [
        { id: 'dashboard', label: isBN ? 'হোম' : 'Home', icon: LayoutDashboard },
        { id: 'routine_student', label: isBN ? 'রুটিন' : 'Routine', icon: Calendar },
        { id: 'attendance_student', label: isBN ? 'উপস্থিতি' : 'Attendance', icon: CheckCircle2 },
        { id: 'assignments_student', label: isBN ? 'টাস্ক' : 'Tasks', icon: FileText }
      ];
    } else if (role === 'PRINCIPAL') {
      return [
        { id: 'dashboard', label: isBN ? 'ওভারভিউ' : 'Overview', icon: LayoutDashboard },
        { id: 'approvals_principal', label: isBN ? 'অনুমোদন' : 'Approvals', icon: FileCheck2 },
        { id: 'circulars_principal', label: isBN ? 'সার্কুলার' : 'Circulars', icon: FileText },
        { id: 'notices_admin', label: isBN ? 'নোটিশ' : 'Notices', icon: Calendar }
      ];
    } else if (role === 'HOD') {
      return [
        { id: 'dashboard', label: isBN ? 'ডিপার্টমেন্ট' : 'HOD', icon: LayoutDashboard },
        { id: 'faculty_hod', label: isBN ? 'শিক্ষক' : 'Faculty', icon: Users },
        { id: 'students_hod', label: isBN ? 'শিক্ষার্থী' : 'Students', icon: GraduationCap },
        { id: 'leaves_hod', label: isBN ? 'ছুটি' : 'Leaves', icon: FileCheck2 }
      ];
    } else if (role === 'TEACHER') {
      return [
        { id: 'dashboard', label: isBN ? 'হোম' : 'Home', icon: LayoutDashboard },
        { id: 'attendance_teacher', label: isBN ? 'হাজিরা' : 'Attendance', icon: CheckCircle2 },
        { id: 'assignments_teacher', label: isBN ? 'টাস্ক' : 'Tasks', icon: FileText },
        { id: 'chat', label: isBN ? 'চ্যাট' : 'Chat', icon: MessageSquare }
      ];
    } else {
      return [
        { id: 'dashboard', label: isBN ? 'অ্যাডমিন' : 'Admin', icon: LayoutDashboard },
        { id: 'registered_users_db', label: isBN ? 'ডাটাবেজ' : 'Users DB', icon: Users },
        { id: 'students', label: isBN ? 'শিক্ষার্থী' : 'Students', icon: GraduationCap },
        { id: 'settings', label: isBN ? 'সেটিংস' : 'Settings', icon: FileText }
      ];
    }
  };

  const navItems = getBottomNavItems();

  const fullDrawerNav = [
    { id: 'dashboard', label: isBN ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview' },
    ...(role !== 'STUDENT'
      ? [
          { id: 'class_allocations', label: isBN ? 'শিক্ষক ক্লাস বণ্টন' : 'Class Allocation' },
          {
            id: role === 'TEACHER' ? 'attendance_teacher' : 'attendance_admin',
            label: isBN ? 'তারিখভিত্তিক হাজিরা' : 'Date-wise Attendance',
          },
        ]
      : []),
    { id: 'profile', label: isBN ? 'আমার প্রোফাইল' : 'My Registered Profile' },
    { id: 'directory', label: isBN ? 'ক্যাম্পাস ডিরেক্টরি' : 'Campus Directory' },
    { id: 'chat', label: isBN ? 'চ্যাট ও বার্তা' : 'Chat & Messages' },
    { id: 'campus_info', label: isBN ? 'ক্যাম্পাস ম্যাপ ও সুবিধা' : 'Campus Map & Facilities' },
    { id: 'syllabus_bteb', label: isBN ? 'বিটিইবি সিলেবাস ও বিষয়সমূহ' : 'BTEB Syllabus & Subjects' },
    { id: 'results_student', label: isBN ? 'ফলাফল ও গ্রেডশিট' : 'Results & CGPA' },
    { id: 'fees_student', label: isBN ? 'সেমিস্টার ফি ও ফরম ফিলাপ' : 'Semester Fee & Form Fill-up' },
    { id: 'leaves_student', label: isBN ? 'ছুটির আবেদন' : 'Leave Applications' }
  ];

  return (
    <>
      {/* Floating Glass Mobile Bottom Bar */}
      <div className="fixed bottom-safe-bar left-2 right-2 sm:left-2.5 sm:right-2.5 z-40 flex h-16 items-center justify-around rounded-2xl border border-slate-200/80 bg-white/88 px-1 sm:px-2 shadow-[0_16px_40px_-14px_rgba(15,23,42,0.28)] backdrop-blur-2xl dark:border-white/[0.11] dark:bg-[#0B1222]/90 dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)] md:hidden">
        {navItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 sm:px-2.5 py-1.5 text-[10px] font-semibold transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'text-[#FF9500] dark:text-[#FF9500]'
                  : 'text-slate-500 hover:text-slate-800 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {isActive && (
                <span className="absolute -top-1.5 h-[3px] w-7 rounded-full bg-gradient-to-r from-[#FF9500] to-[#9333EA] shadow-[0_0_10px_rgba(255,149,0,0.75)]" />
              )}
              <Icon className={`h-5 w-5 shrink-0 transition-transform duration-200 ${isActive ? 'scale-110' : ''}`} />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}

        {/* Drawer Menu Button */}
        <button
          onClick={() => setIsDrawerOpen(true)}
          className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 sm:px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 transition-colors hover:text-slate-800 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
        >
          <Menu className="h-5 w-5 shrink-0" />
          <span className="max-w-full truncate">{isBN ? 'আরও' : 'More'}</span>
        </button>
      </div>

      {/* Smooth Slide-in Glass Drawer */}
      {isDrawerOpen && (
        <div className="animate-fade-in fixed inset-0 z-50 flex bg-[#070B16]/75 backdrop-blur-sm md:hidden">
          <div className="edu-drawer-in flex w-4/5 max-w-xs flex-col border-r border-slate-200/80 bg-white/95 p-5 pt-safe-header pb-safe-area shadow-2xl backdrop-blur-2xl dark:border-white/[0.10] dark:bg-[#0B1222]/96">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-4 dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl sgpi-btn-gradient text-white">
                  <GraduationCap className="h-4.5 w-4.5" />
                </div>
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
                  {isBN ? 'ক্যাম্পাস নেভিগেশন' : 'Campus Navigation'}
                </span>
              </div>
              <button
                onClick={() => setIsDrawerOpen(false)}
                className="rounded-xl border border-slate-200/80 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:text-[#94A3B8] dark:hover:bg-white/[0.07] dark:hover:text-white cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {fullDrawerNav.map(item => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsDrawerOpen(false);
                    }}
                    className={`w-full text-left rounded-xl px-3.5 py-2.5 text-xs transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'sgpi-btn-gradient font-semibold text-white'
                        : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-white/[0.06] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex-1" onClick={() => setIsDrawerOpen(false)} />
        </div>
      )}
    </>
  );
};
