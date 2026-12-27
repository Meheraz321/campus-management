import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/common/Header';
import { Sidebar } from './components/common/Sidebar';
import { MobileNav } from './components/common/MobileNav';
import { GlobalSearchModal } from './components/common/GlobalSearchModal';
import { NotificationDrawer } from './components/common/NotificationDrawer';
import { QRCodeModal } from './components/common/QRCodeModal';
import { AuthScreen } from './components/auth/AuthScreen';
import {
  hideNativeSplashScreen,
  registerAndroidBackButton,
  syncNativeStatusBar,
} from './lib/nativeAndroid';

// Admin Views
import { AdminDashboard } from './components/admin/AdminDashboard';
import { StudentManagement } from './components/admin/StudentManagement';
import { TeacherManagement } from './components/admin/TeacherManagement';
import { AcademicManagement } from './components/admin/AcademicManagement';
import { NoticeEventManagement } from './components/admin/NoticeEventManagement';
import { LeaveApprovals } from './components/admin/LeaveApprovals';
import { FeeManagement } from './components/admin/FeeManagement';
import { PushNotificationSender } from './components/admin/PushNotificationSender';
import { SystemSettingsLogs } from './components/admin/SystemSettingsLogs';
import { RegisteredUsersView } from './components/admin/RegisteredUsersView';
import { UserProfileView } from './components/common/UserProfileView';
import { Shield } from 'lucide-react';

// Principal Views
import { PrincipalDashboard } from './components/principal/PrincipalDashboard';

// Teacher Views
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { AttendanceMarker } from './components/teacher/AttendanceMarker';
import { TeacherClassAllocation } from './components/teacher/TeacherClassAllocation';
import { AssignmentManager } from './components/teacher/AssignmentManager';
import { StudyMaterialUploader } from './components/teacher/StudyMaterialUploader';
import { ResultPublisher } from './components/teacher/ResultPublisher';

// Student Views
import { StudentDashboard } from './components/student/StudentDashboard';
import { StudentAttendance } from './components/student/StudentAttendance';
import { StudentRoutineExams } from './components/student/StudentRoutineExams';
import { StudentAssignments } from './components/student/StudentAssignments';
import { StudentResults } from './components/student/StudentResults';
import { StudentFees } from './components/student/StudentFees';
import { StudentLeaveApp } from './components/student/StudentLeaveApp';

// Shared Views
import { ChatModule } from './components/common/ChatModule';
import { CampusInfoModule } from './components/common/CampusInfoModule';
import { PublicFacultyDirectory } from './components/common/PublicFacultyDirectory';
import { BtebSyllabusView } from './components/common/BtebSyllabusView';
import { BtebNoticeBoard } from './components/common/BtebNoticeBoard';

// Department Head (HOD) Views
import { DepartmentHeadDashboard } from './components/hod/DepartmentHeadDashboard';

const AmbientBackdrop: React.FC = () => (
  <div
    aria-hidden="true"
    className="ambient-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden"
  >
    <div
      className="ambient-orb-a absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full blur-[110px] opacity-30 dark:opacity-100"
      style={{
        background: 'radial-gradient(circle, rgba(255, 149, 0, 0.16) 0%, transparent 70%)',
      }}
    />
    <div
      className="ambient-orb-b absolute top-12 -right-28 h-[480px] w-[480px] rounded-full blur-[120px] opacity-25 dark:opacity-100"
      style={{
        background: 'radial-gradient(circle, rgba(147, 51, 234, 0.20) 0%, transparent 70%)',
      }}
    />
    <div
      className="ambient-orb-c absolute -bottom-36 left-1/3 h-[440px] w-[440px] rounded-full blur-[120px] opacity-20 dark:opacity-100"
      style={{
        background: 'radial-gradient(circle, rgba(34, 211, 238, 0.11) 0%, transparent 72%)',
      }}
    />
  </div>
);

const PointerTiltController: React.FC = () => {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduceMotion) return;

    let activeEl: HTMLElement | null = null;
    let rafId = 0;

    const resetEl = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.removeProperty('--tilt-x');
      el.style.removeProperty('--tilt-y');
    };

    const handleMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('.edu-card-hover, .glass-card-premium') as HTMLElement | null;
      if (activeEl && activeEl !== target) {
        resetEl(activeEl);
      }
      activeEl = target;
      if (!target) return;

      const x = e.clientX;
      const y = e.clientY;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = target.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return;
        const px = (x - rect.left) / rect.width - 0.5;
        const py = (y - rect.top) / rect.height - 0.5;
        const rotateY = (px * 4.4).toFixed(2);
        const rotateX = (-py * 4.4).toFixed(2);
        target.style.setProperty('--tilt-x', `${rotateX}deg`);
        target.style.setProperty('--tilt-y', `${rotateY}deg`);
      });
    };

    const handleLeave = () => {
      if (rafId) cancelAnimationFrame(rafId);
      resetEl(activeEl);
      activeEl = null;
    };

    document.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resetEl(activeEl);
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
    };
  }, []);

  return null;
};

