import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { RoutineItem } from '../../types';
import {
  DAYS_OF_WEEK,
  SEMESTER_OPTIONS,
  matchesDepartment,
  matchesSemester,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  Plus,
  Clock,
  MapPin,
  X,
  Trash2,
  Calendar,
  BookOpen,
  FileSpreadsheet,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';

export const AcademicManagement: React.FC = () => {
  const {
    departments,
    subjects,
    routines,
    examSchedules,
    teachers,
    addRoutineItem,
    deleteRoutineItem,
    addExamScheduleItem,
    deleteExamScheduleItem,
    currentTeacher,
    hodUser,
    adminUser,
    role,
    language,
    setActiveTab,
  } = useApp();

  const isBN = language === 'BN';
  const deptOptions = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const [activeView, setActiveView] = useState<'routine' | 'exam'>('routine');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');

  const [isRoutineModalOpen, setIsRoutineModalOpen] = useState(false);
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const defaultDeptName =
    (role === 'TEACHER' ? currentTeacher.department : role === 'HOD' ? hodUser.department : '') ||
    deptOptions[0]?.name ||
    'কম্পিউটার সাইন্স এণ্ড টেকনোলজি';

  const defaultInstructorName =
    role === 'TEACHER'
      ? currentTeacher.name
      : role === 'HOD'
      ? hodUser.name
      : teachers[0]?.name || adminUser.name || 'Instructor';

  const initialBtebSub = useMemo(
    () => getBtebSubjectsFor(defaultDeptName, '1st Semester')[0],
    [defaultDeptName]
  );

  const [routineForm, setRoutineForm] = useState<{
    day: RoutineItem['day'];
    timeSlot: string;
    subjectCode: string;
    subjectName: string;
    teacherName: string;
    roomNumber: string;
    department: string;
    semester: string;
    section: string;
  }>({
    day: 'Sunday',
    timeSlot: '09:00 AM - 10:30 AM',
    subjectCode: initialBtebSub?.code || '28511',
    subjectName: initialBtebSub?.name || 'Computer Office Application',
    teacherName: defaultInstructorName,
    roomNumber: 'Room 304',
    department: defaultDeptName,
    semester: '1st Semester',
    section: 'A',
  });

  const [examForm, setExamForm] = useState({
    subjectCode: initialBtebSub?.code || '28511',
    subjectName: initialBtebSub?.name || 'Computer Office Application',
    date: new Date().toISOString().split('T')[0],
    timeSlot: '10:00 AM - 01:00 PM',
    roomNumber: 'Exam Hall 01',
    semester: '1st Semester',
    department: defaultDeptName,
    invigilator: 'Board Final / Mid-Term',
  });

  const getModalSubjectOptions = (dept: string, sem: string) => {
    const map = new Map<string, { code: string; name: string; label: string }>();
    getBtebSubjectsFor(dept, sem).forEach((s) => {
      map.set(s.code, {
        code: s.code,
        name: s.name,
        label: `${s.code} — ${isBN ? s.nameBn : s.name} (${s.credits} Cr)`,
      });
    });
    (subjects || []).forEach((s) => {
      if (
        s.code &&
        matchesDepartment(s.department, dept) &&
        matchesSemester(s.semester, sem) &&
        !map.has(s.code)
      ) {
        map.set(s.code, {
          code: s.code,
          name: s.name,
          label: `${s.code} — ${s.name}`,
        });
      }
    });
    return Array.from(map.values());
  };

  const routineSubjectOptions = useMemo(
    () => getModalSubjectOptions(routineForm.department, routineForm.semester),
    [routineForm.department, routineForm.semester, subjects, isBN]
  );

  const examSubjectOptions = useMemo(
    () => getModalSubjectOptions(examForm.department, examForm.semester),
    [examForm.department, examForm.semester, subjects, isBN]
  );

  const handleAddRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await addRoutineItem(routineForm);
      setIsRoutineModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save class routine.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await addExamScheduleItem(examForm);
      setIsExamModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save exam schedule.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const dayLabels: Record<string, string> = {
    Sunday: isBN ? 'রবিবার' : 'Sunday',
    Monday: isBN ? 'সোমবার' : 'Monday',
    Tuesday: isBN ? 'মঙ্গলবার' : 'Tuesday',
    Wednesday: isBN ? 'বুধবার' : 'Wednesday',
    Thursday: isBN ? 'বৃহস্পতিবার' : 'Thursday',
    Friday: isBN ? 'শুক্রবার' : 'Friday',
    Saturday: isBN ? 'শনিবার' : 'Saturday',
  };

  const filteredRoutines = useMemo(() => {
    const dayOrder = new Map<string, number>(DAYS_OF_WEEK.map((d, i) => [d, i]));
    return (routines || [])
      .filter(
        (rt) =>
          matchesDepartment(rt.department, deptFilter) &&
          matchesSemester(rt.semester, semesterFilter)
      )
      .sort((a, b) => (dayOrder.get(a.day) ?? 99) - (dayOrder.get(b.day) ?? 99));
  }, [routines, deptFilter, semesterFilter]);

  const filteredExams = useMemo(() => {
    return (examSchedules || [])
      .filter(
        (ex) =>
          matchesDepartment(ex.department, deptFilter) &&
          matchesSemester(ex.semester, semesterFilter)
      )
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }, [examSchedules, deptFilter, semesterFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'ক্লাস রুটিন ও পরীক্ষার সময়সূচী পরিচালনা' : 'Class Routine & Exam Schedule Manager'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'বিভাগ ও সেমিস্টার অনুযায়ী সাপ্তাহিক ক্লাস রুটিন এবং পরীক্ষার সময়সূচী প্রকাশ করুন — শিক্ষার্থীরা সরাসরি নিজ সেমিস্টারে দেখতে পাবে।'
              : 'Publish weekly class routines and exam schedules by department & semester — automatically routed to matching students.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('syllabus_bteb')}
            className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300 transition-colors cursor-pointer"
          >
            <GraduationCap className="h-4 w-4" />
            <span>{isBN ? 'BTEB সিলেবাস (২০২২)' : 'BTEB Syllabus 2022'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsRoutineModalOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {isBN ? 'ক্লাস রুটিন যুক্ত করুন' : 'Schedule Class Routine'}
          </button>

          <button
            type="button"
            onClick={() => setIsExamModalOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            <Calendar className="h-4 w-4" />
            {isBN ? 'পরীক্ষার রুটিন যুক্ত করুন' : 'Schedule Exam'}
          </button>
        </div>
      </div>

      {/* View Toggle + Dept & Semester Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveView('routine')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeView === 'routine'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>
              {isBN ? `ক্লাস রুটিন (${filteredRoutines.length})` : `Class Routine (${filteredRoutines.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('exam')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeView === 'exam'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>
              {isBN ? `পরীক্ষার সময়সূচী (${filteredExams.length})` : `Exam Schedule (${filteredExams.length})`}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">{isBN ? 'সকল বিভাগ' : 'All Departments'}</option>
            {deptOptions.map((d) => (
              <option key={d.id} value={d.name}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">{isBN ? 'সকল সেমিস্টার' : 'All Semesters'}</option>
            {SEMESTER_OPTIONS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Routine Timetable Grid */}
      {activeView === 'routine' && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN ? 'সাপ্তাহিক মাস্টার ক্লাস রুটিন' : 'Weekly Class Timetable'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBN
                  ? 'প্রতিটি সেমিস্টার ও ডিপার্টমেন্টের জন্য নির্ধারিত ক্লাস স্লটসমূহ'
                  : 'Scheduled lecture & lab slots routed per department and semester'}
              </p>
            </div>
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {filteredRoutines.length} {isBN ? 'টি ক্লাস' : 'Slots'}
            </span>
          </div>

          {filteredRoutines.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {isBN
                ? 'নির্বাচিত ফিল্টারের জন্য কোনো ক্লাস রুটিন যুক্ত করা হয়নি।'
                : 'No class routine slots scheduled for the selected filters yet.'}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRoutines.map((rt) => (
                <div
                  key={rt.id}
                  className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800/80 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {dayLabels[rt.day] || rt.day}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {rt.timeSlot}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteRoutineItem(rt.id)}
                        title={isBN ? 'মুছুন' : 'Delete Slot'}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 font-bold text-xs text-slate-900 dark:text-white">
                    {rt.subjectCode}: {rt.subjectName}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {isBN ? 'শিক্ষক: ' : 'Instructor: '}
                    {rt.teacherName}
                  </div>
                  <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5 truncate">
                    {rt.department}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-400 border-t border-slate-200/60 pt-2 dark:border-slate-700/60">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-indigo-500" /> {rt.roomNumber}
                    </span>
                    <span>
                      {rt.semester} ({rt.section})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Exam Schedules Grid */}
      {activeView === 'exam' && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN ? 'পরীক্ষার সময়সূচী ও আসন বিন্যাস' : 'Examination Schedule & Hall Allocations'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isBN
                  ? 'মিড-টার্ম, কুইজ ও বোর্ড ফাইনাল পরীক্ষার তারিখ ও কক্ষ'
                  : 'Scheduled mid-term and semester final examination dates'}
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              {filteredExams.length} {isBN ? 'টি পরীক্ষা' : 'Exams'}
            </span>
          </div>

          {filteredExams.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {isBN
                ? 'নির্বাচিত ফিল্টারের জন্য কোনো পরীক্ষার সময়সূচী যুক্ত করা হয়নি।'
                : 'No examination schedules published for the selected filters yet.'}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredExams.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800/80 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white font-mono">
                      {ex.subjectCode}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                        {ex.date}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteExamScheduleItem(ex.id)}
                        title={isBN ? 'মুছুন' : 'Delete Exam'}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 font-bold text-xs text-slate-900 dark:text-white">
                    {ex.subjectName}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {ex.department} • {ex.semester}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/60 pt-2 text-[10px] font-semibold text-slate-500 dark:border-slate-700/60">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-emerald-500" /> {ex.timeSlot}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-indigo-500" /> {ex.roomNumber}
                    </span>
                  </div>
                  {ex.invigilator && (
                    <div className="mt-1 text-[10px] text-slate-400">
                      {isBN ? 'পর্যবেক্ষক / ধরন' : 'Invigilator / Type'}: {ex.invigilator}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Departments Snapshot */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          {isBN
            ? `ক্যাম্পাস ডিপার্টমেন্টসমূহ (${deptOptions.length})`
            : `Campus Departments (${deptOptions.length})`}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {deptOptions.map((dept) => (
            <div
              key={dept.id}
              className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-xl bg-indigo-100 px-2.5 py-1 text-xs font-mono font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {dept.code}
                </span>
                <span className="text-xs font-semibold text-slate-400">
                  {dept.totalStudents} {isBN ? 'শিক্ষার্থী' : 'Students'}
                </span>
              </div>

              <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">{dept.name}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {isBN ? 'বিভাগীয় প্রধান: ' : 'Head of Dept: '}
                {dept.headName}
              </p>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <span>
                  {dept.totalTeachers} {isBN ? 'শিক্ষক' : 'Faculty Staff'}
                </span>
                <span>
                  {dept.coursesCount} {isBN ? 'কোর্স' : 'Active Courses'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Routine Modal */}
      {isRoutineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsRoutineModalOpen(false)}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isBN ? 'নতুন ক্লাস রুটিন যুক্ত করুন' : 'Schedule New Class Routine Slot'}
            </h3>

            <form onSubmit={handleAddRoutine} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'বিভাগ' : 'Department'}
                  </label>
                  <select
                    value={routineForm.department}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      const firstSub = getBtebSubjectsFor(nextDept, routineForm.semester)[0];
                      setRoutineForm({
                        ...routineForm,
                        department: nextDept,
                        subjectCode: firstSub?.code || routineForm.subjectCode,
                        subjectName: firstSub?.name || routineForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {deptOptions.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সেমিস্টার' : 'Semester'}
                  </label>
                  <select
                    value={routineForm.semester}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      const firstSub = getBtebSubjectsFor(routineForm.department, nextSem)[0];
                      setRoutineForm({
                        ...routineForm,
                        semester: nextSem,
                        subjectCode: firstSub?.code || routineForm.subjectCode,
                        subjectName: firstSub?.name || routineForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সপ্তাহের দিন' : 'Day of Week'}
                  </label>
                  <select
                    value={routineForm.day}
                    onChange={(e) =>
                      setRoutineForm({ ...routineForm, day: e.target.value as RoutineItem['day'] })
                    }
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {dayLabels[d] || d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সময়সূচী' : 'Time Slot'}
                  </label>
                  <input
                    type="text"
                    required
                    value={routineForm.timeSlot}
                    onChange={(e) => setRoutineForm({ ...routineForm, timeSlot: e.target.value })}
                    placeholder="09:00 AM - 10:30 AM"
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'BTEB ২০২২ নির্ধারিত বিষয় নির্বাচন' : 'Select BTEB Subject (Probidhan-2022)'}
                </label>
                <select
                  value={
                    routineSubjectOptions.some((s) => s.code === routineForm.subjectCode)
                      ? routineForm.subjectCode
                      : ''
                  }
                  onChange={(e) => {
                    const picked = routineSubjectOptions.find((s) => s.code === e.target.value);
                    if (picked) {
                      setRoutineForm({
                        ...routineForm,
                        subjectCode: picked.code,
                        subjectName: picked.name,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-indigo-200 bg-indigo-50/50 p-2.5 font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">
                    {isBN ? '-- তালিকা থেকে বিষয় বাছুন --' : '-- Choose Subject --'}
                  </option>
                  {routineSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'বিষয় কোড ও নাম' : 'Subject Code & Name'}
                </label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  <input
                    type="text"
                    required
                    list="subject-code-suggestions"
                    placeholder="e.g. 28511"
                    value={routineForm.subjectCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found =
                        routineSubjectOptions.find((s) => s.code === code) ||
                        (subjects || []).find((s) => s.code === code);
                      setRoutineForm({
                        ...routineForm,
                        subjectCode: code,
                        subjectName: found ? found.name : routineForm.subjectName,
                      });
                    }}
                    className="rounded-xl border p-2.5 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Subject Name"
                    value={routineForm.subjectName}
                    onChange={(e) => setRoutineForm({ ...routineForm, subjectName: e.target.value })}
                    className="col-span-2 rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <datalist id="subject-code-suggestions">
                  {routineSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'শিক্ষকের নাম' : 'Teacher Name'}
                </label>
                <input
                  type="text"
                  required
                  list="teacher-name-suggestions"
                  value={routineForm.teacherName}
                  onChange={(e) => setRoutineForm({ ...routineForm, teacherName: e.target.value })}
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <datalist id="teacher-name-suggestions">
                  {(teachers || []).map((t) => (
                    <option key={t.id} value={t.name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'রুম / ল্যাব নম্বর' : 'Room / Lab No'}
                  </label>
                  <input
                    type="text"
                    required
                    value={routineForm.roomNumber}
                    onChange={(e) => setRoutineForm({ ...routineForm, roomNumber: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সেকশন / শিফট' : 'Section / Shift'}
                  </label>
                  <input
                    type="text"
                    required
                    value={routineForm.section}
                    onChange={(e) => setRoutineForm({ ...routineForm, section: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-1.5 rounded-xl bg-rose-50 p-2.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="mt-4 flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRoutineModalOpen(false)}
                  className="w-1/2 rounded-xl border py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isBN ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-1/2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (isBN ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBN ? 'রুটিন সংরক্ষণ করুন' : 'Save Routine Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Exam Schedule Modal */}
      {isExamModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsExamModalOpen(false)}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isBN ? 'নতুন পরীক্ষার সময়সূচী যুক্ত করুন' : 'Schedule Examination Slot'}
            </h3>

            <form onSubmit={handleAddExam} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'বিভাগ' : 'Department'}
                  </label>
                  <select
                    value={examForm.department}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      const firstSub = getBtebSubjectsFor(nextDept, examForm.semester)[0];
                      setExamForm({
                        ...examForm,
                        department: nextDept,
                        subjectCode: firstSub?.code || examForm.subjectCode,
                        subjectName: firstSub?.name || examForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {deptOptions.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সেমিস্টার' : 'Semester'}
                  </label>
                  <select
                    value={examForm.semester}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      const firstSub = getBtebSubjectsFor(examForm.department, nextSem)[0];
                      setExamForm({
                        ...examForm,
                        semester: nextSem,
                        subjectCode: firstSub?.code || examForm.subjectCode,
                        subjectName: firstSub?.name || examForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'BTEB ২০২২ নির্ধারিত বিষয় নির্বাচন' : 'Select BTEB Subject (Probidhan-2022)'}
                </label>
                <select
                  value={
                    examSubjectOptions.some((s) => s.code === examForm.subjectCode)
                      ? examForm.subjectCode
                      : ''
                  }
                  onChange={(e) => {
                    const picked = examSubjectOptions.find((s) => s.code === e.target.value);
                    if (picked) {
                      setExamForm({
                        ...examForm,
                        subjectCode: picked.code,
                        subjectName: picked.name,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">
                    {isBN ? '-- তালিকা থেকে বিষয় বাছুন --' : '-- Choose Subject --'}
                  </option>
                  {examSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'বিষয় কোড ও নাম' : 'Subject Code & Name'}
                </label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  <input
                    type="text"
                    required
                    placeholder="e.g. 28511"
                    value={examForm.subjectCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = examSubjectOptions.find((s) => s.code === code);
                      setExamForm({
                        ...examForm,
                        subjectCode: code,
                        subjectName: found ? found.name : examForm.subjectName,
                      });
                    }}
                    className="rounded-xl border p-2.5 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Subject Name"
                    value={examForm.subjectName}
                    onChange={(e) => setExamForm({ ...examForm, subjectName: e.target.value })}
                    className="col-span-2 rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'পরীক্ষার তারিখ' : 'Exam Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={examForm.date}
                    onChange={(e) => setExamForm({ ...examForm, date: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সময়' : 'Time Slot'}
                  </label>
                  <input
                    type="text"
                    required
                    value={examForm.timeSlot}
                    onChange={(e) => setExamForm({ ...examForm, timeSlot: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'পরীক্ষার কক্ষ' : 'Exam Room / Hall'}
                  </label>
                  <input
                    type="text"
                    required
                    value={examForm.roomNumber}
                    onChange={(e) => setExamForm({ ...examForm, roomNumber: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'পর্যবেক্ষক / পরীক্ষার ধরন' : 'Invigilator / Exam Type'}
                  </label>
                  <input
                    type="text"
                    value={examForm.invigilator}
                    onChange={(e) => setExamForm({ ...examForm, invigilator: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsExamModalOpen(false)}
                  className="w-1/2 rounded-xl border py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isBN ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-1/2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (isBN ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBN ? 'পরীক্ষার রুটিন প্রকাশ করুন' : 'Publish Exam Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
