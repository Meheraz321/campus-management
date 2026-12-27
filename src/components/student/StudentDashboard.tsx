import React from 'react';
import { useApp } from '../../context/AppContext';
import { UserAvatar } from '../common/UserAvatar';
import {
  GraduationCap,
  Calendar,
  CheckCircle2,
  FileText,
  Award,
  Clock,
  QrCode,
  Bell,
  ArrowRight,
  BookOpen,
  Camera,
  Video
} from 'lucide-react';
import {
  computeAttendancePercentage,
  computeCumulativeCgpa,
  getTodayWeekdayName,
  matchesDepartment,
  matchesSemester,
  matchesStudent
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';

export const StudentDashboard: React.FC = () => {
  const {
    currentStudent,
    routines,
    assignments,
    submissions,
    attendanceRecords,
    results,
    notices,
    materials,
    setActiveTab,
    setIsQRModalOpen,
    language,
    institutionType,
    systemSettings
  } = useApp();

  const isBN = language === 'BN';
  const todayName = getTodayWeekdayName();
  const semesterSubjectCount = getBtebSubjectsFor(
    currentStudent.department,
    currentStudent.semester
  ).length;

  const semesterAssignments = (assignments || []).filter(
    asg =>
      matchesDepartment(asg.department, currentStudent.department) &&
      matchesSemester(asg.semester, currentStudent.semester)
  );
  const pendingAssignmentsCount = semesterAssignments.filter(
    asg => !(submissions || []).some(s => s.assignmentId === asg.id && matchesStudent(s, currentStudent))
  ).length;

  const myAttendanceLogs = (attendanceRecords || []).filter(rec => {
    if (!matchesStudent(rec, currentStudent)) return false;
    const recDept = rec.departmentCode || rec.department;
    if (recDept && !matchesDepartment(recDept, currentStudent.department)) return false;
    if (rec.semester && !matchesSemester(rec.semester, currentStudent.semester)) return false;
    return true;
  });
  const hasAttendanceMarked = myAttendanceLogs.length > 0;
  const liveAttendancePct = hasAttendanceMarked
    ? computeAttendancePercentage(myAttendanceLogs)
    : null;

  const myResults = (results || []).filter(r => matchesStudent(r, currentStudent));
  const liveCgpa = computeCumulativeCgpa(myResults) || Number(currentStudent.cgpa || 0);

  const semesterRoutines = (routines || []).filter(
    r =>
      matchesDepartment(r.department, currentStudent.department) &&
      matchesSemester(r.semester, currentStudent.semester)
  );
  const todaysClasses = semesterRoutines.filter(r => r.day === todayName);
  const displayClasses = todaysClasses.length > 0 ? todaysClasses : semesterRoutines.slice(0, 4);

  const deptMaterials = (materials || []).filter(
    m =>
      matchesDepartment(m.department, currentStudent.department) &&
      matchesSemester(m.semester, currentStudent.semester)
  );
  const featuredMaterials = (deptMaterials.length > 0 ? deptMaterials : materials || []).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Student Welcome Hero Card */}
      <div className="edu-hero-surface relative overflow-hidden rounded-3xl p-6 sm:p-7 text-white shadow-xl border border-white/10">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="relative">
              <UserAvatar
                src={currentStudent.avatar}
                name={currentStudent.name}
                size="xl"
              />
            </div>
            <div>
              <div className="text-xs font-medium text-indigo-200/90 flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-indigo-300" />
                <span>{isBN ? 'শিক্ষার্থী স্টাডি পোর্টাল' : 'Student Portal'}</span>
                <span aria-hidden="true">·</span>
                <span>{currentStudent.semester}</span>
              </div>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                {isBN ? `স্বাগতম, ${currentStudent.name}` : `Welcome, ${currentStudent.name}`}
              </h1>
              <p className="text-xs text-slate-300/90 font-mono">
                {currentStudent.rollNumber} • {currentStudent.department}
              </p>
              {!currentStudent.avatar && (
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 hover:text-white border border-amber-400/30 text-[11px] font-medium transition cursor-pointer"
                >
                  <Camera className="h-3 w-3" />
                  <span>{isBN ? 'প্রোফাইল ছবি যুক্ত করুন' : 'Add Profile Photo'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsQRModalOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 shadow-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-indigo-600" />
              {isBN ? 'ডিজিটাল আইডি কার্ড' : 'Digital Student ID'}
            </button>
            <button
              onClick={() => setActiveTab('assignments_student')}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              {isBN ? `বাকি অ্যাসাইনমেন্ট (${pendingAssignmentsCount})` : `Pending Tasks (${pendingAssignmentsCount})`}
            </button>
          </div>
        </div>
      </div>

      {/* Quick KPI Stats */}
      <div className="edu-stagger grid grid-cols-2 gap-4 sm:grid-cols-4 tabular-nums">
        <div
          onClick={() => setActiveTab('attendance_student')}
          className="edu-card-hover rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:border-indigo-400/60 cursor-pointer dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'ক্লাস উপস্থিতি' : 'Attendance'}
            </span>
            {hasAttendanceMarked ? (
              <CheckCircle2
                className={`h-4 w-4 ${
                  (liveAttendancePct ?? 0) >= 80 ? 'text-emerald-500' : 'text-amber-500'
                }`}
              />
            ) : (
              <Clock className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {hasAttendanceMarked && liveAttendancePct !== null
              ? `${liveAttendancePct.toFixed(1)}%`
              : '—'}
          </div>
          <div
            className={`mt-1 text-[10px] font-semibold ${
              hasAttendanceMarked
                ? (liveAttendancePct ?? 0) >= 80
                  ? 'text-emerald-600'
                  : 'text-amber-600'
                : 'text-slate-400'
            }`}
          >
            {hasAttendanceMarked
              ? isBN
                ? `${myAttendanceLogs.length} টি ক্লাস রেকর্ড`
                : `${myAttendanceLogs.length} Classes Logged`
              : isBN
              ? 'শিক্ষক হাজিরা দিলে দেখাবে'
              : 'Waiting for teacher attendance'}
          </div>
        </div>

        <div
          onClick={() => setActiveTab('results_student')}
          title={isBN ? 'ট্রান্সক্রিপ্ট, মিডটার্ম, সিটি ও কুইজ ফলাফল দেখুন' : 'View Transcript, Midterm, Class Test & Quiz Results'}
          className="cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-amber-400/60 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'বর্তমান সিজিপিএ (CGPA)' : 'Current CGPA'}
            </span>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {liveCgpa.toFixed(2)}
          </div>
          <div className="mt-1 text-[10px] font-semibold text-indigo-600">
            {myResults.length > 0
              ? isBN
                ? `${myResults.length} সেমিস্টার • মিডটার্ম ও কুইজ`
                : `${myResults.length} Semesters • Midterm & Quiz`
              : isBN
              ? 'ফলাফল, মিডটার্ম ও কুইজ দেখুন'
              : 'View Results, Midterm & Quiz'}
          </div>
        </div>

        <div
          onClick={() => setActiveTab('syllabus_bteb')}
          title={isBN ? 'আপনার সেমিস্টারের BTEB বিষয়সমূহ দেখুন' : 'View your semester BTEB subjects'}
          className="edu-card-hover cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'বর্তমান সেমিস্টার' : 'Current Semester'}
            </span>
            <BookOpen className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            {currentStudent.semester}
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>{isBN ? `সেকশন ${currentStudent.section}` : `Section ${currentStudent.section}`}</span>
            <span className="font-semibold text-indigo-500">
              {isBN ? `${semesterSubjectCount} বিষয় • সিলেবাস` : `${semesterSubjectCount} Subjects`}
            </span>
          </div>
        </div>

        <div
          onClick={() => setActiveTab('profile')}
          title={isBN ? 'প্রোফাইল থেকে সেশন পরিবর্তন করুন' : 'Click to update your session in Profile'}
          className="cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-violet-400/60 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isBN ? 'শিক্ষাবর্ষ / সেশন' : 'Academic Session'}
            </span>
            <Calendar className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
            {currentStudent.session || systemSettings.academicYear || (isBN ? 'নির্ধারিত নয়' : 'Not Set')}
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>
              {institutionType === 'POLYTECHNIC'
                ? isBN
                  ? '৪-বছর মেয়াদী ডিপ্লোমা'
                  : '4-Year Diploma'
                : isBN
                ? '৪-বছরের ডিগ্রি কোর্স'
                : '4-Year Degree'}
            </span>
            <span className="font-semibold text-violet-500">{isBN ? 'পরিবর্তন' : 'Edit'}</span>
          </div>
        </div>
      </div>

      {/* Digital Study Portal Spotlight Banner */}
      <div className="edu-hero-surface rounded-3xl p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-bold text-indigo-300 border border-indigo-400/30">
              <GraduationCap className="h-3.5 w-3.5 text-indigo-400" />
              {isBN ? 'ডিজিটাল স্টাডি পোর্টাল ও রিসোর্স সেন্টার' : 'Digital Study Portal & Resource Center'}
            </div>
            <h2 className="mt-1 text-lg font-black text-white sm:text-xl">
              {isBN ? 'অনলাইন স্টাডি ম্যাটেরিয়ালস ও ক্লাস লেকচার' : 'Online Study Materials & Class Lectures'}
            </h2>
            <p className="text-xs text-slate-300/85">
              {isBN ? 'আপনার ডিপার্টমেন্টের লেটেস্ট লেকচার স্লাইড, ভিডিও ক্লাস এবং বিগত বছরের প্রশ্নসমূহ।' : 'Access subject lecture slides, recorded video sessions, and exam materials.'}
            </p>
          </div>

          <button
            onClick={() => setActiveTab('materials_student')}
            className="sgpi-btn-gradient flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shrink-0 cursor-pointer"
          >
            <span>{isBN ? 'সম্পূর্ণ স্টাডি পোর্টাল ওপেন করুন' : 'Open Study Portal'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Quick Resource Cards */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {featuredMaterials.map(mat => (
            <div
              key={mat.id}
              onClick={() => setActiveTab('materials_student')}
              className="cursor-pointer group rounded-2xl bg-slate-900/75 p-4 border border-white/10 hover:border-indigo-400/50 hover:bg-slate-800/90 transition-all shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-indigo-300 bg-indigo-950/80 px-2 py-0.5 rounded border border-indigo-700/60">
                  {mat.subjectCode}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-300">
                  {mat.fileType === 'video' ? (
                    <>
                      <Video className="h-3 w-3 text-emerald-400" />
                      <span>{isBN ? 'ভিডিও লেকচার' : 'Video Lecture'}</span>
                    </>
                  ) : (
                    <>
                      <FileText className="h-3 w-3 text-indigo-400" />
                      <span>{isBN ? 'PDF স্লাইড' : 'PDF Slides'}</span>
                    </>
                  )}
                </span>
              </div>
              <h4 className="mt-2 text-xs font-bold text-white line-clamp-1 group-hover:text-indigo-300 transition">
                {mat.title}
              </h4>
              <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                {mat.description}
              </p>
              <div className="mt-3 flex items-center justify-between text-[10px] text-indigo-300/80 pt-2 border-t border-slate-700/50">
                <span>{mat.teacherName.split(' ')[0]}</span>
                <span className="font-semibold text-indigo-400 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                  {isBN ? 'পড়ুন' : 'Open'} <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Routine & Notice Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Today's Lectures */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN ? 'আজকের ক্লাসের সময়সূচী' : "Today's Class Schedule"}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBN ? `${currentStudent.semester} এর ক্লাস শিডিউল` : `Lectures for ${currentStudent.semester}`}
              </p>
            </div>
            <button
              onClick={() => setActiveTab('routine_student')}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              {isBN ? 'সম্পূর্ণ রুটিন' : 'Full Routine'}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {displayClasses.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {isBN
                  ? `${currentStudent.semester} এর জন্য এখনো কোনো ক্লাস রুটিন যুক্ত হয়নি।`
                  : `No class routines scheduled for ${currentStudent.semester} yet.`}
              </div>
            ) : (
              displayClasses.map(c => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                      {c.subjectCode} • {c.day}
                    </span>
                    <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                      {c.subjectName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isBN ? `শিক্ষক: ${c.teacherName} • রুম: ${c.roomNumber}` : `Faculty: ${c.teacherName} • ${c.roomNumber}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                      <Clock className="h-3 w-3 text-indigo-500" /> {c.timeSlot}
                    </span>
                  </div>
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
                {isBN ? 'ক্যাম্পাস নোটিশ বোর্ড' : 'Campus Bulletin'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBN ? 'জরুরি শিক্ষার্থী নোটিফিকেশন' : 'Important student announcements'}
              </p>
            </div>
            <Bell className="h-4 w-4 text-amber-500" />
          </div>

          <div className="mt-4 space-y-3">
            {notices.slice(0, 3).map(n => (
              <div
                key={n.id}
                className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {n.title}
                  </span>
                  <span className="text-[10px] text-slate-400">{n.publishDate}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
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
