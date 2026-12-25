import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { UserAvatar } from './UserAvatar';
import {
  Search,
  Bell,
  Sun,
  Moon,
  QrCode,
  Shield,
  GraduationCap,
  UserCheck,
  Award,
  ChevronDown,
  LogOut,
  BookOpen,
  Palette,
  User
} from 'lucide-react';
import { ThemeSelectorModal } from './ThemeSelectorModal';

export const Header: React.FC = () => {
  const {
    role,
    logout,
    theme,
    toggleTheme,
    language,
    setLanguage,
    notifications,
    setIsNotifOpen,
    setIsSearchOpen,
    setIsQRModalOpen,
    setActiveTab,
    currentStudent,
    currentTeacher,
    principalUser,
    adminUser,
    hodUser
  } = useApp();

  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const unreadCount = (notifications || []).filter(n => !n.read).length;
  const isBN = language === 'BN';

  const getRoleUser = () => {
    if (role === 'ADMIN') return adminUser;
    if (role === 'PRINCIPAL') return principalUser;
    if (role === 'HOD') return hodUser;
    if (role === 'TEACHER') return currentTeacher;
    return currentStudent;
  };

  const currentUser = getRoleUser();

  const getRoleDisplay = () => {
    if (role === 'ADMIN') return isBN ? 'মাস্টার অ্যাডমিন' : 'Master Admin';
    if (role === 'PRINCIPAL') return isBN ? 'অধ্যক্ষ (Principal)' : 'Principal';
    if (role === 'HOD') return isBN ? 'বিভাগীয় প্রধান' : 'Head of Dept';
    if (role === 'TEACHER') return isBN ? 'শিক্ষক' : 'Teacher';
    return isBN ? 'শিক্ষার্থী' : 'Student';
  };

  const getRoleAccentClasses = () => {
    if (role === 'ADMIN') return 'text-rose-600 dark:text-rose-300 border-rose-500/20 bg-rose-500/[0.08]';
    if (role === 'PRINCIPAL') return 'text-amber-700 dark:text-amber-300 border-amber-500/25 bg-amber-500/[0.09]';
    if (role === 'HOD') return 'text-purple-700 dark:text-purple-300 border-purple-500/25 bg-purple-500/[0.09]';
    if (role === 'TEACHER') return 'text-emerald-700 dark:text-emerald-300 border-emerald-500/25 bg-emerald-500/[0.09]';
    return 'text-cyan-700 dark:text-cyan-300 border-cyan-500/25 bg-cyan-500/[0.08]';
  };

  return (
    <div className="sticky top-0 z-30 w-full px-2.5 pt-safe-header sm:px-4 sm:pt-3">
      <header className="relative flex h-14 sm:h-[60px] w-full items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/82 px-3 sm:px-4 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl transition-all duration-200 dark:border-white/[0.09] dark:bg-[#0B1222]/82 dark:shadow-[0_20px_50px_-18px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]">
        {/* Subtle bottom orange-purple-cyan luminous hairline */}
        <div
          className="pointer-events-none absolute inset-x-6 bottom-0 h-px opacity-55 dark:opacity-70"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,149,0,0.55) 28%, rgba(168,85,247,0.65) 55%, rgba(34,211,238,0.45) 80%, transparent 100%)',
          }}
        />

        {/* Left: Global Search & Quick Shortcuts */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {/* Global Search Trigger */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="group flex items-center gap-2 sm:gap-2.5 rounded-xl border border-slate-200/85 bg-slate-100/75 px-2.5 sm:px-3 py-1.5 text-xs text-slate-500 transition-all duration-200 hover:border-orange-400/50 hover:bg-white hover:shadow-[0_0_20px_-8px_rgba(255,149,0,0.35)] dark:border-white/[0.09] dark:bg-[#070B16]/72 dark:text-[#94A3B8] dark:hover:border-orange-400/45 dark:hover:bg-[#0D1528]/90 dark:hover:text-[#F8FAFC] sm:w-56 md:w-60 lg:w-80 cursor-pointer shrink-0"
            aria-label={isBN ? 'অনুসন্ধান' : 'Search'}
          >
            <Search className="h-4 w-4 shrink-0 text-slate-400 transition-colors duration-200 group-hover:text-[#FF9500]" />
            <span className="hidden sm:inline truncate whitespace-nowrap">
              {isBN ? 'শিক্ষক, অ্যাসাইনমেন্ট, নোটিশ খুঁজুন...' : 'Search teachers, assignments, notices...'}
            </span>
            <span className="hidden min-[430px]:inline sm:hidden whitespace-nowrap">{isBN ? 'অনুসন্ধান...' : 'Search...'}</span>
            <kbd className="ml-auto hidden shrink-0 rounded-md border border-slate-300/80 bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 shadow-xs dark:border-white/[0.10] dark:bg-white/[0.05] dark:text-slate-400 sm:inline-block font-mono">
              ⌘K
            </kbd>
          </button>

          {/* Role Indicator Chip */}
          <div
            className={`hidden xl:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 backdrop-blur-md ${getRoleAccentClasses()}`}
          >
            {role === 'ADMIN' && <Shield className="h-3.5 w-3.5" />}
            {role === 'PRINCIPAL' && <Award className="h-3.5 w-3.5" />}
            {role === 'HOD' && <Award className="h-3.5 w-3.5" />}
            {role === 'TEACHER' && <UserCheck className="h-3.5 w-3.5" />}
            {role === 'STUDENT' && <GraduationCap className="h-3.5 w-3.5" />}
            <span>{getRoleDisplay()}</span>
          </div>

          {/* Study Portal Quick Shortcut */}
          <button
            type="button"
            onClick={() => setActiveTab(role === 'STUDENT' ? 'materials_student' : 'materials_teacher')}
            className="group hidden md:inline-flex items-center gap-1.5 rounded-xl border border-purple-500/20 bg-purple-500/[0.08] px-3 py-1.5 text-xs font-semibold text-purple-700 transition-all duration-200 hover:-translate-y-px hover:border-purple-400/45 hover:bg-purple-500/[0.14] hover:shadow-[0_8px_20px_-10px_rgba(147,51,234,0.45)] dark:border-purple-400/25 dark:bg-purple-500/[0.12] dark:text-purple-200 dark:hover:bg-purple-500/[0.20] cursor-pointer whitespace-nowrap shrink-0"
            title={isBN ? 'স্টাডি পোর্টাল ও ই-রিসোর্স হাব ওপেন করুন' : 'Open Digital Study Portal'}
          >
            <BookOpen className="h-3.5 w-3.5 text-purple-600 transition-transform duration-200 group-hover:scale-110 dark:text-[#A855F7]" />
            <span>{isBN ? 'স্টাডি পোর্টাল' : 'Study Portal'}</span>
          </button>
        </div>

        {/* Right: Controls, Notifications, Profile Dropdown & Logout */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Student Digital QR ID Shortcut */}
          {role === 'STUDENT' && (
            <button
              onClick={() => setIsQRModalOpen(true)}
              className="group flex h-8 w-8 sm:h-auto sm:w-auto items-center justify-center sm:gap-1.5 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.08] sm:px-2.5 sm:py-1.5 text-xs font-semibold text-cyan-700 transition-all duration-200 hover:-translate-y-px hover:border-cyan-400/50 hover:bg-cyan-500/[0.16] hover:shadow-[0_8px_20px_-10px_rgba(34,211,238,0.45)] dark:border-cyan-400/25 dark:bg-cyan-500/[0.10] dark:text-cyan-200 cursor-pointer"
              title={isBN ? 'ডিজিটাল আইডি কার্ড দেখুন' : 'View Digital Student ID Card'}
            >
              <QrCode className="h-4 w-4 text-cyan-600 transition-transform duration-200 group-hover:scale-110 dark:text-[#22D3EE]" />
              <span className="hidden lg:inline">{isBN ? 'আইডি কার্ড' : 'ID Card'}</span>
            </button>
          )}

          {/* Bangla / English Segmented Glass Switcher */}
          <div className="flex items-center rounded-xl border border-slate-200/85 bg-slate-100/80 p-0.5 backdrop-blur-md dark:border-white/[0.09] dark:bg-[#070B16]/70">
            <button
              type="button"
              onClick={() => setLanguage('BN')}
              className={`px-1.5 sm:px-2.5 py-1 rounded-lg text-[10.5px] sm:text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                language === 'BN'
                  ? 'sgpi-btn-gradient text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
              title={language === 'BN' ? 'বাংলা ভাষায় রূপান্তর করুন' : 'Switch to Bangla'}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLanguage('EN')}
              className={`px-1.5 sm:px-2.5 py-1 rounded-lg text-[10.5px] sm:text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                language === 'EN'
                  ? 'sgpi-btn-gradient text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
              title="Switch to English"
            >
              English
            </button>
          </div>

          {/* Dark / Light Theme Quick Toggle */}
          <button
            onClick={toggleTheme}
            className="group flex h-8 w-8 sm:h-8.5 sm:w-8.5 items-center justify-center rounded-xl border border-slate-200/85 bg-slate-100/70 text-slate-600 transition-all duration-200 hover:-translate-y-px hover:border-orange-400/50 hover:bg-white dark:border-white/[0.09] dark:bg-white/[0.045] dark:text-[#94A3B8] dark:hover:border-orange-400/45 dark:hover:bg-white/[0.09] dark:hover:text-[#F8FAFC] cursor-pointer"
            title={
              isBN
                ? `কালার মোড: বর্তমানে ${theme === 'light' ? 'লাইট' : 'ডার্ক'} মোডে আছে (ক্লিক করে পরিবর্তন করুন)`
                : `Color mode: currently ${theme}. Click to toggle.`
            }
          >
            {theme === 'light' ? (
              <Sun className="h-4 w-4 text-[#FF9500] transition-transform duration-300 group-hover:rotate-45" />
            ) : (
              <Moon className="h-4 w-4 text-[#A855F7] transition-transform duration-300 group-hover:-rotate-12" />
            )}
          </button>

          {/* Theme & Accent Customizer Modal Trigger (also accessible in Profile Menu on phones) */}
          <button
            onClick={() => setIsThemeModalOpen(true)}
            className="group hidden sm:flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-slate-200/85 bg-slate-100/70 text-slate-600 transition-all duration-200 hover:-translate-y-px hover:border-purple-400/50 hover:bg-white dark:border-white/[0.09] dark:bg-white/[0.045] dark:text-[#94A3B8] dark:hover:border-purple-400/45 dark:hover:bg-white/[0.09] dark:hover:text-[#F8FAFC] cursor-pointer"
            title={isBN ? 'কালার মোড ও ভাষা কাস্টমাইজ করুন' : 'Customize Color Mode, Accents & Language'}
          >
            <Palette className="h-4 w-4 text-purple-500 transition-transform duration-200 group-hover:scale-110 dark:text-[#A855F7]" />
          </button>

          {/* Notifications Bell */}
          <button
            onClick={() => setIsNotifOpen(true)}
            className="group relative flex h-8 w-8 sm:h-8.5 sm:w-8.5 items-center justify-center rounded-xl border border-slate-200/85 bg-slate-100/70 text-slate-600 transition-all duration-200 hover:-translate-y-px hover:border-cyan-400/50 hover:bg-white dark:border-white/[0.09] dark:bg-white/[0.045] dark:text-[#94A3B8] dark:hover:border-cyan-400/45 dark:hover:bg-white/[0.09] dark:hover:text-[#F8FAFC] cursor-pointer"
            title={isBN ? 'নোটিফিকেশনসমূহ' : 'Notifications'}
          >
            <Bell className="h-4 w-4 origin-top group-hover:animate-[edu-bell-ring_0.5s_ease]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gradient-to-br from-[#FF9500] to-rose-500 px-1 text-[9.5px] font-bold text-white shadow-[0_0_10px_rgba(255,149,0,0.65)] ring-2 ring-white dark:ring-[#0B1222]">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Divider */}
          <div className="hidden sm:block h-6 w-px bg-slate-200/80 dark:bg-white/[0.09] mx-0.5" />

          {/* Profile Avatar & Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen(prev => !prev)}
              className="group flex items-center gap-2 rounded-xl border border-transparent p-1 pr-1.5 sm:pr-2 transition-all duration-200 hover:border-slate-200/80 hover:bg-slate-100/70 dark:hover:border-white/[0.09] dark:hover:bg-white/[0.05] cursor-pointer"
              title={isBN ? 'প্রোফাইল মেনু' : 'Account menu'}
              aria-expanded={isProfileOpen}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#FF9500] via-fuchsia-500 to-[#9333EA] p-[1.5px] shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
                <UserAvatar
                  src={currentUser.avatar}
                  name={currentUser.name}
                  size="sm"
                  className="flex h-full w-full leading-none [&>img]:!h-full [&>img]:!w-full [&>img]:!rounded-[10.5px] [&>img]:!border-0 [&>img]:!bg-white [&>img]:!shadow-none [&>div]:!h-full [&>div]:!w-full [&>div]:!rounded-[10.5px] [&>div]:!border-0 [&>div]:!shadow-none"
                />
              </div>
              <div className="hidden text-left lg:block max-w-[132px]">
                <div className="text-xs font-semibold leading-tight text-slate-800 dark:text-[#F8FAFC] truncate">
                  {currentUser.name}
                </div>
                <div className="text-[10px] font-medium leading-tight text-slate-500 dark:text-[#94A3B8] truncate mt-0.5">
                  {role === 'STUDENT'
                    ? (currentUser as any).rollNumber
                    : (currentUser as any).designation}
                </div>
              </div>
              <ChevronDown
                className={`hidden sm:block h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                  isProfileOpen ? 'rotate-180 text-[#FF9500]' : ''
                }`}
              />
            </button>

            {/* Profile Dropdown Menu */}
            {isProfileOpen && (
              <div className="edu-dropdown-in absolute right-0 top-[calc(100%+10px)] z-50 w-60 overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 p-2 shadow-[0_24px_56px_-18px_rgba(15,23,42,0.28)] backdrop-blur-2xl dark:border-white/[0.11] dark:bg-[#0B1222]/95 dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.09)]">
                <div className="mb-1.5 rounded-xl border border-slate-200/70 bg-slate-50/90 px-3 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.035]">
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                    {currentUser.name}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] truncate">
                    {getRoleDisplay()}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('profile');
                    setIsProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <User className="h-4 w-4 text-[#FF9500]" />
                  <span>{isBN ? 'প্রোফাইল দেখুন ও সম্পাদনা' : 'View & Edit Profile'}</span>
                </button>

                {role === 'STUDENT' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsQRModalOpen(true);
                      setIsProfileOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <QrCode className="h-4 w-4 text-[#22D3EE]" />
                    <span>{isBN ? 'ডিজিটাল আইডি কার্ড' : 'Digital ID Card'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsThemeModalOpen(true);
                    setIsProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <Palette className="h-4 w-4 text-[#A855F7]" />
                  <span>{isBN ? 'থিম ও কালার কাস্টমাইজ' : 'Theme & Accents'}</span>
                </button>

                <div className="my-1.5 h-px bg-slate-200/75 dark:bg-white/[0.07]" />

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    logout();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/[0.12] cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{isBN ? 'লগআউট' : 'Log Out'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Logout Quick Button (also always available inside Profile Dropdown on compact phones) */}
          <button
            onClick={logout}
            className="group hidden min-[400px]:flex h-8 w-8 sm:h-8.5 sm:w-8.5 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-600 transition-all duration-200 hover:-translate-y-px hover:border-rose-500/50 hover:bg-rose-500 hover:text-white hover:shadow-[0_8px_20px_-8px_rgba(239,68,68,0.55)] dark:border-rose-500/25 dark:bg-rose-500/[0.10] dark:text-rose-400 dark:hover:bg-rose-500 dark:hover:text-white cursor-pointer"
            title={isBN ? 'ক্যাম্পাস সিস্টেম থেকে লগআউট' : 'Log Out of Campus System'}
          >
            <LogOut className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
        </div>
      </header>

      {/* Full Theme & Language Modal */}
      <ThemeSelectorModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
      />
    </div>
  );
};
