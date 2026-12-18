import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  computeAttendancePercentage,
  matchesStudent,
} from '../../utils/academicUtils';
import { ShieldCheck, AlertTriangle, Calendar, Clock } from 'lucide-react';

export const StudentAttendance: React.FC = () => {
  const { currentStudent, attendanceRecords, subjects, routines, language } = useApp();
  const isBN = language === 'BN';

  const studentLogs = useMemo(() => {
    return (attendanceRecords || [])
      .filter((a) => matchesStudent(a, currentStudent))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [attendanceRecords, currentStudent]);

  const subjectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    (subjects || []).forEach((s) => {
      if (s.code) map.set(s.code.trim().toUpperCase(), s.name);
    });
    (routines || []).forEach((r) => {
      if (r.subjectCode && !map.has(r.subjectCode.trim().toUpperCase())) {
        map.set(r.subjectCode.trim().toUpperCase(), r.subjectName);
      }
    });
    return map;
  }, [subjects, routines]);

  const subjectBreakdown = useMemo(() => {
    const grouped = new Map<
      string,
      { code: string; name: string; attended: number; total: number }
    >();
    studentLogs.forEach((log) => {
      const code = String(log.subjectCode || 'GENERAL').trim().toUpperCase();
      const entry = grouped.get(code) || {
        code,
        name: subjectNameMap.get(code) || code,
        attended: 0,
        total: 0,
      };
      entry.total += 1;
      if (log.status === 'PRESENT' || log.status === 'LATE') {
        entry.attended += 1;
      }
      grouped.set(code, entry);
    });

    return Array.from(grouped.values()).map((item) => ({
      ...item,
      percentage: item.total > 0 ? Number(((item.attended / item.total) * 100).toFixed(1)) : 0,
    }));
  }, [studentLogs, subjectNameMap]);

  const hasAttendanceMarked = studentLogs.length > 0;
  const overallPercentage = hasAttendanceMarked
    ? computeAttendancePercentage(studentLogs)
    : 0;

  const isEligible = overallPercentage >= 80;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
          {isBN ? 'উপস্থিতির ইতিহাস ও বিষয়ভিত্তিক অনুপাত' : 'Attendance History & Subject Ratio'}
        </h1>
        <p className="text-xs text-slate-500">
          {isBN
            ? 'শিক্ষক আপনার রোলে হাজিরা নিলে লাইভ উপস্থিতির হিসাব ও ৮০% যোগ্যতা এখানে প্রদর্শিত হবে।'
            : 'Live attendance ratio and 80% exam eligibility appear once your teachers mark attendance for your roll.'}
        </p>
      </div>

      {/* Overall Gauge Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase">
              {isBN ? 'গড় উপস্থিতি হার' : 'Total Attendance Average'}
            </div>
            <div className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
              {hasAttendanceMarked ? `${overallPercentage.toFixed(1)}%` : '—'}
            </div>
            {!hasAttendanceMarked ? (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Clock className="h-4 w-4" />
                <span>
                  {isBN
                    ? `রোল ${currentStudent.rollNumber} এর জন্য শিক্ষক এখনো কোনো হাজিরা দেননি।`
                    : `No attendance marked by any teacher for Roll ${currentStudent.rollNumber} yet.`}
                </span>
              </div>
            ) : isEligible ? (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {isBN
                    ? 'সেমিস্টার ও মিডটার্ম পরীক্ষার জন্য উপযুক্ত'
                    : 'Eligible for Midterm & Semester Examinations'}
                </span>
              </div>
            ) : (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  {isBN
                    ? 'উপস্থিতি ৮০% এর নিচে — নিয়মিত ক্লাসে উপস্থিত থাকুন'
                    : 'Below 80% threshold — please attend upcoming classes regularly'}
                </span>
              </div>
            )}
          </div>

          <div className="h-3 w-full sm:w-64 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                !hasAttendanceMarked
                  ? 'bg-slate-400'
                  : overallPercentage >= 80
                  ? 'bg-emerald-500'
                  : overallPercentage >= 65
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${hasAttendanceMarked ? Math.min(100, Math.max(0, overallPercentage)) : 0}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Subject Breakdown */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          {isBN
            ? `বিষয়ভিত্তিক উপস্থিতির অনুপাত (${subjectBreakdown.length})`
            : `Subject-Wise Attendance Ratio (${subjectBreakdown.length})`}
        </h2>

        {subjectBreakdown.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50">
            <Calendar className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600 mb-2" />
            {isBN
              ? 'এখনো কোনো বিষয়ের ক্লাস হাজিরা রেকর্ড করা হয়নি।'
              : 'No subject attendance records marked for your roll number yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjectBreakdown.map((sub) => (
              <div
                key={sub.code}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-mono">
                  {sub.code}
                </span>
                <h3 className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                  {sub.name}
                </h3>
                <div className="mt-3 flex items-baseline justify-between text-xs">
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {sub.percentage}%
                  </span>
                  <span className="text-slate-400 font-mono">
                    {sub.attended}/{sub.total} {isBN ? 'ক্লাস' : 'Classes'}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      sub.percentage >= 80
                        ? 'bg-emerald-500'
                        : sub.percentage >= 65
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, sub.percentage)}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daily Logs Table */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          {isBN
            ? `দৈনিক উপস্থিতি লগ (${studentLogs.length})`
            : `Daily Attendance Logs (${studentLogs.length})`}
        </h2>

        {studentLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            {isBN ? 'কোনো দৈনিক লগ পাওয়া যায়নি।' : 'No daily logs recorded yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {studentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {log.subjectCode}
                  </span>
                  <span className="ml-2 text-slate-500">
                    {subjectNameMap.get(log.subjectCode.trim().toUpperCase()) !==
                    log.subjectCode.trim().toUpperCase()
                      ? `• ${subjectNameMap.get(log.subjectCode.trim().toUpperCase())}`
                      : ''}
                  </span>
                  <span className="ml-2 font-mono text-slate-400">{log.date}</span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    log.status === 'PRESENT'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : log.status === 'LATE'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                  }`}
                >
                  {log.status === 'PRESENT'
                    ? isBN
                      ? 'উপস্থিত'
                      : 'PRESENT'
                    : log.status === 'LATE'
                    ? isBN
                      ? 'দেরি'
                      : 'LATE'
                    : isBN
                    ? 'অনুপস্থিত'
                    : 'ABSENT'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
