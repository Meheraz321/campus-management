import React, { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Clock,
  Users,
  Bell,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import { getTodayWeekdayName } from '../../utils/academicUtils';

export const TeacherDashboard: React.FC = () => {
  const {
    currentTeacher,
    routines,
    submissions,
    notices,
    teacherAssignments,
    fetchTeacherAllocations,
    openAttendanceForClass,
    setActiveTab,
    language,
  } = useApp();

  const isBN = language === 'BN';
  const fetchAllocationsRef = useRef(fetchTeacherAllocations);
  fetchAllocationsRef.current = fetchTeacherAllocations;

  useEffect(() => {
    fetchAllocationsRef.current().catch(() => {});
  }, []);

  const myAssignedClasses = useMemo(() => {
    const ids = new Set(
      [currentTeacher.id, currentTeacher.userId].filter(Boolean).map((v) => String(v).trim())
    );
    const email = String(currentTeacher.email || '').trim().toLowerCase();
    return (teacherAssignments || []).filter(
      (a) =>
        ids.has(String(a.teacherId || '').trim()) ||
        (email && String(a.teacherEmail || '').trim().toLowerCase() === email)
    );
  }, [teacherAssignments, currentTeacher.id, currentTeacher.userId, currentTeacher.email]);

  const todayName = getTodayWeekdayName();
  const pendingSubmissions = submissions.filter((s) => s.status === 'SUBMITTED').length;
  const todaysClasses = (routines || []).filter((r) => r.day === todayName);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="edu-hero-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-xl">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 backdrop-blur-md">
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
              {isBN ? 'শিক্ষক ও ফ্যাকাল্টি মেম্বার পোর্টাল' : 'Faculty Member Portal'}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {isBN ? `স্বাগতম, ${currentTeacher.name}` : `Welcome, ${currentTeacher.name}`}
            </h1>
            <p className="mt-1 text-xs text-emerald-200/90 sm:text-sm">
              {currentTeacher.designation} • {currentTeacher.department}.{' '}
              {isBN
                ? `আপনার ${myAssignedClasses.length}টি বরাদ্দকৃত ক্লাস এবং ${pendingSubmissions}টি মূল্যায়নের অপেক্ষায় থাকা অ্যাসাইনমেন্ট আছে।`
                : `You have ${myAssignedClasses.length} assigned class(es) and ${pendingSubmissions} pending assignment submission(s).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('attendance_teacher')}
              className="flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 shadow-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {isBN ? 'তারিখভিত্তিক হাজিরা' : 'Date-wise Attendance'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('class_allocations')}
              className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/20 transition-colors cursor-pointer"
            >
              <ClipboardCheck className="h-4 w-4 text-cyan-300" />
              {isBN ? 'ক্লাস বণ্টন' : 'Class Allocation'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('assignments_teacher')}
              className="sgpi-btn-gradient flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              {isBN
                ? `অ্যাসাইনমেন্ট (${pendingSubmissions})`
                : `Assignments (${pendingSubmissions})`}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="edu-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div
          onClick={() => setActiveTab('class_allocations')}
          className="edu-card-hover cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'বরাদ্দকৃত ক্লাস' : 'Assigned Classes'}
            </span>
            <ClipboardCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {myAssignedClasses.length}
          </div>
          <div className="mt-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
            {isBN ? 'ক্লাস বণ্টন পরিচালনা করুন →' : 'Manage allocations →'}
          </div>
        </div>

        <div
          onClick={() => setActiveTab('attendance_teacher')}
          className="edu-card-hover cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:border-emerald-400/60 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'আজকের রুটিন ক্লাস' : "Today's Classes"}
            </span>
            <Clock className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {todaysClasses.length} {isBN ? 'টি' : 'Sessions'}
          </div>
          <div className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            {isBN ? 'হাজিরা রেজিস্টার খুলুন →' : 'Open attendance register →'}
          </div>
        </div>

        <div
          onClick={() => setActiveTab('assignments_teacher')}
          className="edu-card-hover cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:border-amber-400/60 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'জমাকৃত অ্যাসাইনমেন্ট' : 'Pending Submissions'}
            </span>
            <FileText className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {pendingSubmissions}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {isBN ? 'নম্বর ও ফিডব্যাক প্রয়োজন' : 'Needs grading and feedback'}
          </div>
        </div>

        <div className="edu-card-hover rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'অফিস কনসালটেশন সময়' : 'Office Hours'}
            </span>
            <Users className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
            {currentTeacher.officeHours}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{currentTeacher.officeRoom}</div>
        </div>
      </div>

      {/* Assigned Classes & Notices */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Assigned Classes (from Class Allocations) */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN ? 'আমার বরাদ্দকৃত ক্লাসসমূহ' : 'My Assigned Classes'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBN
                  ? 'ক্লাস বণ্টন থেকে এক ক্লিকে হাজিরা রেজিস্টার খুলুন'
                  : 'One click jumps directly to date-wise attendance'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('class_allocations')}
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
            >
              {isBN ? 'সব পরিচালনা করুন' : 'Manage All'}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {myAssignedClasses.length === 0 ? (
              <div className="py-8 text-center">
                <ClipboardCheck className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-500">
                  {isBN
                    ? 'এখনো কোনো ক্লাস বরাদ্দ করা হয়নি।'
                    : 'No classes allocated to you yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('class_allocations')}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <span>{isBN ? 'ক্লাস বরাদ্দ করুন' : 'Add Class Allocation'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              myAssignedClasses.slice(0, 6).map((cls) => (
                <div
                  key={cls.id}
                  className="flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {cls.departmentCode}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {cls.semester}
                      </span>
                      {cls.section && cls.section !== 'ALL' && (
                        <span className="text-[10.5px] font-semibold text-slate-400">
                          • {isBN ? 'গ্রুপ' : 'Grp'} {cls.section}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-white">
                      {cls.subjectCode ? `${cls.subjectCode}: ` : ''}
                      {isBN && cls.subjectNameBn ? cls.subjectNameBn : cls.subjectName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openAttendanceForClass({
                        allocationId: cls.id,
                        department: cls.departmentCode || cls.department,
                        semester: cls.semester,
                        subjectCode: cls.subjectCode,
                        subjectName: isBN && cls.subjectNameBn ? cls.subjectNameBn : cls.subjectName,
                        section: cls.section || 'ALL',
                        shift: cls.shift || 'ALL',
                      })
                    }
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isBN ? 'হাজিরা নিন' : 'Take Attendance'}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Notices */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN ? 'ক্যাম্পাস নোটিশবোর্ড' : 'Campus Notices'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBN ? 'অফিসিয়াল সার্কুলার ও নোটিশ' : 'Official faculty circulars'}
              </p>
            </div>
            <Bell className="h-4 w-4 text-emerald-500" />
          </div>

          <div className="mt-4 space-y-3">
            {notices.slice(0, 4).map((n) => (
              <div
                key={n.id}
                className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {n.title}
                  </span>
                  <span className="shrink-0 text-[10px] text-slate-400">{n.publishDate}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                  {n.content}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