const NativeAndroidController: React.FC = () => {
  const {
    theme,
    isAuthenticated,
    activeTab,
    setActiveTab,
    isSearchOpen,
    setIsSearchOpen,
    isNotifOpen,
    setIsNotifOpen,
    isQRModalOpen,
    setIsQRModalOpen,
  } = useApp();

  useEffect(() => {
    hideNativeSplashScreen();
  }, []);

  useEffect(() => {
    syncNativeStatusBar(theme === 'dark' ? 'dark' : 'light');
  }, [theme]);

  useEffect(() => {
    const DEFAULT_TITLE = 'SGPI Portal – Shariatpur Government Polytechnic Institute';
    if (!isAuthenticated) {
      document.title = DEFAULT_TITLE;
      return;
    }
    const TAB_TITLES: Record<string, string> = {
      notices: 'Notices & Events',
      notices_admin: 'Notices & Events',
      bteb_notices: 'BTEB Live Notice Board',
      results: 'Exam & Result Suite',
      results_student: 'My Results',
      online_results: 'Online Result Check',
      class_allocations: 'Teacher Class Allocation',
      attendance_admin: 'Date-wise Attendance',
      attendance_teacher: 'Date-wise Attendance',
      attendance_student: 'My Attendance',
      faculty_directory: 'Faculty Directory',
      syllabus_bteb: 'BTEB Syllabus & Subjects',
      profile: 'Profile',
    };
    const section = TAB_TITLES[activeTab];
    document.title = section ? `${section} – SGPI Portal` : DEFAULT_TITLE;
  }, [isAuthenticated, activeTab]);

  useEffect(() => {
    const cleanup = registerAndroidBackButton(() => {
      if (isSearchOpen) {
        setIsSearchOpen(false);
        return true;
      }
      if (isNotifOpen) {
        setIsNotifOpen(false);
        return true;
      }
      if (isQRModalOpen) {
        setIsQRModalOpen(false);
        return true;
      }
      if (isAuthenticated && activeTab && !activeTab.startsWith('dashboard')) {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });
    return cleanup;
  }, [
    isAuthenticated,
    activeTab,
    setActiveTab,
    isSearchOpen,
    setIsSearchOpen,
    isNotifOpen,
    setIsNotifOpen,
    isQRModalOpen,
    setIsQRModalOpen,
  ]);

  return null;
};

const MainLayout: React.FC = () => {
  const { isAuthenticated, isAuthChecking, role, activeTab, setActiveTab, language } = useApp();
  const isBN = language === 'BN';

  if (isAuthChecking) {
    return (
      <div className="min-h-screen w-full academic-canvas flex flex-col items-center justify-center gap-3.5 text-slate-600 dark:text-slate-300">
        <NativeAndroidController />
        <div className="h-9 w-9 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
        <p className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
          সেশন যাচাই করা হচ্ছে...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <NativeAndroidController />
        <AuthScreen />
      </>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      // General Dashboard Fallback
      case 'dashboard':
        if (role === 'ADMIN') return <AdminDashboard />;
        if (role === 'PRINCIPAL') return <PrincipalDashboard />;
        if (role === 'HOD') return <DepartmentHeadDashboard initialSubTab="overview" />;
        if (role === 'TEACHER') return <TeacherDashboard />;
        return <StudentDashboard />;

      // Principal Executive Views
      case 'dashboard_principal':
      case 'principal_dashboard':
      case 'approvals_principal':
      case 'circulars_principal':
      case 'speech_principal':
      case 'profile_principal':
        return <PrincipalDashboard />;

      // Department Head (HOD) Views
      case 'dashboard_hod':
        return <DepartmentHeadDashboard initialSubTab="overview" />;
      case 'faculty_hod':
        return <DepartmentHeadDashboard initialSubTab="faculty" />;
      case 'students_hod':
        return <DepartmentHeadDashboard initialSubTab="students" />;
      case 'routine_hod':
        return <DepartmentHeadDashboard initialSubTab="routine" />;
      case 'leaves_hod':
        return <DepartmentHeadDashboard initialSubTab="leaves" />;
      case 'notices_hod':
        return <DepartmentHeadDashboard initialSubTab="notices" />;
      case 'results_hod':
        return <DepartmentHeadDashboard initialSubTab="overview" />;

      // Admin Views
      case 'dashboard_admin':
        return <AdminDashboard />;
      case 'registered_users_db':
      case 'users_db':
        if (role !== 'ADMIN' && role !== 'PRINCIPAL' && role !== 'HOD') {
          return (
            <div className="mx-auto max-w-xl p-8 text-center space-y-4 rounded-3xl border border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20 my-12 shadow-xl">
              <Shield className="h-12 w-12 text-rose-500 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Admin Access Only</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                The Registered Users Database & Excel/PDF Export tools are restricted to Admin, Principal, and HOD roles.
              </p>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition shadow-lg shadow-indigo-600/30"
              >
                Return to Workspace Dashboard
              </button>
            </div>
          );
        }
        return <RegisteredUsersView />;
      case 'students':
      case 'students_admin':
        return <StudentManagement />;
      case 'teachers':
      case 'teachers_admin':
        return <TeacherManagement />;
      case 'academic':
      case 'academics_admin':
        return <AcademicManagement />;
      case 'attendance_admin':
        return role === 'STUDENT' ? <StudentAttendance /> : <AttendanceMarker />;
      case 'class_allocations':
      case 'class_allocation':
      case 'teacher_assignments':
        if (role === 'STUDENT') {
          return (
            <div className="mx-auto max-w-xl p-8 text-center space-y-4 rounded-3xl border border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20 my-12 shadow-xl">
              <Shield className="h-12 w-12 text-rose-500 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Faculty & Admin Access Only</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Teacher Class Allocation is available to Admin, Principal, HOD, and Teacher accounts.
              </p>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition shadow-lg shadow-indigo-600/30"
              >
                Return to Dashboard
              </button>
            </div>
          );
        }
        return <TeacherClassAllocation />;
      case 'notices':
      case 'notices_admin':
        return <NoticeEventManagement />;
      case 'leaves_admin':
        return <LeaveApprovals />;
      case 'fees_admin':
        return <FeeManagement />;
      case 'push_notif':
      case 'push_notifications':
        return <PushNotificationSender />;
      case 'settings':
      case 'logs_admin':
        return <SystemSettingsLogs />;

      // Teacher Views
      case 'dashboard_teacher':
        return <TeacherDashboard />;
      case 'attendance_teacher':
        return role === 'STUDENT' ? <StudentAttendance /> : <AttendanceMarker />;
      case 'assignments_teacher':
        return <AssignmentManager />;
      case 'materials_teacher':
      case 'materials_student':
        return <StudyMaterialUploader />;
      case 'routine_teacher':
        return <AcademicManagement />;
      case 'results_teacher':
        return <ResultPublisher />;
      case 'profile':
      case 'my_profile':
      case 'profile_teacher':
        return <UserProfileView />;

      // Student Views
      case 'dashboard_student':
        return <StudentDashboard />;
      case 'attendance_student':
        return <StudentAttendance />;
      case 'routine_student':
        return <StudentRoutineExams />;
      case 'assignments_student':
        return <StudentAssignments />;
      case 'results_student':
        return <StudentResults />;
      case 'fees_student':
        return <StudentFees />;
      case 'leaves_student':
      case 'leave_student':
        return <StudentLeaveApp />;

      // Shared Views
      case 'bteb_notices':
        return <BtebNoticeBoard />;
      case 'syllabus_bteb':
      case 'syllabus_student':
        return <BtebSyllabusView />;
      case 'chat':
        return <ChatModule />;
      case 'directory':
      case 'faculty_directory':
        return <PublicFacultyDirectory />;
      case 'campus_info':
        return <CampusInfoModule />;

      default:
        if (role === 'ADMIN') return <AdminDashboard />;
        if (role === 'PRINCIPAL') return <PrincipalDashboard />;
        if (role === 'HOD') return <DepartmentHeadDashboard initialSubTab="overview" />;
        if (role === 'TEACHER') return <TeacherDashboard />;
        return <StudentDashboard />;
    }
  };

  return (
    <div className="relative min-h-screen academic-canvas font-sans text-slate-900 transition-colors duration-200 dark:text-slate-100 pb-safe-nav md:pb-0">
      <NativeAndroidController />
      <AmbientBackdrop />
      <PointerTiltController />
      <Header />
      <div className="flex min-w-0">
        <Sidebar />
        <main className="flex-1 p-3 sm:p-5 md:p-6 lg:p-8 max-w-7xl 2xl:max-w-[1440px] mx-auto w-full min-w-0 flex flex-col">
          <div key={activeTab} className="edu-enter flex-1 min-w-0">
            {renderContent()}
          </div>

          <footer className="mt-10 pt-5 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {isBN
                ? '© ২০২৬ শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট · সমন্বিত শিক্ষা ব্যবস্থাপনা'
                : '© 2026 Shariatpur Government Polytechnic Institute · Integrated Academic Portal'}
            </span>
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 dark:border-white/[0.12] bg-orange-500/10 dark:bg-[rgba(20,30,52,0.75)] px-4 py-1.5 text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-[#F8FAFC] shadow-sm backdrop-blur-md">
              <span className="text-slate-500 dark:text-[#94A3B8]">
                {isBN ? 'তৈরি ও ডেভেলপ করেছেন:' : 'Created & Developed by'}
              </span>
              <span className="font-extrabold tracking-wide sgpi-text-gradient">
                MD. Mehedi Hasan
              </span>
            </div>
          </footer>
        </main>
      </div>
      <MobileNav />
      <GlobalSearchModal />
      <NotificationDrawer />
      <QRCodeModal />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}