import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { AttendanceRecord } from '../../types';
import {
  SEMESTER_OPTIONS,
  computeAttendancePercentage,
  extractDepartmentKey,
  matchesDepartment,
  matchesSemester,
  matchesStudent,
  normalizeDigits,
  normalizeSemesterLabel,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  ShieldCheck,
  AlertTriangle,
  Calendar,
  Clock,
  RefreshCw,
  Filter,
  X,
  BookOpen,
  UserCheck,
  GraduationCap,
} from 'lucide-react';

type StatusFilter = 'ALL' | 'PRESENT' | 'ABSENT' | 'LATE';

function buildClientSubjectKey(
  subjectCode?: string,
  subjectName?: string,
  existingKey?: string
): string {
  const cleanCode = normalizeDigits(subjectCode || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-');
  if (cleanCode && cleanCode !== 'GENERAL' && cleanCode !== 'NONE' && cleanCode !== 'N/A') {
    return cleanCode;
  }
  const cleanExisting = String(existingKey || '').trim().toUpperCase();
  if (cleanExisting && cleanExisting !== 'GENERAL') {
    return cleanExisting;
  }
  const cleanName = String(subjectName || '').trim();
  if (!cleanName) return 'GENERAL';
  const slug = cleanName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug ? `SUB_${slug}` : `SUB_${cleanName.toLowerCase().replace(/\s+/g, '_')}`;
}

function isDisplayableCode(code?: string): boolean {
  const c = String(code || '').trim().toUpperCase();
  return Boolean(c && c !== 'GENERAL' && c !== 'NONE' && c !== 'N/A');
}

function getRecordDepartment(rec: AttendanceRecord): string {
  return String(rec.departmentCode || rec.department || '').trim();
}

export const StudentAttendance: React.FC = () => {
  const {
    currentStudent,
    attendanceRecords,
    subjects,
    routines,
    teacherAssignments,
    fetchAttendanceRecords,
    language,
  } = useApp();
  const isBN = language === 'BN';

  const defaultSemester = useMemo(
    () =>
      currentStudent.semester
        ? normalizeSemesterLabel(currentStudent.semester)
        : 'ALL',
    [currentStudent.semester]
  );

  const [selectedSemester, setSelectedSemester] = useState<string>(defaultSemester);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [remoteRecords, setRemoteRecords] = useState<AttendanceRecord[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchAttendanceRef = useRef(fetchAttendanceRecords);
  fetchAttendanceRef.current = fetchAttendanceRecords;
  const isBNRef = useRef(isBN);
  isBNRef.current = isBN;

  // Keep selected semester in sync when switching student profiles
  useEffect(() => {
    setSelectedSemester(defaultSemester);
    setSelectedSubjectKey('ALL');
  }, [currentStudent.id, currentStudent.rollNumber, defaultSemester]);

  const loadStudentAttendance = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const dept = currentStudent.department?.trim();
      const rows = await fetchAttendanceRef.current(
        dept ? { department: dept } : undefined
      );
      setRemoteRecords(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      setLoadError(
        err?.message ||
          (isBNRef.current
            ? 'সার্ভার থেকে হাজিরার তথ্য লোড করা যায়নি।'
            : 'Could not load attendance records from server.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [currentStudent.department]);

  useEffect(() => {
    void loadStudentAttendance();
  }, [loadStudentAttendance]);

  // Prefer fresh MongoDB records once fetched, falling back to context cache
  const sourceRecords = useMemo(() => {
    if (remoteRecords === null) return attendanceRecords || [];
    const byId = new Map<string, AttendanceRecord>();
    (attendanceRecords || []).forEach((r) => byId.set(r.id, r));
    remoteRecords.forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values());
  }, [remoteRecords, attendanceRecords]);

  // Resolve subject names across allocations, subjects, routines, and BTEB catalog
  const subjectCatalogMap = useMemo(() => {
    const map = new Map<string, { code: string; name: string; nameBn?: string }>();
    const addEntry = (code?: string, name?: string, nameBn?: string, key?: string) => {
      const subKey = buildClientSubjectKey(code, name, key);
      if (subKey === 'GENERAL') return;
      const existing = map.get(subKey);
      const displayCode = isDisplayableCode(code) ? normalizeDigits(code).trim().toUpperCase() : '';
      const displayName = String(name || '').trim();
      map.set(subKey, {
        code: existing?.code || displayCode,
        name: existing?.name || displayName || displayCode || subKey,
        nameBn: existing?.nameBn || nameBn || undefined,
      });
    };

    const btebList = getBtebSubjectsFor(
      currentStudent.department,
      selectedSemester === 'ALL' ? null : selectedSemester
    );
    btebList.forEach((s) => addEntry(s.code, s.name, s.nameBn));

    (subjects || []).forEach((s) => {
      if (
        (!s.department || matchesDepartment(s.department, currentStudent.department)) &&
        (selectedSemester === 'ALL' || !s.semester || matchesSemester(s.semester, selectedSemester))
      ) {
        addEntry(s.code, s.name);
      }
    });

    (routines || []).forEach((r) => {
      if (
        (!r.department || matchesDepartment(r.department, currentStudent.department)) &&
        (selectedSemester === 'ALL' || !r.semester || matchesSemester(r.semester, selectedSemester))
      ) {
        addEntry(r.subjectCode, r.subjectName);
      }
    });

    (teacherAssignments || []).forEach((a) => {
      if (
        matchesDepartment(a.departmentCode || a.department, currentStudent.department) &&
        (selectedSemester === 'ALL' || matchesSemester(a.semester, selectedSemester))
      ) {
        addEntry(a.subjectCode, a.subjectName, a.subjectNameBn);
      }
    });

    return map;
  }, [
    currentStudent.department,
    selectedSemester,
    subjects,
    routines,
    teacherAssignments,
  ]);

  const resolveSubjectDisplay = useCallback(
    (log: AttendanceRecord): { key: string; code: string; name: string } => {
      const key = buildClientSubjectKey(log.subjectCode, log.subjectName, log.subjectKey);
      const fromMap = subjectCatalogMap.get(key);
      const code = isDisplayableCode(log.subjectCode)
        ? normalizeDigits(log.subjectCode).trim().toUpperCase()
        : fromMap?.code || '';
      const rawName = String(log.subjectName || '').trim();
      const mapName = isBN && fromMap?.nameBn ? fromMap.nameBn : fromMap?.name;
      const name =
        (rawName && rawName.toUpperCase() !== code ? rawName : '') ||
        mapName ||
        code ||
        (isBN ? 'অনির্ধারিত বিষয়' : 'Unnamed Subject');
      return { key, code, name };
    },
    [subjectCatalogMap, isBN]
  );

  // 1. Strict Student + Department filter
  const studentDeptLogs = useMemo(() => {
    return sourceRecords
      .filter((rec) => {
        if (!matchesStudent(rec, currentStudent)) return false;
        const recDept = getRecordDepartment(rec);
        if (recDept && !matchesDepartment(recDept, currentStudent.department)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [sourceRecords, currentStudent]);

  // 2. Semester filter
  const semesterLogs = useMemo(() => {
    if (selectedSemester === 'ALL') return studentDeptLogs;
    return studentDeptLogs.filter((rec) => {
      if (!rec.semester) return true;
      return matchesSemester(rec.semester, selectedSemester);
    });
  }, [studentDeptLogs, selectedSemester]);

  // 3. Subject breakdown (built from semesterLogs so clicking any subject filters daily logs)
  const subjectBreakdown = useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        code: string;
        name: string;
        present: number;
        late: number;
        absent: number;
        attended: number;
        total: number;
      }
    >();

    semesterLogs.forEach((log) => {
      const info = resolveSubjectDisplay(log);
      const entry = grouped.get(info.key) || {
        key: info.key,
        code: info.code,
        name: info.name,
        present: 0,
        late: 0,
        absent: 0,
        attended: 0,
        total: 0,
      };
      entry.total += 1;
      if (log.status === 'PRESENT') {
        entry.present += 1;
        entry.attended += 1;
      } else if (log.status === 'LATE') {
        entry.late += 1;
        entry.attended += 1;
      } else {
        entry.absent += 1;
      }
      grouped.set(info.key, entry);
    });

    return Array.from(grouped.values())
      .map((item) => ({
        ...item,
        percentage:
          item.total > 0 ? Number(((item.attended / item.total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [semesterLogs, resolveSubjectDisplay]);

  // Subject dropdown options: subjects with attendance logs + assigned subjects for student's dept/semester
  const subjectFilterOptions = useMemo(() => {
    const map = new Map<string, { key: string; code: string; name: string; count: number }>();

    subjectBreakdown.forEach((item) => {
      map.set(item.key, {
        key: item.key,
        code: item.code,
        name: item.name,
        count: item.total,
      });
    });

    (teacherAssignments || []).forEach((a) => {
      if (!matchesDepartment(a.departmentCode || a.department, currentStudent.department)) {
        return;
      }
      if (selectedSemester !== 'ALL' && !matchesSemester(a.semester, selectedSemester)) {
        return;
      }
      const key = buildClientSubjectKey(a.subjectCode, a.subjectName);
      if (key === 'GENERAL' || map.has(key)) return;
      map.set(key, {
        key,
        code: isDisplayableCode(a.subjectCode)
          ? normalizeDigits(a.subjectCode).trim().toUpperCase()
          : '',
        name: isBN && a.subjectNameBn ? a.subjectNameBn : a.subjectName || a.subjectCode,
        count: 0,
      });
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
  }, [subjectBreakdown, teacherAssignments, currentStudent.department, selectedSemester, isBN]);

  // 4. Logs filtered by Subject (used for KPI gauge)
  const subjectFilteredLogs = useMemo(() => {
    if (selectedSubjectKey === 'ALL') return semesterLogs;
    return semesterLogs.filter((log) => {
      const key = buildClientSubjectKey(log.subjectCode, log.subjectName, log.subjectKey);
      return key === selectedSubjectKey;
    });
  }, [semesterLogs, selectedSubjectKey]);

  // 5. Daily logs filtered by Subject + Status + Date
  const visibleLogs = useMemo(() => {
    return subjectFilteredLogs.filter((log) => {
      if (selectedStatus !== 'ALL' && log.status !== selectedStatus) return false;
      if (dateFilter && String(log.date || '').trim() !== dateFilter) return false;
      return true;
    });
  }, [subjectFilteredLogs, selectedStatus, dateFilter]);

  const stats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    subjectFilteredLogs.forEach((log) => {
      if (log.status === 'PRESENT') present += 1;
      else if (log.status === 'LATE') late += 1;
      else absent += 1;
    });
    return {
      present,
      late,
      absent,
      total: subjectFilteredLogs.length,
    };
  }, [subjectFilteredLogs]);

  const hasAttendanceMarked = subjectFilteredLogs.length > 0;
  const overallPercentage = hasAttendanceMarked
    ? computeAttendancePercentage(subjectFilteredLogs)
    : 0;
  const isEligible = overallPercentage >= 80;

  const studentDeptCode = extractDepartmentKey(currentStudent.department).toUpperCase() || currentStudent.department;
  const selectedSubjectMeta = subjectFilterOptions.find((o) => o.key === selectedSubjectKey);
  const hasActiveFilters =
    selectedSemester !== defaultSemester ||
    selectedSubjectKey !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    Boolean(dateFilter);

  const handleResetFilters = () => {
    setSelectedSemester(defaultSemester);
    setSelectedSubjectKey('ALL');
    setSelectedStatus('ALL');
    setDateFilter('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Student Context Strip */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'উপস্থিতির ইতিহাস ও বিষয়ভিত্তিক অনুপাত' : 'Attendance History & Subject Ratio'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isBN
              ? 'আপনার বিভাগ, সেমিস্টার ও বিষয় অনুযায়ী লাইভ হাজিরার হিসাব ও তারিখভিত্তিক লগ দেখুন।'
              : 'View your live attendance ratio and date-wise logs filtered by department, semester, and subject.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStudentAttendance()}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{isBN ? 'রিফ্রেশ করুন' : 'Refresh'}</span>
        </button>
      </div>

      {/* Student Identity Info Strip */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-indigo-200/70 bg-indigo-50/70 px-4 py-3 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
        <span className="inline-flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-200">
          <GraduationCap className="h-4 w-4" />
          {isBN ? `রোল: ${currentStudent.rollNumber}` : `Roll: ${currentStudent.rollNumber}`}
        </span>
        <span className="text-indigo-300 dark:text-indigo-700">•</span>
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          {isBN ? 'বিভাগ:' : 'Department:'}{' '}
          <strong className="text-slate-900 dark:text-white">{studentDeptCode}</strong>
        </span>
        <span className="text-indigo-300 dark:text-indigo-700">•</span>
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          {isBN ? 'বর্তমান সেমিস্টার:' : 'Semester:'}{' '}
          <strong className="text-slate-900 dark:text-white">
            {currentStudent.semester || (isBN ? 'নির্ধারিত নয়' : 'Not Set')}
          </strong>
        </span>
        {currentStudent.section && (
          <>
            <span className="text-indigo-300 dark:text-indigo-700">•</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isBN ? 'সেকশন:' : 'Section:'}{' '}
              <strong className="text-slate-900 dark:text-white">{currentStudent.section}</strong>
            </span>
          </>
        )}
      </div>

      {/* Error Banner */}
      {loadError && (
        <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadStudentAttendance()}
            className="self-start rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 sm:self-auto cursor-pointer"
          >
            {isBN ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}

      {/* Filters Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Filter className="h-3.5 w-3.5 text-indigo-500" />
            <span>{isBN ? 'হাজিরা ফিল্টার করুন' : 'Filter Attendance'}</span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>{isBN ? 'ফিল্টার রিসেট' : 'Reset Filters'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isBN ? 'সেমিস্টার' : 'Semester'}
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => {
                setSelectedSemester(e.target.value);
                setSelectedSubjectKey('ALL');
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isBN ? 'বিষয় / ক্লাস' : 'Subject / Class'}
            </label>
            <select
              value={selectedSubjectKey}
              onChange={(e) => setSelectedSubjectKey(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">
                {isBN ? 'সকল বিষয়' : 'All Subjects'}
              </option>
              {subjectFilterOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.code ? `${opt.code} — ${opt.name}` : opt.name}
                  {opt.count > 0 ? ` (${opt.count})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isBN ? 'স্ট্যাটাস' : 'Status'}
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as StatusFilter)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">{isBN ? 'সকল স্ট্যাটাস' : 'All Statuses'}</option>
              <option value="PRESENT">{isBN ? 'উপস্থিত (Present)' : 'Present'}</option>
              <option value="LATE">{isBN ? 'দেরি (Late)' : 'Late'}</option>
              <option value="ABSENT">{isBN ? 'অনুপস্থিত (Absent)' : 'Absent'}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isBN ? 'তারিখ (ঐচ্ছিক)' : 'Date (Optional)'}
            </label>
            <div className="relative flex items-center">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  aria-label={isBN ? 'তারিখ মুছুন' : 'Clear date'}
                  className="ml-1.5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Overall / Filtered Gauge Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-bold uppercase text-slate-400">
              {selectedSubjectMeta
                ? isBN
                  ? `${selectedSubjectMeta.name} — উপস্থিতির হার`
                  : `${selectedSubjectMeta.name} — Attendance Ratio`
                : selectedSemester === 'ALL'
                ? isBN
                  ? 'মোট গড় উপস্থিতির হার (সকল সেমিস্টার)'
                  : 'Total Attendance Average (All Semesters)'
                : isBN
                ? `${selectedSemester} — গড় উপস্থিতির হার`
                : `${selectedSemester} — Attendance Average`}
            </div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {hasAttendanceMarked ? `${overallPercentage.toFixed(1)}%` : '—'}
            </div>

            {!hasAttendanceMarked ? (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Clock className="h-4 w-4 shrink-0" />
                <span>
                  {isLoading
                    ? isBN
                      ? 'সার্ভার থেকে হাজিরা লোড হচ্ছে...'
                      : 'Loading attendance records from server...'
                    : selectedSubjectMeta
                    ? isBN
                      ? `${selectedSubjectMeta.name} বিষয়ে এখনো কোনো হাজিরা পাওয়া যায়নি।`
                      : `No attendance marked for ${selectedSubjectMeta.name} yet.`
                    : isBN
                    ? `রোল ${currentStudent.rollNumber} এর জন্য নির্বাচিত ফিল্টারে এখনো কোনো হাজিরা নেই।`
                    : `No attendance marked for Roll ${currentStudent.rollNumber} under the selected filters yet.`}
                </span>
              </div>
            ) : isEligible ? (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {isBN
                    ? 'সেমিস্টার ও মিডটার্ম পরীক্ষার জন্য উপযুক্ত'
                    : 'Eligible for Midterm & Semester Examinations'}
                </span>
              </div>
            ) : (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {isBN
                    ? 'উপস্থিতি ৮০% এর নিচে — নিয়মিত ক্লাসে উপস্থিত থাকুন'
                    : 'Below 80% threshold — please attend upcoming classes regularly'}
                </span>
              </div>
            )}
          </div>

          <div className="w-full space-y-2.5 sm:w-72">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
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
                style={{
                  width: `${
                    hasAttendanceMarked ? Math.min(100, Math.max(0, overallPercentage)) : 0
                  }%`,
                }}
              />
            </div>

            <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
              <div className="rounded-xl bg-slate-50 py-1.5 dark:bg-slate-800/70">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {stats.total}
                </div>
                <div className="text-[10px] font-medium text-slate-500">
                  {isBN ? 'মোট' : 'Total'}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 py-1.5 dark:bg-emerald-950/40">
                <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  {stats.present}
                </div>
                <div className="text-[10px] font-medium text-emerald-600/80 dark:text-emerald-400">
                  {isBN ? 'উপস্থিত' : 'Present'}
                </div>
              </div>
              <div className="rounded-xl bg-amber-50 py-1.5 dark:bg-amber-950/40">
                <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
                  {stats.late}
                </div>
                <div className="text-[10px] font-medium text-amber-600/80 dark:text-amber-400">
                  {isBN ? 'দেরি' : 'Late'}
                </div>
              </div>
              <div className="rounded-xl bg-rose-50 py-1.5 dark:bg-rose-950/40">
                <div className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
                  {stats.absent}
                </div>
                <div className="text-[10px] font-medium text-rose-600/80 dark:text-rose-400">
                  {isBN ? 'অনুপস্থিত' : 'Absent'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subject Breakdown */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BookOpen className="h-4 w-4 text-indigo-500" />
            <span>
              {isBN
                ? `বিষয়ভিত্তিক উপস্থিতির অনুপাত (${subjectBreakdown.length})`
                : `Subject-Wise Attendance Ratio (${subjectBreakdown.length})`}
            </span>
          </h2>
          {selectedSubjectKey !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedSubjectKey('ALL')}
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
            >
              {isBN ? 'সকল বিষয় দেখুন' : 'Show all subjects'}
            </button>
          )}
        </div>

        {subjectBreakdown.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50">
            <Calendar className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            {isBN
              ? 'নির্বাচিত বিভাগ ও সেমিস্টারে এখনো কোনো বিষয়ের ক্লাস হাজিরা রেকর্ড করা হয়নি।'
              : 'No subject attendance records marked for your department and selected semester yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjectBreakdown.map((sub) => {
              const isSelected = selectedSubjectKey === sub.key;
              return (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() =>
                    setSelectedSubjectKey(isSelected ? 'ALL' : sub.key)
                  }
                  className={`rounded-2xl border p-4 text-left shadow-sm transition cursor-pointer ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200/80 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {sub.code || (isBN ? 'ক্লাস' : 'CLASS')}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {isSelected
                        ? isBN
                          ? 'নির্বাচিত'
                          : 'Selected'
                        : isBN
                        ? 'ফিল্টার করতে ক্লিক করুন'
                        : 'Click to filter'}
                    </span>
                  </div>
                  <h3 className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                    {sub.name}
                  </h3>
                  <div className="mt-3 flex items-baseline justify-between text-xs tabular-nums">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {sub.percentage}%
                    </span>
                    <span className="font-mono text-slate-400">
                      {sub.attended}/{sub.total} {isBN ? 'ক্লাস' : 'Classes'}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        sub.percentage >= 80
                          ? 'bg-emerald-500'
                          : sub.percentage >= 65
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, sub.percentage)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      P: {sub.present}
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      L: {sub.late}
                    </span>
                    <span className="text-rose-600 dark:text-rose-400">
                      A: {sub.absent}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Daily Logs Table */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {isBN
              ? `দৈনিক উপস্থিতি লগ (${visibleLogs.length})`
              : `Daily Attendance Logs (${visibleLogs.length})`}
          </h2>
          {selectedSubjectMeta && (
            <span className="rounded-lg bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {selectedSubjectMeta.code
                ? `${selectedSubjectMeta.code} • ${selectedSubjectMeta.name}`
                : selectedSubjectMeta.name}
            </span>
          )}
        </div>

        {visibleLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            {hasActiveFilters
              ? isBN
                ? 'নির্বাচিত ফিল্টারে কোনো দৈনিক লগ পাওয়া যায়নি।'
                : 'No daily logs match the selected filters.'
              : isBN
              ? 'কোনো দৈনিক লগ পাওয়া যায়নি।'
              : 'No daily logs recorded yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleLogs.map((log) => {
              const info = resolveSubjectDisplay(log);
              return (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {info.code && (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {info.code}
                        </span>
                      )}
                      <span className="font-bold text-slate-900 dark:text-white">
                        {info.name}
                      </span>
                      {selectedSemester === 'ALL' && log.semester && (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {log.semester}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Calendar className="h-3 w-3" />
                        {log.date}
                      </span>
                      {log.markedByTeacherName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3 w-3" />
                          {log.markedByTeacherName}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`self-start rounded-full px-2.5 py-0.5 text-[10px] font-bold sm:self-auto shrink-0 ${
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
