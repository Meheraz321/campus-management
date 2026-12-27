import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { UserAvatar } from '../common/UserAvatar';
import {
  AttendanceDateSummary,
  AttendanceRecord,
  TeacherClassAssignment,
} from '../../types';
import {
  SEMESTER_OPTIONS,
  extractDepartmentKey,
  extractSemesterNumber,
  matchesDepartment,
  matchesSemester,
  matchesStudent,
  normalizeDigits,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { BTEB_TECH_CATALOG } from '../../utils/btebCurriculum';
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
  ClipboardCheck,
  History,
  Download,
  Edit3,
  ShieldCheck,
  Calendar,
  BookOpen,
  GraduationCap,
  Layers,
  RefreshCw,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';

const SECTION_OPTIONS = ['ALL', 'A', 'B', 'C', 'D'] as const;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatReadableDate(iso: string, isBN: boolean): string {
  if (!ISO_DATE_REGEX.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return iso;
  try {
    return dt.toLocaleDateString(isBN ? 'bn-BD' : 'en-US', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return iso;
  }
}

function getAllocationSubjectKey(a: { subjectCode?: string; subjectName?: string }): string {
  const code = normalizeDigits(String(a.subjectCode || ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-');
  if (code && code !== 'GENERAL' && code !== 'NONE' && code !== 'N/A') return code;
  const slug = String(a.subjectName || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return slug ? `SUB_${slug}` : 'GENERAL';
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

interface SessionSummary {
  key: string;
  date: string;
  department: string;
  departmentCode: string;
  semester: string;
  subjectCode: string;
  subjectKey: string;
  subjectName: string;
  section: string;
  allocationId?: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  percentage: number;
  markedByTeacherName: string;
  updatedAt: string;
}

export const AttendanceMarker: React.FC = () => {
  const {
    students,
    departments,
    attendanceRecords,
    teacherAssignments,
    pendingAttendanceTarget,
    clearPendingAttendanceTarget,
    fetchTeacherAllocations,
    fetchAttendanceRecords,
    fetchAttendanceDates,
    addAttendance,
    setActiveTab,
    currentTeacher,
    hodUser,
    adminUser,
    principalUser,
    role,
    language,
  } = useApp();

  const isBN = language === 'BN';
  const isTeacherOnly = role === 'TEACHER';
  const departmentList = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const activeStaffId =
    role === 'TEACHER'
      ? currentTeacher.id || currentTeacher.userId || 'teacher'
      : role === 'HOD'
        ? hodUser.id || hodUser.userId || 'hod'
        : role === 'PRINCIPAL'
          ? principalUser.id || principalUser.userId || 'principal'
          : adminUser.id || adminUser.userId || 'admin';

  const activeStaffName =
    role === 'TEACHER'
      ? currentTeacher.name
      : role === 'HOD'
        ? hodUser.name
        : role === 'PRINCIPAL'
          ? principalUser.name
          : adminUser.name;

  // Refs for stable mount fetches (avoids infinite refetch loops)
  const fetchAllocationsRef = useRef(fetchTeacherAllocations);
  const fetchAttendanceRef = useRef(fetchAttendanceRecords);
  const fetchDatesRef = useRef(fetchAttendanceDates);
  const isBNRef = useRef(isBN);
  fetchAllocationsRef.current = fetchTeacherAllocations;
  fetchAttendanceRef.current = fetchAttendanceRecords;
  fetchDatesRef.current = fetchAttendanceDates;
  isBNRef.current = isBN;

  const [viewMode, setViewMode] = useState<'mark' | 'history'>('mark');
  const [showAllDeptsForHod, setShowAllDeptsForHod] = useState(false);

  // Loading & error states for allocations
  const [isLoadingAllocations, setIsLoadingAllocations] = useState(true);
  const [allocationsError, setAllocationsError] = useState('');

  // Cascading allocation selection state
  const [selectedDeptCode, setSelectedDeptCode] = useState<string>('');
  const [selectedSemester, setSelectedSemester] = useState<string>('');
  const [selectedAllocationId, setSelectedAllocationId] = useState<string>('');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalIsoDate(0));
  const [rollSearch, setRollSearch] = useState<string>('');

  // Loaded date-specific attendance records from MongoDB
  const [savedSlotRecords, setSavedSlotRecords] = useState<AttendanceRecord[]>([]);
  const [isLoadingSlot, setIsLoadingSlot] = useState(false);
  const [slotLoadError, setSlotLoadError] = useState('');
  const [savedDates, setSavedDates] = useState<AttendanceDateSummary[]>([]);

  // Live marking state
  const [attendanceMap, setAttendanceMap] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'LATE'>>({});
  const [originalSavedMap, setOriginalSavedMap] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'LATE'>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'created' | 'updated'; text: string } | null>(null);
  const [saveError, setSaveError] = useState('');

  // History state
  const [historyRecords, setHistoryRecords] = useState<AttendanceRecord[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [histDept, setHistDept] = useState<string>('ALL');
  const [histSemester, setHistSemester] = useState<string>('ALL');
  const [histSearch, setHistSearch] = useState<string>('');
  const [histFromDate, setHistFromDate] = useState<string>('');
  const [histToDate, setHistToDate] = useState<string>('');

  // Track pending jump target to apply once allocations are loaded
  const [queuedJumpTarget, setQueuedJumpTarget] = useState<typeof pendingAttendanceTarget>(null);

  const loadAllocations = useCallback(async () => {
    setIsLoadingAllocations(true);
    setAllocationsError('');
    try {
      await fetchAllocationsRef.current();
    } catch (err: any) {
      setAllocationsError(
        err?.message ||
          (isBNRef.current
            ? 'ক্লাস বণ্টনের তালিকা লোড করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not load class allocations from MongoDB. Please retry.')
      );
    } finally {
      setIsLoadingAllocations(false);
    }
  }, []);

  useEffect(() => {
    loadAllocations();
  }, [loadAllocations]);

  // Queue one-click jump target from TeacherClassAllocation / Dashboard
  useEffect(() => {
    if (!pendingAttendanceTarget) return;
    setQueuedJumpTarget(pendingAttendanceTarget);
    setViewMode('mark');
    setSaveError('');
    setSaveMessage(null);
    clearPendingAttendanceTarget();
  }, [pendingAttendanceTarget, clearPendingAttendanceTarget]);

  // Filter allocations available to the logged-in user
  const availableAllocations = useMemo<TeacherClassAssignment[]>(() => {
    const all = Array.isArray(teacherAssignments) ? teacherAssignments : [];
    const sorted = [...all].sort((a, b) => {
      if (a.isConfirmed !== b.isConfirmed) return a.isConfirmed ? -1 : 1;
      const dCmp = (a.departmentCode || '').localeCompare(b.departmentCode || '');
      if (dCmp !== 0) return dCmp;
      const sCmp = (extractSemesterNumber(a.semester) || 99) - (extractSemesterNumber(b.semester) || 99);
      if (sCmp !== 0) return sCmp;
      return (a.subjectName || '').localeCompare(b.subjectName || '');
    });

    if (isTeacherOnly) {
      const ids = new Set(
        [currentTeacher.id, currentTeacher.userId].filter(Boolean).map((v) => String(v).trim())
      );
      const email = String(currentTeacher.email || '').trim().toLowerCase();
      return sorted.filter(
        (a) =>
          ids.has(String(a.teacherId || '').trim()) ||
          (email && String(a.teacherEmail || '').trim().toLowerCase() === email)
      );
    }

    if (role === 'HOD' && hodUser.department && !showAllDeptsForHod) {
      const own = sorted.filter((a) => matchesDepartment(a.departmentCode || a.department, hodUser.department));
      return own.length > 0 ? own : sorted;
    }

    return sorted;
  }, [teacherAssignments, isTeacherOnly, currentTeacher, role, hodUser.department, showAllDeptsForHod]);

  // Helper to get clean dept code & display name
  const getDeptMeta = useCallback(
    (rawDept: string) => {
      const code = (extractDepartmentKey(rawDept) || rawDept || '').toUpperCase();
      if (code in BTEB_TECH_CATALOG) {
        const meta = BTEB_TECH_CATALOG[code as keyof typeof BTEB_TECH_CATALOG];
        return { code: meta.shortCode, name: isBN ? meta.nameBn : meta.name };
      }
      const dbMatch = departmentList.find(
        (d) => matchesDepartment(d.code, code) || matchesDepartment(d.name, rawDept)
      );
      return {
        code: dbMatch?.code || code,
        name: dbMatch?.name || rawDept,
      };
    },
    [departmentList, isBN]
  );

  // 1. Unique Departments from allocations
  const allocatedDepartments = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();
    availableAllocations.forEach((a) => {
      const code = (extractDepartmentKey(a.departmentCode || a.department) || a.departmentCode || '').toUpperCase();
      if (!code) return;
      const existing = map.get(code);
      if (existing) {
        existing.count += 1;
      } else {
        const meta = getDeptMeta(code);
        map.set(code, { code, name: meta.name, count: 1 });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [availableAllocations, getDeptMeta]);

  // 2. Unique Semesters from allocations in selected department
  const allocatedSemesters = useMemo(() => {
    if (!selectedDeptCode) return [];
    const seen = new Map<number, string>();
    availableAllocations.forEach((a) => {
      const code = (extractDepartmentKey(a.departmentCode || a.department) || a.departmentCode || '').toUpperCase();
      if (code !== selectedDeptCode) return;
      const semNum = extractSemesterNumber(a.semester);
      if (semNum && !seen.has(semNum)) {
        seen.set(semNum, a.semester);
      }
    });
    return Array.from(seen.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, label]) => label);
  }, [availableAllocations, selectedDeptCode]);

  // 3. Allocated Subject/Classes for selected Department + Semester
  const allocatedClassesForSlot = useMemo(() => {
    if (!selectedDeptCode || !selectedSemester) return [];
    return availableAllocations.filter((a) => {
      const code = (extractDepartmentKey(a.departmentCode || a.department) || a.departmentCode || '').toUpperCase();
      return code === selectedDeptCode && matchesSemester(a.semester, selectedSemester);
    });
  }, [availableAllocations, selectedDeptCode, selectedSemester]);

  // Active selected allocation object
  const activeAllocation = useMemo<TeacherClassAssignment | null>(() => {
    if (!selectedAllocationId) return null;
    return availableAllocations.find((a) => a.id === selectedAllocationId) || null;
  }, [availableAllocations, selectedAllocationId]);

  // Apply queued jump target once allocations are ready
  useEffect(() => {
    if (!queuedJumpTarget || availableAllocations.length === 0) return;
    const t = queuedJumpTarget;
    let matched: TeacherClassAssignment | undefined;
    if (t.allocationId) {
      matched = availableAllocations.find((a) => a.id === t.allocationId);
    }
    if (!matched) {
      const tDept = extractDepartmentKey(t.department);
      const tCode = String(t.subjectCode || '').trim().toUpperCase();
      const tName = String(t.subjectName || '').trim().toLowerCase();
      matched = availableAllocations.find((a) => {
        const aDept = extractDepartmentKey(a.departmentCode || a.department);
        if (tDept && aDept !== tDept) return false;
        if (t.semester && !matchesSemester(a.semester, t.semester)) return false;
        if (tCode && String(a.subjectCode || '').trim().toUpperCase() === tCode) return true;
        if (!tCode && tName && String(a.subjectName || '').trim().toLowerCase() === tName) return true;
        return false;
      });
    }

    if (matched) {
      const mDept = (extractDepartmentKey(matched.departmentCode || matched.department) || matched.departmentCode).toUpperCase();
      setSelectedDeptCode(mDept);
      setSelectedSemester(matched.semester);
      setSelectedAllocationId(matched.id);
      setSelectedSection(t.section || matched.group || matched.section || 'ALL');
    }
    if (t.date && ISO_DATE_REGEX.test(t.date)) {
      setSelectedDate(t.date);
    }
    setQueuedJumpTarget(null);
  }, [queuedJumpTarget, availableAllocations]);

  // Keep cascading selection valid whenever availableAllocations changes
  useEffect(() => {
    if (availableAllocations.length === 0) {
      setSelectedDeptCode('');
      setSelectedSemester('');
      setSelectedAllocationId('');
      return;
    }
    if (!selectedDeptCode || !allocatedDepartments.some((d) => d.code === selectedDeptCode)) {
      const first = availableAllocations[0];
      const dCode = (extractDepartmentKey(first.departmentCode || first.department) || first.departmentCode).toUpperCase();
      setSelectedDeptCode(dCode);
      setSelectedSemester(first.semester);
      setSelectedAllocationId(first.id);
      setSelectedSection(first.group || first.section || 'ALL');
    }
  }, [availableAllocations, allocatedDepartments, selectedDeptCode]);

  useEffect(() => {
    if (!selectedDeptCode || allocatedSemesters.length === 0) return;
    if (!selectedSemester || !allocatedSemesters.some((s) => matchesSemester(s, selectedSemester))) {
      setSelectedSemester(allocatedSemesters[0]);
    }
  }, [selectedDeptCode, allocatedSemesters, selectedSemester]);

  useEffect(() => {
    if (!selectedDeptCode || !selectedSemester) return;
    if (allocatedClassesForSlot.length === 0) {
      setSelectedAllocationId('');
      return;
    }
    if (!selectedAllocationId || !allocatedClassesForSlot.some((a) => a.id === selectedAllocationId)) {
      const first = allocatedClassesForSlot[0];
      setSelectedAllocationId(first.id);
      setSelectedSection(first.group || first.section || 'ALL');
    }
  }, [selectedDeptCode, selectedSemester, allocatedClassesForSlot, selectedAllocationId]);

  const activeSubjectKey = useMemo(() => {
    if (!activeAllocation) return '';
    return getAllocationSubjectKey(activeAllocation);
  }, [activeAllocation]);

  const activeDeptMeta = useMemo(() => {
    return getDeptMeta(activeAllocation?.departmentCode || selectedDeptCode);
  }, [activeAllocation, selectedDeptCode, getDeptMeta]);

  const activeSubjectLabel = useMemo(() => {
    if (!activeAllocation) return '';
    return isBN && activeAllocation.subjectNameBn
      ? activeAllocation.subjectNameBn
      : activeAllocation.subjectName;
  }, [activeAllocation, isBN]);

  // Load saved attendance dates for the selected class
  const loadSavedDatesForClass = useCallback(async (alloc: TeacherClassAssignment | null) => {
    if (!alloc) {
      setSavedDates([]);
      return;
    }
    try {
      const list = await fetchDatesRef.current({
        department: alloc.departmentCode || alloc.department,
        semester: alloc.semester,
        subjectCode: alloc.subjectCode || undefined,
        subjectName: !alloc.subjectCode ? alloc.subjectName : undefined,
      });
      setSavedDates(list);
    } catch {
      setSavedDates([]);
    }
  }, []);

  useEffect(() => {
    loadSavedDatesForClass(activeAllocation);
  }, [activeAllocation, loadSavedDatesForClass]);

  // Load previously saved attendance records from MongoDB whenever class or date changes
  const loadSlotFromDb = useCallback(async (alloc: TeacherClassAssignment | null, dateStr: string) => {
    if (!alloc || !ISO_DATE_REGEX.test(dateStr)) {
      setSavedSlotRecords([]);
      setSlotLoadError('');
      return;
    }
    setIsLoadingSlot(true);
    setSlotLoadError('');
    try {
      const records = await fetchAttendanceRef.current({
        department: alloc.departmentCode || alloc.department,
        semester: alloc.semester,
        subjectCode: alloc.subjectCode || undefined,
        subjectName: !alloc.subjectCode ? alloc.subjectName : undefined,
        date: dateStr,
      });
      setSavedSlotRecords(records);
    } catch (err: any) {
      setSavedSlotRecords([]);
      setSlotLoadError(
        err?.message ||
          (isBNRef.current
            ? 'এই তারিখের সংরক্ষিত হাজিরা লোড করা যায়নি।'
            : 'Could not load saved attendance for this date.')
      );
    } finally {
      setIsLoadingSlot(false);
    }
  }, []);

  useEffect(() => {
    loadSlotFromDb(activeAllocation, selectedDate);
  }, [activeAllocation, selectedDate, loadSlotFromDb]);

  // Students matching the selected allocated class
  const filteredStudents = useMemo(() => {
    if (!activeAllocation) return [];
    const q = normalizeDigits(rollSearch).trim().toLowerCase();
    return (students || [])
      .filter((s) => {
        if (!matchesDepartment(s.department, selectedDeptCode)) return false;
        if (!matchesSemester(s.semester, selectedSemester)) return false;
        if (selectedSection !== 'ALL' && s.section && s.section.trim().toUpperCase() !== selectedSection) {
          return false;
        }
        if (q) {
          const matchesRoll = normalizeDigits(s.rollNumber || '').toLowerCase().includes(q);
          const matchesName = (s.name || '').toLowerCase().includes(q);
          if (!matchesRoll && !matchesName) return false;
        }
        return true;
      })
      .sort((a, b) =>
        normalizeDigits(a.rollNumber).localeCompare(normalizeDigits(b.rollNumber), undefined, {
          numeric: true,
        })
      );
  }, [students, activeAllocation, selectedDeptCode, selectedSemester, selectedSection, rollSearch]);

  // Sync attendanceMap from MongoDB saved records (fallback to context cache only while idle)
  useEffect(() => {
    const nextMap: Record<string, 'PRESENT' | 'ABSENT' | 'LATE'> = {};
    const nextOriginal: Record<string, 'PRESENT' | 'ABSENT' | 'LATE'> = {};
    filteredStudents.forEach((st) => {
      const existing = savedSlotRecords.find((rec) => matchesStudent(rec, st));
      if (existing) {
        nextMap[st.id] = existing.status;
        nextOriginal[st.id] = existing.status;
      } else {
        nextMap[st.id] = 'PRESENT';
      }
    });
    setAttendanceMap(nextMap);
    setOriginalSavedMap(nextOriginal);
  }, [filteredStudents, savedSlotRecords]);

  const savedStudentCount = useMemo(
    () => filteredStudents.filter((st) => Boolean(originalSavedMap[st.id])).length,
    [filteredStudents, originalSavedMap]
  );

  const modifiedCount = useMemo(
    () =>
      filteredStudents.filter(
        (st) => originalSavedMap[st.id] && attendanceMap[st.id] && attendanceMap[st.id] !== originalSavedMap[st.id]
      ).length,
    [filteredStudents, originalSavedMap, attendanceMap]
  );

  const lastSavedInfo = useMemo(() => {
    if (savedSlotRecords.length === 0) return null;
    let latestTeacher = '';
    let latestUpdated = '';
    savedSlotRecords.forEach((r) => {
      if (r.markedByTeacherName && !latestTeacher) latestTeacher = r.markedByTeacherName;
      const ts = r.updatedAt || r.createdAt || '';
      if (ts && ts > latestUpdated) latestUpdated = ts;
    });
    return { teacherName: latestTeacher, updatedAt: latestUpdated };
  }, [savedSlotRecords]);

  const presentCount = filteredStudents.filter((s) => (attendanceMap[s.id] || 'PRESENT') === 'PRESENT').length;
  const absentCount = filteredStudents.filter((s) => attendanceMap[s.id] === 'ABSENT').length;
  const lateCount = filteredStudents.filter((s) => attendanceMap[s.id] === 'LATE').length;
  const livePercentage =
    filteredStudents.length > 0
      ? Number((((presentCount + lateCount) / filteredStudents.length) * 100).toFixed(1))
      : 0;

  const handleApplyAllocation = (cls: TeacherClassAssignment) => {
    const code = (extractDepartmentKey(cls.departmentCode || cls.department) || cls.departmentCode).toUpperCase();
    setSelectedDeptCode(code);
    setSelectedSemester(cls.semester);
    setSelectedAllocationId(cls.id);
    setSelectedSection(cls.group || cls.section || 'ALL');
    setSaveError('');
    setSaveMessage(null);
  };

  const handleStatusChange = (studentId: string, status: 'PRESENT' | 'ABSENT' | 'LATE') => {
    setAttendanceMap((prev) => ({ ...prev, [studentId]: status }));
    setSaveMessage(null);
  };

  const markAll = (status: 'PRESENT' | 'ABSENT') => {
    const updated: Record<string, 'PRESENT' | 'ABSENT' | 'LATE'> = {};
    filteredStudents.forEach((s) => {
      updated[s.id] = status;
    });
    setAttendanceMap(updated);
    setSaveMessage(null);
  };

  const handleSave = async () => {
    if (!activeAllocation) {
      setSaveError(
        isBN
          ? 'প্রথমে আপনার বরাদ্দকৃত বিভাগ, সেমিস্টার ও বিষয় নির্বাচন করুন।'
          : 'Please select an assigned Department, Semester, and Subject/Class first.'
      );
      return;
    }
    if (!ISO_DATE_REGEX.test(selectedDate)) {
      setSaveError(
        isBN ? 'সঠিক তারিখ নির্বাচন করুন (YYYY-MM-DD)।' : 'Please select a valid date (YYYY-MM-DD).'
      );
      return;
    }
    if (filteredStudents.length === 0) {
      setSaveError(
        isBN
          ? 'এই ক্লাসে কোনো শিক্ষার্থী পাওয়া যায়নি।'
          : 'No registered students match the selected class filters.'
      );
      return;
    }

    setIsSaving(true);
    setSaveError('');
    setSaveMessage(null);
    try {
      const payload = filteredStudents.map((s) => ({
        studentId: s.id,
        studentName: s.name,
        rollNumber: s.rollNumber,
        subjectCode: activeAllocation.subjectCode || '',
        subjectName: activeAllocation.subjectName,
        department: activeAllocation.department || activeDeptMeta.name,
        departmentCode: activeDeptMeta.code,
        semester: activeAllocation.semester,
        section: selectedSection !== 'ALL' ? selectedSection : s.section || 'ALL',
        shift: activeAllocation.shift || undefined,
        allocationId: activeAllocation.id,
        date: selectedDate,
        status: attendanceMap[s.id] || 'PRESENT',
        markedByTeacherId: activeStaffId,
        markedByTeacherName: activeStaffName || 'Faculty',
      }));

      const result = await addAttendance(payload);
      setSavedSlotRecords(result.records);

      const isPureUpdate = result.updatedCount > 0 && result.createdCount === 0;
      const subText = activeAllocation.subjectCode
        ? `${activeAllocation.subjectCode} (${activeSubjectLabel})`
        : activeSubjectLabel;

      setSaveMessage({
        kind: isPureUpdate ? 'updated' : 'created',
        text: isPureUpdate
          ? isBN
            ? `${activeDeptMeta.code} • ${activeAllocation.semester} • ${subText} (${selectedDate}) এর সংরক্ষিত হাজিরা আপডেট করা হয়েছে (${result.updatedCount} জন — কোনো ডুপ্লিকেট হয়নি)।`
            : `Updated ${result.updatedCount} existing attendance record(s) for ${activeDeptMeta.code} • ${activeAllocation.semester} • ${subText} on ${selectedDate} (no duplicates created).`
          : isBN
            ? `${activeDeptMeta.code} • ${activeAllocation.semester} • ${subText} (${selectedDate}) এর হাজিরা সফলভাবে MongoDB-তে সংরক্ষিত হয়েছে (${result.createdCount} নতুন, ${result.updatedCount} আপডেট)।`
            : `Saved attendance for ${activeDeptMeta.code} • ${activeAllocation.semester} • ${subText} on ${selectedDate} (${result.createdCount} new, ${result.updatedCount} updated).`,
      });

      // Refresh saved date chips for this class
      loadSavedDatesForClass(activeAllocation);
    } catch (err: any) {
      setSaveError(
        err?.message ||
          (isBN
            ? 'হাজিরা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not save attendance to MongoDB. Please try again.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Load history from MongoDB when switching to History tab
  const loadHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError('');
    try {
      const list = await fetchAttendanceRef.current();
      setHistoryRecords(list);
    } catch (err: any) {
      setHistoryError(
        err?.message ||
          (isBNRef.current
            ? 'সংরক্ষিত হাজিরার ইতিহাস লোড করা যায়নি।'
            : 'Could not load attendance history from MongoDB.')
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'history') {
      loadHistory();
    }
  }, [viewMode, loadHistory]);

  const effectiveHistoryRecords = viewMode === 'history' && historyRecords.length > 0 ? historyRecords : attendanceRecords;

  const sessionSummaries = useMemo<SessionSummary[]>(() => {
    const groups = new Map<string, SessionSummary>();
    const studentById = new Map<string, (typeof students)[number]>();
    (students || []).forEach((st) => studentById.set(st.id, st));

    (effectiveHistoryRecords || []).forEach((rec) => {
      const st = studentById.get(rec.studentId);
      const dept = rec.department || st?.department || 'Unknown';
      const deptCode = (rec.departmentCode || extractDepartmentKey(dept) || 'GEN').toUpperCase();
      const sem = rec.semester || st?.semester || 'Unknown';
      const subKey = rec.subjectKey || getAllocationSubjectKey(rec);
      const section = rec.section || st?.section || 'ALL';
      const key = `${rec.date}__${deptCode}__${sem}__${subKey}__${section}`;

      const entry = groups.get(key) || {
        key,
        date: rec.date || '',
        department: dept,
        departmentCode: deptCode,
        semester: sem,
        subjectCode: rec.subjectCode || '',
        subjectKey: subKey,
        subjectName: rec.subjectName || rec.subjectCode || subKey,
        section,
        allocationId: rec.allocationId,
        present: 0,
        absent: 0,
        late: 0,
        total: 0,
        percentage: 0,
        markedByTeacherName: rec.markedByTeacherName || '',
        updatedAt: rec.updatedAt || rec.createdAt || '',
      };
      if (rec.subjectName && (!entry.subjectName || entry.subjectName === entry.subjectCode)) {
        entry.subjectName = rec.subjectName;
      }
      if (rec.markedByTeacherName && !entry.markedByTeacherName) {
        entry.markedByTeacherName = rec.markedByTeacherName;
      }
      const ts = rec.updatedAt || rec.createdAt || '';
      if (ts && ts > entry.updatedAt) entry.updatedAt = ts;
      entry.total += 1;
      if (rec.status === 'PRESENT') entry.present += 1;
      else if (rec.status === 'LATE') entry.late += 1;
      else entry.absent += 1;
      entry.percentage =
        entry.total > 0 ? Number((((entry.present + entry.late) / entry.total) * 100).toFixed(1)) : 0;
      groups.set(key, entry);
    });

    const q = histSearch.trim().toLowerCase();
    return Array.from(groups.values())
      .filter((s) => {
        if (
          histDept !== 'ALL' &&
          !matchesDepartment(s.department, histDept) &&
          !matchesDepartment(s.departmentCode, histDept)
        ) {
          return false;
        }
        if (histSemester !== 'ALL' && !matchesSemester(s.semester, histSemester)) return false;
        if (histFromDate && s.date < histFromDate) return false;
        if (histToDate && s.date > histToDate) return false;
        if (q) {
          const hay = `${s.subjectCode} ${s.subjectName} ${s.departmentCode} ${s.department} ${s.semester} ${s.markedByTeacherName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.departmentCode.localeCompare(b.departmentCode));
  }, [effectiveHistoryRecords, students, histDept, histSemester, histSearch, histFromDate, histToDate]);

  const handleLoadSessionToEdit = (session: SessionSummary) => {
    let matched = session.allocationId
      ? availableAllocations.find((a) => a.id === session.allocationId)
      : undefined;
    if (!matched) {
      matched = availableAllocations.find((a) => {
        const aDept = (extractDepartmentKey(a.departmentCode || a.department) || a.departmentCode).toUpperCase();
        if (aDept !== session.departmentCode) return false;
        if (!matchesSemester(a.semester, session.semester)) return false;
        return getAllocationSubjectKey(a) === session.subjectKey;
      });
    }
    if (matched) {
      handleApplyAllocation(matched);
      setSelectedDate(session.date);
      setViewMode('mark');
      setSaveError('');
      setSaveMessage(null);
      return;
    }
    setSaveError(
      isBN
        ? 'এই সেশনের ক্লাসটি আপনার বরাদ্দকৃত তালিকায় নেই। প্রথমে Class Allocation থেকে যুক্ত করুন।'
        : 'This class is not in your assigned allocations. Please assign it in Class Allocation first to edit.'
    );
    setViewMode('mark');
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Department Code',
      'Department',
      'Semester',
      'Section',
      'Subject Code',
      'Subject Name',
      'Roll Number',
      'Student Name',
      'Status',
      'Marked By Teacher',
    ];
    const studentById = new Map<string, (typeof students)[number]>();
    (students || []).forEach((st) => studentById.set(st.id, st));
    const q = histSearch.trim().toLowerCase();

    const rows = (effectiveHistoryRecords || [])
      .filter((rec) => {
        const st = studentById.get(rec.studentId);
        const dept = rec.department || st?.department || '';
        const deptCode = (rec.departmentCode || extractDepartmentKey(dept) || '').toUpperCase();
        const sem = rec.semester || st?.semester || '';
        if (histDept !== 'ALL' && !matchesDepartment(dept, histDept) && !matchesDepartment(deptCode, histDept)) {
          return false;
        }
        if (histSemester !== 'ALL' && !matchesSemester(sem, histSemester)) return false;
        if (histFromDate && rec.date < histFromDate) return false;
        if (histToDate && rec.date > histToDate) return false;
        if (q) {
          const hay = `${rec.subjectCode} ${rec.subjectName || ''} ${deptCode} ${dept} ${sem} ${rec.rollNumber} ${rec.studentName} ${rec.markedByTeacherName || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          normalizeDigits(a.rollNumber).localeCompare(normalizeDigits(b.rollNumber), undefined, {
            numeric: true,
          })
      )
      .map((rec) => {
        const st = studentById.get(rec.studentId);
        const dept = rec.department || st?.department || '';
        const deptCode = (rec.departmentCode || extractDepartmentKey(dept) || '').toUpperCase();
        const sem = rec.semester || st?.semester || '';
        const sec = rec.section || st?.section || 'ALL';
        return [
          rec.date,
          deptCode,
          dept,
          sem,
          sec,
          rec.subjectCode || '',
          rec.subjectName || rec.subjectCode || '',
          rec.rollNumber,
          rec.studentName,
          rec.status,
          rec.markedByTeacherName || '',
        ]
          .map(escapeCsvCell)
          .join(',');
      });

    const csv = '\uFEFF' + [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-report-${getLocalIsoDate(0)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'তারিখভিত্তিক ক্লাস হাজিরা রেজিস্টার' : 'Attendance Register'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isBN
              ? 'বরাদ্দকৃত বিভাগ, সেমিস্টার ও বিষয় নির্বাচন করে তারিখ অনুযায়ী (YYYY-MM-DD) হাজিরা MongoDB-তে সংরক্ষণ ও এডিট করুন।'
              : 'Select your assigned Department, Semester, and Subject/Class, then mark and save attendance by date (YYYY-MM-DD) to MongoDB.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('class_allocations')}
            className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60 cursor-pointer"
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>{isBN ? 'ক্লাস বণ্টন' : 'Class Allocation'}</span>
          </button>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('mark')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'mark'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>{isBN ? 'হাজিরা নিন / এডিট' : 'Take / Edit'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'history'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <History className="h-3.5 w-3.5 text-indigo-500" />
              <span>
                {isBN ? `সংরক্ষিত ইতিহাস (${sessionSummaries.length})` : `History (${sessionSummaries.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'mark' ? (
        <>
          {/* Allocations loading / error */}
          {allocationsError && (
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700 sm:flex-row sm:items-center dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{allocationsError}</span>
              </div>
              <button
                type="button"
                onClick={loadAllocations}
                className="w-fit rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                {isBN ? 'আবার চেষ্টা করুন' : 'Retry'}
              </button>
            </div>
          )}

          {isLoadingAllocations && availableAllocations.length === 0 ? (
            <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-5 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
                ))}
              </div>
            </div>
          ) : availableAllocations.length === 0 ? (
            /* Empty state when no classes are allocated yet */
            <div className="rounded-3xl border border-amber-200/80 bg-amber-50/70 p-8 text-center dark:border-amber-800/50 dark:bg-amber-950/25">
              <ClipboardCheck className="mx-auto h-10 w-10 text-amber-500" />
              <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                {isBN
                  ? 'এখনো কোনো ক্লাস বরাদ্দ করা হয়নি'
                  : 'No Assigned Classes Found Yet'}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-300">
                {isBN
                  ? 'হাজিরা নেওয়ার আগে অবশ্যই আপনার বিভাগ, সেমিস্টার এবং বিষয়/ক্লাস Class Allocation প্যানেল থেকে নির্ধারণ করে নিন।'
                  : 'Before marking attendance, assign your Department, Semester, and Subject/Class in the Class Allocation screen so you always record attendance for the right class.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('class_allocations')}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-indigo-700 cursor-pointer"
                >
                  <span>{isBN ? 'ক্লাস বণ্টনে যান' : 'Go to Class Allocation'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={loadAllocations}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isBN ? 'রিফ্রেশ' : 'Refresh'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Quick-Select Assigned Classes Bar */}
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-800/50 dark:bg-emerald-950/25">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {isBN
                        ? `আপনার বরাদ্দকৃত ক্লাস থেকে বাছাই করুন (${availableAllocations.length})`
                        : `Your Assigned Classes (${availableAllocations.length})`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {role === 'HOD' && (
                      <button
                        type="button"
                        onClick={() => setShowAllDeptsForHod((p) => !p)}
                        className="text-[10.5px] font-bold text-emerald-700 underline hover:opacity-80 dark:text-emerald-300 cursor-pointer"
                      >
                        {showAllDeptsForHod
                          ? isBN
                            ? 'শুধু আমার বিভাগ দেখান'
                            : 'Show My Dept Only'
                          : isBN
                            ? 'সকল বিভাগ দেখান'
                            : 'Show All Depts'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={loadAllocations}
                      disabled={isLoadingAllocations}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/70 bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100/60 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${isLoadingAllocations ? 'animate-spin' : ''}`} />
                      <span>{isBN ? 'রিফ্রেশ' : 'Sync'}</span>
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableAllocations.slice(0, 12).map((cls) => {
                    const isActive = cls.id === selectedAllocationId;
                    const clsDept = (extractDepartmentKey(cls.departmentCode || cls.department) || cls.departmentCode).toUpperCase();
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => handleApplyAllocation(cls)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-[11px] font-semibold transition-all cursor-pointer ${
                          isActive
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                            : 'border-emerald-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-600'
                        }`}
                      >
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {clsDept}
                        </span>
                        <span className="max-w-[190px] truncate">
                          {cls.subjectCode ? `${cls.subjectCode}: ` : ''}
                          {isBN && cls.subjectNameBn ? cls.subjectNameBn : cls.subjectName}
                        </span>
                        <span className={`text-[10px] ${isActive ? 'text-emerald-100' : 'text-slate-400'}`}>
                          • {cls.semester.replace(' Semester', ' Sem')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step-by-Step Selector (Strictly from Allocations) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {/* 1. Department */}
                  <div>
                    <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      1. {isBN ? 'বিভাগ' : 'Department'}
                    </label>
                    <select
                      value={selectedDeptCode}
                      onChange={(e) => {
                        setSelectedDeptCode(e.target.value);
                        setSelectedSemester('');
                        setSelectedAllocationId('');
                        setSaveMessage(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {allocatedDepartments.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} — {d.name} ({d.count})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 2. Semester */}
                  <div>
                    <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      2. {isBN ? 'সেমিস্টার' : 'Semester'}
                    </label>
                    <select
                      value={selectedSemester}
                      onChange={(e) => {
                        setSelectedSemester(e.target.value);
                        setSelectedAllocationId('');
                        setSaveMessage(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {allocatedSemesters.map((sem) => (
                        <option key={sem} value={sem}>
                          {sem}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 3. Subject / Class */}
                  <div>
                    <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      3. {isBN ? 'বিষয় / ক্লাস' : 'Subject / Class'}
                    </label>
                    <select
                      value={selectedAllocationId}
                      onChange={(e) => {
                        const next = allocatedClassesForSlot.find((a) => a.id === e.target.value);
                        setSelectedAllocationId(e.target.value);
                        if (next) setSelectedSection(next.group || next.section || 'ALL');
                        setSaveMessage(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {allocatedClassesForSlot.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.subjectCode ? `${cls.subjectCode} — ` : ''}
                          {isBN && cls.subjectNameBn ? cls.subjectNameBn : cls.subjectName}
                          {!isTeacherOnly && cls.teacherName ? ` (${cls.teacherName})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 4. Date (YYYY-MM-DD) */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                        4. {isBN ? 'তারিখ' : 'Date'}
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(getLocalIsoDate(0));
                            setSaveMessage(null);
                          }}
                          className="rounded px-1.5 py-0.5 text-[9.5px] font-bold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60 cursor-pointer"
                        >
                          {isBN ? 'আজ' : 'Today'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(getLocalIsoDate(-1));
                            setSaveMessage(null);
                          }}
                          className="rounded px-1.5 py-0.5 text-[9.5px] font-bold text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isBN ? 'গতকাল' : 'Prev'}
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setSaveMessage(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  {/* 5. Group / Section */}
                  <div>
                    <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      5. {isBN ? 'গ্রুপ / সেকশন' : 'Group / Section'}
                    </label>
                    <select
                      value={selectedSection}
                      onChange={(e) => {
                        setSelectedSection(e.target.value);
                        setSaveMessage(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {SECTION_OPTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec === 'ALL'
                            ? isBN
                              ? 'সকল গ্রুপ (All)'
                              : 'All Groups'
                            : `${isBN ? 'গ্রুপ' : 'Group'} ${sec}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* PROMINENT SELECTED CLASS & DATE BANNER (Zero-Mistake Verification) */}
              {activeAllocation && (
                <div className="edu-hero-surface overflow-hidden rounded-3xl p-5 text-white shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-cyan-200">
                      <ShieldCheck className="h-4 w-4 text-cyan-300" />
                      <span>
                        {isBN
                          ? 'বর্তমানে নির্বাচিত ক্লাস ও তারিখ — হাজিরা নেওয়ার আগে মিলিয়ে নিন'
                          : 'Active Attendance Session — Verify Before Marking'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isLoadingSlot ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white">
                          <RefreshCw className="h-3 w-3 animate-spin" />
                          {isBN ? 'MongoDB যাচাই হচ্ছে...' : 'Checking saved records...'}
                        </span>
                      ) : savedStudentCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold text-amber-200 ring-1 ring-amber-300/40">
                          <Edit3 className="h-3.5 w-3.5" />
                          {isBN
                            ? `সংরক্ষিত রেকর্ড • এডিট মোড (${savedStudentCount} জন)`
                            : `Saved Record • Edit Mode (${savedStudentCount})`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-300/40">
                          <Sparkles className="h-3.5 w-3.5" />
                          {isBN ? 'নতুন হাজিরা এন্ট্রি' : 'New Attendance Entry'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        <Layers className="h-3.5 w-3.5 text-cyan-300" />
                        <span>{isBN ? 'বিভাগ' : 'Department'}</span>
                      </div>
                      <div className="mt-1 text-base font-extrabold text-white">{activeDeptMeta.code}</div>
                      <div className="truncate text-[11px] text-slate-200/90">{activeDeptMeta.name}</div>
                    </div>

                    <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        <GraduationCap className="h-3.5 w-3.5 text-amber-300" />
                        <span>{isBN ? 'সেমিস্টার ও গ্রুপ' : 'Semester & Group'}</span>
                      </div>
                      <div className="mt-1 text-base font-extrabold text-white">{activeAllocation.semester}</div>
                      <div className="text-[11px] text-slate-200/90">
                        {selectedSection === 'ALL'
                          ? isBN
                            ? 'সকল গ্রুপ'
                            : 'All Groups'
                          : `${isBN ? 'গ্রুপ' : 'Group'} ${selectedSection}`}
                        {activeAllocation.shift && activeAllocation.shift !== 'ALL'
                          ? ` • ${activeAllocation.shift}`
                          : ''}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        <BookOpen className="h-3.5 w-3.5 text-emerald-300" />
                        <span>{isBN ? 'বিষয় / ক্লাস' : 'Subject / Class'}</span>
                      </div>
                      <div className="mt-1 truncate text-base font-extrabold text-white">
                        {activeSubjectLabel}
                      </div>
                      <div className="truncate text-[11px] font-mono text-slate-200/90">
                        {activeAllocation.subjectCode || (isBN ? 'কাস্টম ক্লাস' : 'No Code')}
                        {activeAllocation.teacherName ? ` • ${activeAllocation.teacherName}` : ''}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        <Calendar className="h-3.5 w-3.5 text-rose-300" />
                        <span>{isBN ? 'ক্লাসের তারিখ' : 'Attendance Date'}</span>
                      </div>
                      <div className="mt-1 font-mono text-base font-extrabold text-white">{selectedDate}</div>
                      <div className="text-[11px] text-slate-200/90">
                        {formatReadableDate(selectedDate, isBN)}
                      </div>
                    </div>
                  </div>

                  {/* Quick Jump to Previously Saved Dates for this class */}
                  {savedDates.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-white/15 pt-3">
                      <span className="mr-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
                        {isBN ? 'সংরক্ষিত তারিখ:' : 'Saved Dates:'}
                      </span>
                      {savedDates.slice(0, 8).map((d) => {
                        const isCurr = d.date === selectedDate;
                        return (
                          <button
                            key={d.date}
                            type="button"
                            onClick={() => {
                              setSelectedDate(d.date);
                              setSaveMessage(null);
                            }}
                            className={`rounded-lg px-2.5 py-1 font-mono text-[10.5px] font-bold transition cursor-pointer ${
                              isCurr
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'bg-white/15 text-slate-100 hover:bg-white/25'
                            }`}
                            title={`${d.present}P / ${d.absent}A / ${d.late}L (${d.percentage}%)`}
                          >
                            {d.date} ({d.present}P/{d.absent}A)
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {lastSavedInfo?.teacherName && savedStudentCount > 0 && (
                    <div className="mt-2 text-[10.5px] text-slate-200/80">
                      {isBN ? 'সর্বশেষ সংরক্ষণ করেছেন:' : 'Last saved by:'} {lastSavedInfo.teacherName}
                    </div>
                  )}
                </div>
              )}

              {/* Student Roll List Card */}
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                {/* Search, Counters & Bulk Controls */}
                <div className="mb-4 flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={rollSearch}
                      onChange={(e) => setRollSearch(e.target.value)}
                      placeholder={isBN ? 'রোল বা নাম দিয়ে খুঁজুন...' : 'Search by roll or name...'}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-800/70">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {isBN ? 'উপস্থিত:' : 'Present:'} {presentCount}
                      </span>
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        {isBN ? 'অনুপস্থিত:' : 'Absent:'} {absentCount}
                      </span>
                      {lateCount > 0 && (
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {isBN ? 'দেরি:' : 'Late:'} {lateCount}
                        </span>
                      )}
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                        {livePercentage}%
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => markAll('PRESENT')}
                      disabled={filteredStudents.length === 0}
                      className="flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>{isBN ? 'সবাই উপস্থিত' : 'All Present'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => markAll('ABSENT')}
                      disabled={filteredStudents.length === 0}
                      className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{isBN ? 'সবাই অনুপস্থিত' : 'All Absent'}</span>
                    </button>
                  </div>
                </div>

                {slotLoadError && (
                  <div className="mb-3 flex flex-col justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 sm:flex-row sm:items-center dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{slotLoadError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadSlotFromDb(activeAllocation, selectedDate)}
                      className="w-fit rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      {isBN ? 'আবার চেষ্টা করুন' : 'Retry'}
                    </button>
                  </div>
                )}

                {isLoadingSlot ? (
                  <div className="space-y-2.5 py-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
                    ))}
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <div className="py-12 text-center">
                    <Users className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
                    <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {isBN
                        ? `${activeDeptMeta.code} • ${selectedSemester} এর কোনো নিবন্ধিত শিক্ষার্থী পাওয়া যায়নি।`
                        : `No registered students found for ${activeDeptMeta.code} • ${selectedSemester}.`}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {selectedSection !== 'ALL'
                        ? isBN
                          ? 'গ্রুপ ফিল্টার "সকল গ্রুপ" করে দেখুন অথবা শিক্ষার্থী তালিকা যাচাই করুন।'
                          : 'Try switching Group filter to "All Groups" or verify the Student Database.'
                        : isBN
                          ? 'অ্যাডমিন প্যানেল থেকে এই বিভাগ ও সেমিস্টারে শিক্ষার্থী যুক্ত করুন।'
                          : 'Add students for this department and semester in the Student Database.'}
                    </p>
                    {selectedSection !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSection('ALL')}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{isBN ? 'সকল গ্রুপ দেখান' : 'Show All Groups'}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredStudents.map((st, idx) => {
                      const currentStatus = attendanceMap[st.id] || 'PRESENT';
                      const savedStatus = originalSavedMap[st.id];
                      const isModified = Boolean(savedStatus && savedStatus !== currentStatus);
                      return (
                        <div
                          key={st.id}
                          className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition-all sm:flex-row sm:items-center ${
                            isModified
                              ? 'border-amber-300 bg-amber-50/50 dark:border-amber-700/70 dark:bg-amber-950/20'
                              : currentStatus === 'ABSENT'
                                ? 'border-rose-200/80 bg-rose-50/35 dark:border-rose-900/50 dark:bg-rose-950/15'
                                : 'border-slate-100 bg-slate-50/60 dark:border-slate-800/80 dark:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-6 shrink-0 text-center font-mono text-[11px] font-bold text-slate-400">
                              {idx + 1}
                            </span>
                            <UserAvatar src={st.avatar} name={st.name} size="sm" />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                  {st.name}
                                </span>
                                {isModified ? (
                                  <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    {isBN ? 'পরিবর্তিত' : 'Modified'}
                                  </span>
                                ) : savedStatus ? (
                                  <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                    {isBN ? 'সংরক্ষিত' : 'Saved'}
                                  </span>
                                ) : null}
                              </div>
                              <div className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                                {isBN ? 'রোল' : 'Roll'}: {st.rollNumber} • {st.semester} •{' '}
                                {st.section || 'A'}
                              </div>
                            </div>
                          </div>

                          {/* Present / Absent (plus subtle Late) */}
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStatusChange(st.id, 'PRESENT')}
                              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                                currentStatus === 'PRESENT'
                                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                                  : 'border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{isBN ? 'উপস্থিত' : 'Present'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStatusChange(st.id, 'ABSENT')}
                              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                                currentStatus === 'ABSENT'
                                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
                                  : 'border border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{isBN ? 'অনুপস্থিত' : 'Absent'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStatusChange(st.id, 'LATE')}
                              className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                                currentStatus === 'LATE'
                                  ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                                  : 'border border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:text-amber-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                              title={isBN ? 'দেরি (Late)' : 'Mark Late'}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">{isBN ? 'দেরি' : 'Late'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {saveError && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{saveError}</span>
                  </div>
                )}

                {saveMessage && (
                  <div
                    className={`mt-4 flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
                      saveMessage.kind === 'updated'
                        ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>{saveMessage.text}</span>
                  </div>
                )}

                {/* Save / Update Action Button */}
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={isSaving || isLoadingSlot || filteredStudents.length === 0 || !activeAllocation}
                    onClick={handleSave}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold text-white shadow-lg transition disabled:opacity-50 cursor-pointer ${
                      savedStudentCount > 0
                        ? 'bg-indigo-600 shadow-indigo-600/25 hover:bg-indigo-700'
                        : 'bg-emerald-600 shadow-emerald-600/25 hover:bg-emerald-700'
                    }`}
                  >
                    <Save className="h-4 w-4" />
                    <span>
                      {isSaving
                        ? isBN
                          ? 'MongoDB-তে সংরক্ষণ হচ্ছে...'
                          : 'Saving to MongoDB...'
                        : savedStudentCount > 0
                          ? isBN
                            ? `হাজিরা আপডেট করুন — ${activeDeptMeta.code} • ${activeSubjectKey} • ${selectedDate}${modifiedCount > 0 ? ` (${modifiedCount}টি পরিবর্তন)` : ''}`
                            : `Update Saved Attendance — ${activeDeptMeta.code} • ${activeSubjectKey} • ${selectedDate}${modifiedCount > 0 ? ` (${modifiedCount} changed)` : ''}`
                          : isBN
                            ? `হাজিরা সংরক্ষণ করুন — ${activeDeptMeta.code} • ${activeSubjectKey} • ${selectedDate} (${filteredStudents.length} জন)`
                            : `Save Attendance — ${activeDeptMeta.code} • ${activeSubjectKey} • ${selectedDate} (${filteredStudents.length})`}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        /* Date-Wise Saved Attendance History & Edit Tab */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="lg:col-span-2">
                <label className="text-[11px] font-bold uppercase text-slate-400">
                  {isBN ? 'বিষয় / শিক্ষক খুঁজুন' : 'Search Subject / Teacher'}
                </label>
                <div className="relative mt-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={histSearch}
                    onChange={(e) => setHistSearch(e.target.value)}
                    placeholder={isBN ? 'যেমন: 28541, CST, শিক্ষক নাম' : 'e.g. 28541, CST, teacher'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400">
                  {isBN ? 'বিভাগ' : 'Department'}
                </label>
                <select
                  value={histDept}
                  onChange={(e) => setHistDept(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="ALL">{isBN ? 'সকল বিভাগ' : 'All Depts'}</option>
                  {departmentList.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400">
                  {isBN ? 'সেমিস্টার' : 'Semester'}
                </label>
                <select
                  value={histSemester}
                  onChange={(e) => setHistSemester(e.target.value)}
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
                <label className="text-[11px] font-bold uppercase text-slate-400">
                  {isBN ? 'শুরু তারিখ' : 'From Date'}
                </label>
                <input
                  type="date"
                  value={histFromDate}
                  onChange={(e) => setHistFromDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400">
                  {isBN ? 'শেষ তারিখ' : 'To Date'}
                </label>
                <input
                  type="date"
                  value={histToDate}
                  onChange={(e) => setHistToDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-500">
                {isBN
                  ? `মোট ${sessionSummaries.length} টি তারিখভিত্তিক ক্লাস সেশন পাওয়া গেছে`
                  : `${sessionSummaries.length} saved date-wise class session(s)`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadHistory}
                  disabled={isLoadingHistory}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
                  <span>{isBN ? 'রিফ্রেশ' : 'Refresh'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={sessionSummaries.length === 0}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isBN ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
                </button>
              </div>
            </div>
          </div>

          {historyError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{historyError}</span>
            </div>
          )}

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {isLoadingHistory && sessionSummaries.length === 0 ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
                ))}
              </div>
            ) : sessionSummaries.length === 0 ? (
              <div className="py-12 text-center">
                <History className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isBN ? 'কোনো সংরক্ষিত হাজিরা সেশন পাওয়া যায়নি।' : 'No saved attendance sessions match your filters.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {sessionSummaries.map((session) => (
                  <div
                    key={session.key}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10.5px] font-bold text-white dark:bg-white dark:text-slate-900">
                          {session.date}
                        </span>
                        <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-[10.5px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {session.departmentCode}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-white">
                          {session.semester}
                        </span>
                        {session.section !== 'ALL' && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            • {isBN ? 'গ্রুপ' : 'Grp'} {session.section}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {session.subjectCode ? `${session.subjectCode}: ` : ''}
                        {session.subjectName}
                      </div>
                      {session.markedByTeacherName && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isBN ? 'শিক্ষক:' : 'Marked by:'} {session.markedByTeacherName}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                        <span className="font-bold text-emerald-600">{session.present}P</span>
                        <span className="font-bold text-rose-600">{session.absent}A</span>
                        {session.late > 0 && (
                          <span className="font-bold text-amber-600">{session.late}L</span>
                        )}
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {session.percentage}%
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLoadSessionToEdit(session)}
                        className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{isBN ? 'দেখুন / এডিট' : 'View / Edit'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
