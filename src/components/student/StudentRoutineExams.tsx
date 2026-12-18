import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DAYS_OF_WEEK,
  getTodayWeekdayName,
  matchesDepartment,
  matchesSemester,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor, getBtebTechMeta } from '../../utils/btebCurriculum';
import { Clock, MapPin, AlertCircle, Calendar, BookOpen, ArrowRight } from 'lucide-react';

export const StudentRoutineExams: React.FC = () => {
  const { routines, examSchedules, currentStudent, setActiveTab, language } = useApp();
  const isBN = language === 'BN';

  const [scope, setScope] = useState<'my_semester' | 'all_campus'>('my_semester');
  const todayName = getTodayWeekdayName();

  const myTechMeta = useMemo(
    () => getBtebTechMeta(currentStudent.department),
    [currentStudent.department]
  );

  const mySemesterSubjects = useMemo(
    () =>
      getBtebSubjectsFor(
        currentStudent.department,
        scope === 'my_semester' ? currentStudent.semester || '1st Semester' : 'ALL'
      ),
    [currentStudent.department, currentStudent.semester, scope]
  );

  const dayLabels: Record<string, string> = {
    Sunday: isBN ? 'রবিবার' : 'Sunday',
    Monday: isBN ? 'সোমবার' : 'Monday',
    Tuesday: isBN ? 'মঙ্গলবার' : 'Tuesday',
    Wednesday: isBN ? 'বুধবার' : 'Wednesday',
    Thursday: isBN ? 'বৃহস্পতিবার' : 'Thursday',
    Friday: isBN ? 'শুক্রবার' : 'Friday',
    Saturday: isBN ? 'শনিবার' : 'Saturday',
  };

  const visibleRoutines = useMemo(() => {
    const dayOrder = new Map<string, number>(DAYS_OF_WEEK.map((d, i) => [d, i]));
    const list =
      scope === 'my_semester'
        ? (routines || []).filter(
            (rt) =>
              matchesDepartment(rt.department, currentStudent.department) &&
              matchesSemester(rt.semester, currentStudent.semester)
          )
        : routines || [];
    return [...list].sort((a, b) => (dayOrder.get(a.day) ?? 99) - (dayOrder.get(b.day) ?? 99));
  }, [routines, scope, currentStudent.department, currentStudent.semester]);

  const visibleExams = useMemo(() => {
    const list =
      scope === 'my_semester'
        ? (examSchedules || []).filter(
            (ex) =>
              matchesDepartment(ex.department, currentStudent.department) &&
              matchesSemester(ex.semester, currentStudent.semester)
          )
        : examSchedules || [];
    return [...list].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }, [examSchedules, scope, currentStudent.department, currentStudent.semester]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'ক্লাস রুটিন ও পরীক্ষার সময়সূচী' : 'Class Routine & Exam Schedule'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? `${currentStudent.department} • ${currentStudent.semester} এর সাপ্তাহিক ক্লাস ও পরীক্ষার সময়সূচি।`
              : `Weekly timetable & exam schedule for ${currentStudent.department} • ${currentStudent.semester}.`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setScope('my_semester')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              scope === 'my_semester'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isBN ? `আমার সেমিস্টার (${currentStudent.semester})` : `My Semester (${currentStudent.semester})`}
          </button>
          <button
            type="button"
            onClick={() => setScope('all_campus')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              scope === 'all_campus'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isBN ? 'সকল সেমিস্টার' : 'All Semesters'}
          </button>
        </div>
      </div>

      {/* Class Routine Grid */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-indigo-600" />
            <span>
              {isBN
                ? `সাপ্তাহিক ক্লাস লেকচার টাইমটেবিল (${visibleRoutines.length})`
                : `Weekly Lecture Timetable (${visibleRoutines.length})`}
            </span>
          </h2>
          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            {isBN ? `আজ: ${dayLabels[todayName] || todayName}` : `Today: ${todayName}`}
          </span>
        </div>

        {visibleRoutines.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            <Calendar className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600 mb-2" />
            {isBN
              ? `${currentStudent.semester} এর জন্য এখনো কোনো ক্লাস রুটিন প্রকাশ করা হয়নি।`
              : `No class routine published for ${currentStudent.semester} yet.`}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleRoutines.map((rt) => {
              const isToday = rt.day === todayName;
              return (
                <div
                  key={rt.id}
                  className={`rounded-2xl border p-3.5 ${
                    isToday
                      ? 'border-indigo-300 bg-indigo-50/40 dark:border-indigo-800 dark:bg-indigo-950/20'
                      : 'border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {dayLabels[rt.day] || rt.day}
                      </span>
                      {isToday && (
                        <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          {isBN ? 'আজ' : 'TODAY'}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">{rt.timeSlot}</span>
                  </div>

                  <div className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                    {rt.subjectCode}: {rt.subjectName}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {isBN ? 'শিক্ষক' : 'Instructor'}: {rt.teacherName}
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
              );
            })}
          </div>
        )}
      </div>

      {/* Midterm & Final Exam Schedule */}
      <div className="rounded-3xl border border-rose-200/80 bg-rose-50/30 p-5 shadow-sm dark:border-rose-900/40 dark:bg-slate-900">
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {isBN
              ? `আসন্ন সেমিস্টার ও মিডটার্ম পরীক্ষার রুটিন (${visibleExams.length})`
              : `Upcoming Midterm & Final Examinations (${visibleExams.length})`}
          </h2>
        </div>

        {visibleExams.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            {isBN
              ? `${currentStudent.semester} এর জন্য এখনো কোনো পরীক্ষার সময়সূচী প্রকাশিত হয়নি।`
              : `No examination schedules published for ${currentStudent.semester} yet.`}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleExams.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-rose-100 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-mono">
                      {ex.subjectCode}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                      {ex.semester}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                    {ex.subjectName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isBN ? 'পরিদর্শক / ধরন' : 'Invigilator / Type'}: {ex.invigilator} • {ex.roomNumber}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400">
                    📅 {ex.date}
                  </div>
                  <div className="text-[10px] text-slate-400">{ex.timeSlot}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Official BTEB Probidhan-2022 Semester Subjects */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              <span>
                {isBN
                  ? `বিটিইবি প্রবিধান-২০২২ বিষয় তালিকা (${mySemesterSubjects.length}টি)`
                  : `BTEB Probidhan-2022 Prescribed Subjects (${mySemesterSubjects.length})`}
              </span>
            </h2>
            <p className="text-[11px] text-slate-500">
              {isBN ? myTechMeta.nameBn : myTechMeta.name} (Code {myTechMeta.btebCode}) •{' '}
              {scope === 'my_semester' ? currentStudent.semester : isBN ? '১ম–৮ম সেমিস্টার' : '1st–8th Semester'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('syllabus_bteb')}
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 cursor-pointer"
          >
            <span>{isBN ? 'সব টেকনোলজির সিলেবাস দেখুন' : 'Explore All BTEB Syllabus'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-100 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-semibold">{isBN ? 'কোড' : 'Code'}</th>
                <th className="px-4 py-2.5 font-semibold">{isBN ? 'বিষয়ের নাম' : 'Subject Name'}</th>
                {scope === 'all_campus' && (
                  <th className="px-4 py-2.5 font-semibold">{isBN ? 'সেমিস্টার' : 'Semester'}</th>
                )}
                <th className="px-4 py-2.5 font-semibold text-center">T-P-C</th>
                <th className="px-4 py-2.5 font-semibold text-center">{isBN ? 'ক্রেডিট' : 'Credit'}</th>
                <th className="px-4 py-2.5 font-semibold text-right">{isBN ? 'পূর্ণমান' : 'Marks'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {mySemesterSubjects.map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {sub.code}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 dark:text-white">{sub.name}</div>
                    <div className="text-[10px] text-slate-500">{sub.nameBn}</div>
                  </td>
                  {scope === 'all_campus' && (
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{sub.semester}</td>
                  )}
                  <td className="px-4 py-2.5 text-center font-mono text-slate-500">
                    {sub.theoryHours}-{sub.practicalHours}-{sub.credits}
                  </td>
                  <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-800 dark:text-white">
                    {sub.credits}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">
                    {sub.totalMarks}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
