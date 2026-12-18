import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { UserAvatar } from '../common/UserAvatar';
import {
  SEMESTER_OPTIONS,
  matchesDepartment,
  matchesSemester,
  matchesStudent,
  normalizeDigits,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  CheckCircle2,
  XCircle,
  Clock,
  CheckCheck,
  Save,
  Sparkles,
  AlertCircle,
  Users,
  Search,
} from 'lucide-react';

export const AttendanceMarker: React.FC = () => {
  const {
    students,
    subjects,
    routines,
    departments,
    attendanceRecords,
    addAttendance,
    currentTeacher,
    hodUser,
    adminUser,
    principalUser,
    role,
    language,
  } = useApp();
  const isBN = language === 'BN';

  const departmentList = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedSemester, setSelectedSemester] = useState<string>('ALL');
  const [rollSearch, setRollSearch] = useState<string>('');

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    const targetDept = selectedDept !== 'ALL' ? selectedDept : (role === 'TEACHER' ? currentTeacher.department : 'CST');
    const btebList = getBtebSubjectsFor(targetDept, selectedSemester);
    btebList.forEach((s) => {
      map.set(
        s.code,
        `${s.code}: ${isBN ? s.nameBn : s.name}${selectedSemester === 'ALL' ? ` (${s.semester})` : ''}`
      );
    });

    (subjects || []).forEach((s) => {
      if (
        s.code &&
        matchesDepartment(s.department, selectedDept) &&
        matchesSemester(s.semester, selectedSemester) &&
        !map.has(s.code.trim())
      ) {
        map.set(s.code.trim(), `${s.code.trim()}: ${s.name}`);
      }
    });
    (routines || []).forEach((r) => {
      if (
        r.subjectCode &&
        matchesDepartment(r.department, selectedDept) &&
        matchesSemester(r.semester, selectedSemester) &&
        !map.has(r.subjectCode.trim())
      ) {
        map.set(r.subjectCode.trim(), `${r.subjectCode.trim()}: ${r.subjectName}`);
      }
    });
    if (selectedDept === 'ALL' && selectedSemester === 'ALL') {
      (attendanceRecords || []).forEach((a) => {
        if (a.subjectCode && !map.has(a.subjectCode.trim())) {
          map.set(a.subjectCode.trim(), a.subjectCode.trim());
        }
      });
    }
    return Array.from(map.entries()).map(([code, label]) => ({ code, label }));
  }, [subjects, routines, attendanceRecords, selectedDept, selectedSemester, role, currentTeacher.department, isBN]);

  const [selectedSubject, setSelectedSubject] = useState<string>(() => subjectOptions[0]?.code || '28511');
  const [customSubjectCode, setCustomSubjectCode] = useState<string>('');
  const [useCustomSubject, setUseCustomSubject] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [attendanceMap, setAttendanceMap] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'LATE'>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (subjectOptions.length > 0 && !subjectOptions.some((s) => s.code === selectedSubject)) {
      setSelectedSubject(subjectOptions[0].code);
    }
  }, [subjectOptions, selectedSubject]);

  const activeSubjectCode = useMemo(() => {
    const raw = useCustomSubject ? customSubjectCode : selectedSubject;
    return (raw || 'GENERAL').trim().toUpperCase();
  }, [useCustomSubject, customSubjectCode, selectedSubject]);

  const filteredStudents = useMemo(() => {
    const q = normalizeDigits(rollSearch).trim().toLowerCase();
    return (students || []).filter(
      (s) =>
        matchesDepartment(s.department, selectedDept) &&
        matchesSemester(s.semester, selectedSemester) &&
        (!q ||
          normalizeDigits(s.rollNumber || '').toLowerCase().includes(q) ||
          (s.name || '').toLowerCase().includes(q))
    );
  }, [students, selectedDept, selectedSemester, rollSearch]);

  // Keep attendanceMap synced with loaded students AND any pre-existing records for (subject, date)
  useEffect(() => {
    const nextMap: Record<string, 'PRESENT' | 'ABSENT' | 'LATE'> = {};
    filteredStudents.forEach((st) => {
      const existing = (attendanceRecords || []).find(
        (rec) =>
          matchesStudent(rec, st) &&
          rec.date === selectedDate &&
          rec.subjectCode.trim().toUpperCase() === activeSubjectCode
      );
      nextMap[st.id] = existing ? existing.status : 'PRESENT';
    });
    setAttendanceMap(nextMap);
  }, [filteredStudents, attendanceRecords, activeSubjectCode, selectedDate]);

  const handleStatusChange = (studentId: string, status: 'PRESENT' | 'ABSENT' | 'LATE') => {
    setAttendanceMap((prev) => ({ ...prev, [studentId]: status }));
  };

  const markAllPresent = () => {
    const updated: Record<string, 'PRESENT' | 'ABSENT' | 'LATE'> = {};
    filteredStudents.forEach((s) => {
      updated[s.id] = 'PRESENT';
    });
    setAttendanceMap(updated);
  };

  const activeStaffId =
    role === 'TEACHER'
      ? currentTeacher.id
      : role === 'HOD'
      ? hodUser.id
      : role === 'PRINCIPAL'
      ? principalUser.id
      : adminUser.id;

  const handleSave = async () => {
    if (filteredStudents.length === 0) return;
    if (!activeSubjectCode) {
      setSaveError(isBN ? 'অনুগ্রহ করে বিষয় কোড নির্বাচন বা লিখুন।' : 'Please select or enter a subject code.');
      return;
    }

    setIsSaving(true);
    setSaveError('');
    setSavedSuccess(false);
    try {
      const records = filteredStudents.map((s) => ({
        studentId: s.id,
        studentName: s.name,
        rollNumber: s.rollNumber,
        subjectCode: activeSubjectCode,
        date: selectedDate,
        status: attendanceMap[s.id] || 'PRESENT',
        markedByTeacherId: activeStaffId || 'staff',
      }));

      await addAttendance(records);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 4000);
    } catch (err: any) {
      setSaveError(
        err?.message ||
          (isBN ? 'হাজিরা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।' : 'Could not save attendance. Please try again.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const presentCount = filteredStudents.filter((s) => (attendanceMap[s.id] || 'PRESENT') === 'PRESENT').length;
  const absentCount = filteredStudents.filter((s) => attendanceMap[s.id] === 'ABSENT').length;
  const lateCount = filteredStudents.filter((s) => attendanceMap[s.id] === 'LATE').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'ক্লাস হাজিরা রেজিস্টার' : 'Class Attendance Register'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'বিভাগ ও সেমিস্টার অনুযায়ী শিক্ষার্থীদের দৈনিক ক্লাস হাজিরা নিন; এটি সরাসরি শিক্ষার্থীর পোর্টালে যুক্ত হবে।'
              : 'Mark daily attendance by department and semester; ratios update automatically on each student portal.'}
          </p>
        </div>

        <button
          type="button"
          onClick={markAllPresent}
          disabled={filteredStudents.length === 0}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <CheckCheck className="h-4 w-4 text-emerald-500" />
          <span>{isBN ? 'সবাইকে উপস্থিত মার্ক করুন' : 'Mark All Present'}</span>
        </button>
      </div>

      {/* Control Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase">
            {isBN ? 'রোল বা নাম খুঁজুন' : 'Search Roll / Name'}
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={rollSearch}
              onChange={(e) => setRollSearch(e.target.value)}
              placeholder={isBN ? 'যেমন: 841985' : 'e.g. 841985'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase">
            {isBN ? 'বিভাগ (Department)' : 'Department'}
          </label>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">{isBN ? 'সকল বিভাগ' : 'All Departments'}</option>
            {departmentList.map((d) => (
              <option key={d.id} value={d.name}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase">
            {isBN ? 'সেমিস্টার (Semester)' : 'Semester'}
          </label>
          <select
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">{isBN ? 'সকল সেমিস্টার' : 'All Semesters'}</option>
            {SEMESTER_OPTIONS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-slate-400 uppercase">
              {isBN ? 'বিষয় / কোর্স কোড' : 'Course / Subject'}
            </label>
            <button
              type="button"
              onClick={() => setUseCustomSubject((prev) => !prev)}
              className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
            >
              {useCustomSubject ? (isBN ? 'তালিকা থেকে নিন' : 'Use List') : (isBN ? '+ কাস্টম কোড' : '+ Custom')}
            </button>
          </div>
          {useCustomSubject ? (
            <input
              type="text"
              value={customSubjectCode}
              onChange={(e) => setCustomSubjectCode(e.target.value)}
              placeholder="e.g. 66651 or CSE-305"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          ) : (
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {subjectOptions.map((sub) => (
                <option key={sub.code} value={sub.code}>
                  {sub.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase">
            {isBN ? 'লেকচারের তারিখ' : 'Lecture Date'}
          </label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex items-center justify-around rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
          <div className="text-center">
            <span className="block text-xs font-bold text-emerald-600">{presentCount}</span>
            <span className="text-[9px] font-semibold text-slate-400">
              {isBN ? 'উপস্থিত' : 'Present'}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-xs font-bold text-rose-500">{absentCount}</span>
            <span className="text-[9px] font-semibold text-slate-400">
              {isBN ? 'অনুপস্থিত' : 'Absent'}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-xs font-bold text-amber-500">{lateCount}</span>
            <span className="text-[9px] font-semibold text-slate-400">
              {isBN ? 'দেরি' : 'Late'}
            </span>
          </div>
        </div>
      </div>

      {/* Student List */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {filteredStudents.length === 0 ? (
          <div className="py-12 text-center">
            <Users className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isBN
                ? 'এই বিভাগ বা সেমিস্টারে কোনো নিবন্ধিত শিক্ষার্থী পাওয়া যায়নি।'
                : 'No registered students match the selected department or semester.'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {isBN
                ? 'শিক্ষার্থী তালিকা দেখতে ফিল্টার পরিবর্তন করুন অথবা অ্যাডমিন প্যানেল থেকে শিক্ষার্থী যুক্ত করুন।'
                : 'Try adjusting the filters above or register/add students to begin taking attendance.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredStudents.map((st) => {
              const currentStatus = attendanceMap[st.id] || 'PRESENT';
              const stLogs = (attendanceRecords || []).filter((rec) => matchesStudent(rec, st));
              const isAlreadyMarkedForSlot = stLogs.some(
                (rec) =>
                  rec.date === selectedDate &&
                  rec.subjectCode.trim().toUpperCase() === activeSubjectCode
              );
              return (
                <div
                  key={st.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 transition-all sm:flex-row sm:items-center dark:border-slate-800/80 dark:bg-slate-800/40"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar src={st.avatar} name={st.name} size="sm" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">{st.name}</span>
                        {isAlreadyMarkedForSlot ? (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            {isBN ? 'সংরক্ষিত' : 'Marked'}
                          </span>
                        ) : (
                          <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-700/70 dark:text-slate-300">
                            {stLogs.length === 0
                              ? isBN
                                ? 'এখনো হাজিরা নেই'
                                : 'No Records Yet'
                              : isBN
                              ? `${stLogs.length} টি ক্লাস`
                              : `${stLogs.length} Logs`}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                        {st.rollNumber} • {st.semester} • {st.department}
                      </div>
                    </div>
                  </div>

                  {/* Status Toggle Buttons */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStatusChange(st.id, 'PRESENT')}
                      className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'PRESENT'
                          ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isBN ? 'উপস্থিত' : 'Present'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStatusChange(st.id, 'ABSENT')}
                      className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'ABSENT'
                          ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{isBN ? 'অনুপস্থিত' : 'Absent'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStatusChange(st.id, 'LATE')}
                      className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'LATE'
                          ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{isBN ? 'দেরি' : 'Late'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {saveError && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {savedSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              {isBN
                ? `${activeSubjectCode} (${selectedDate}) এর উপস্থিতি সফলভাবে সংরক্ষিত হয়েছে ও শিক্ষার্থীর ড্যাশবোর্ডে সিঙ্ক হয়েছে!`
                : `Attendance for ${activeSubjectCode} (${selectedDate}) saved and synced to student portals!`}
            </span>
          </div>
        )}

        <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={isSaving || filteredStudents.length === 0}
            onClick={handleSave}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>
              {isSaving
                ? isBN
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving Attendance...'
                : isBN
                ? `উপস্থিতি খাতা সংরক্ষণ করুন (${filteredStudents.length} জন)`
                : `Save Attendance Log (${filteredStudents.length} Students)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
