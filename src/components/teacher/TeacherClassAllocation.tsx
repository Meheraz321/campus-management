import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { TeacherClassAssignment } from '../../types';
import {
  SEMESTER_OPTIONS,
  extractDepartmentKey,
  matchesDepartment,
  matchesSemester,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { BTEB_TECH_CATALOG, getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Clock,
  RefreshCw,
  Pencil,
  X,
  LayoutGrid,
  Table2,
  RotateCcw,
} from 'lucide-react';

const TECH_BADGE_STYLES: Record<string, string> = {
  CST: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/70',
  ET: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/70',
  ENT: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/70',
  TCT: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/70',
  CIVIL: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800/70',
  MECH: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/70',
  PT: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/70',
  ARCH: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/70',
};

const SECTION_OPTIONS = ['ALL', 'A', 'B', 'C', 'D'] as const;
const SHIFT_OPTIONS = ['ALL', '1st Shift', '2nd Shift'] as const;

export const TeacherClassAllocation: React.FC = () => {
  const {
    role,
    teachers,
    departments,
    subjects,
    teacherAssignments,
    currentTeacher,
    hodUser,
    adminUser,
    principalUser,
    systemSettings,
    fetchTeacherAllocations,
    saveTeacherAssignment,
    updateTeacherAssignment,
    toggleConfirmTeacherAssignment,
    deleteTeacherAssignment,
    openAttendanceForClass,
    language,
  } = useApp();

  const isBN = language === 'BN';
  const isLeadership = role === 'ADMIN' || role === 'PRINCIPAL' || role === 'HOD';
  const isTeacherOnly = role === 'TEACHER';

  const formRef = useRef<HTMLFormElement | null>(null);

  const departmentList = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const activeUserName =
    role === 'TEACHER'
      ? currentTeacher.name
      : role === 'HOD'
      ? hodUser.name
      : role === 'PRINCIPAL'
      ? principalUser.name
      : adminUser.name;

  // Determine default teacher
  const defaultTeacherId = useMemo(() => {
    if (isTeacherOnly) return currentTeacher.id || currentTeacher.userId || '';
    if (role === 'HOD') {
      const sameDeptTeacher = teachers.find((t) => matchesDepartment(t.department, hodUser.department));
      return sameDeptTeacher?.id || teachers[0]?.id || hodUser.id || '';
    }
    return teachers[0]?.id || '';
  }, [isTeacherOnly, currentTeacher, role, hodUser, teachers]);

  // Determine default department (canonical BTEB code name)
  const defaultDept = useMemo(() => {
    const raw =
      role === 'TEACHER'
        ? currentTeacher.department
        : role === 'HOD'
        ? hodUser.department
        : departmentList[0]?.code || 'CST';
    const key = extractDepartmentKey(raw);
    if (key in BTEB_TECH_CATALOG) return key;
    return departmentList[0]?.name || 'CST';
  }, [role, currentTeacher.department, hodUser.department, departmentList]);

  // Live API loading / error state
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string>('');

  // Form state (supports both Create and Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(defaultTeacherId);
  const [selectedDept, setSelectedDept] = useState<string>(defaultDept);
  const [selectedSemester, setSelectedSemester] = useState<string>('1st Semester');
  const [selectedSubjectCode, setSelectedSubjectCode] = useState<string>('');
  const [useCustomSubject, setUseCustomSubject] = useState<boolean>(false);
  const [customSubjectCode, setCustomSubjectCode] = useState<string>('');
  const [customSubjectName, setCustomSubjectName] = useState<string>('');
  const [section, setSection] = useState<string>('ALL');
  const [shift, setShift] = useState<string>('ALL');
  const [classType, setClassType] = useState<'THEORY' | 'PRACTICAL' | 'BOTH'>('BOTH');
  const [session, setSession] = useState<string>(systemSettings.academicYear || '2025-2026');

  const [isSaving, setIsSaving] = useState(false);
  const [formSuccess, setFormSuccess] = useState('');
  const [formError, setFormError] = useState('');

  // List filter & view state
  const [filterTech, setFilterTech] = useState<string>('ALL');
  const [filterSem, setFilterSem] = useState<string>('ALL');
  const [filterShift, setFilterShift] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'CONFIRMED' | 'PENDING'>('ALL');
  const [onlyMyClasses, setOnlyMyClasses] = useState<boolean>(isTeacherOnly);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'TABLE' | 'CARDS'>('TABLE');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fetchAllocationsRef = useRef(fetchTeacherAllocations);
  const isBNRef = useRef(isBN);
  fetchAllocationsRef.current = fetchTeacherAllocations;
  isBNRef.current = isBN;

  const loadAllocations = useCallback(async () => {
    setIsLoadingList(true);
    setListError('');
    try {
      await fetchAllocationsRef.current();
    } catch (err: any) {
      setListError(
        err?.message ||
          (isBNRef.current
            ? 'ক্লাস বণ্টনের তালিকা লোড করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not load class allocations from the server. Please try again.')
      );
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadAllocations();
  }, [loadAllocations]);

  useEffect(() => {
    if (editingId) return;
    if (isTeacherOnly && currentTeacher.id) {
      setSelectedTeacherId(currentTeacher.id);
    } else if (!selectedTeacherId && defaultTeacherId) {
      setSelectedTeacherId(defaultTeacherId);
    }
  }, [editingId, isTeacherOnly, currentTeacher.id, defaultTeacherId, selectedTeacherId]);

  const deptChoices = useMemo(() => {
    const items: Array<{ key: string; code: string; name: string; nameBn: string; btebCode?: string }> = [];
    const seen = new Set<string>();

    (Object.keys(BTEB_TECH_CATALOG) as Array<keyof typeof BTEB_TECH_CATALOG>).forEach((k) => {
      const meta = BTEB_TECH_CATALOG[k];
      seen.add(k);
      items.push({
        key: k,
        code: meta.shortCode,
        name: meta.name,
        nameBn: meta.nameBn,
        btebCode: meta.btebCode,
      });
    });

    departmentList.forEach((d) => {
      const k = extractDepartmentKey(d.code || d.name);
      if (!seen.has(k) && k !== 'NON_TECH' && k !== 'ADMIN') {
        seen.add(k);
        items.push({
          key: d.name,
          code: d.code || d.name.slice(0, 6).toUpperCase(),
          name: d.name,
          nameBn: d.name,
        });
      }
    });
    return items;
  }, [departmentList]);

  const subjectChoices = useMemo(() => {
    const map = new Map<
      string,
      { code: string; name: string; nameBn: string; credits: number; theoryHours?: number; practicalHours?: number }
    >();

    getBtebSubjectsFor(selectedDept, selectedSemester).forEach((s) => {
      map.set(s.code.trim().toUpperCase(), {
        code: s.code.trim().toUpperCase(),
        name: s.name,
        nameBn: s.nameBn,
        credits: s.credits,
        theoryHours: s.theoryHours,
        practicalHours: s.practicalHours,
      });
    });

    (subjects || []).forEach((s) => {
      const code = String(s.code || '').trim().toUpperCase();
      if (
        code &&
        matchesDepartment(s.department, selectedDept) &&
        matchesSemester(s.semester, selectedSemester) &&
        !map.has(code)
      ) {
        map.set(code, {
          code,
          name: s.name,
          nameBn: s.name,
          credits: s.credits || 3,
        });
      }
    });

    return Array.from(map.values());
  }, [selectedDept, selectedSemester, subjects]);

  useEffect(() => {
    if (!useCustomSubject && subjectChoices.length > 0 && !editingId) {
      if (!subjectChoices.some((s) => s.code === selectedSubjectCode)) {
        setSelectedSubjectCode(subjectChoices[0].code);
      }
    }
  }, [subjectChoices, selectedSubjectCode, useCustomSubject, editingId]);

  const resolvedTeacher = useMemo(() => {
    if (isTeacherOnly) {
      return {
        id: currentTeacher.id || currentTeacher.userId || '',
        name: currentTeacher.name || activeUserName,
        email: currentTeacher.email || '',
        department: currentTeacher.department || selectedDept,
      };
    }
    const found = teachers.find((t) => t.id === selectedTeacherId);
    if (found) {
      return {
        id: found.id,
        name: found.name,
        email: found.email || '',
        department: found.department || selectedDept,
      };
    }
    return {
      id: selectedTeacherId || (role === 'HOD' ? hodUser.id : adminUser.id),
      name: activeUserName,
      email: '',
      department: selectedDept,
    };
  }, [isTeacherOnly, currentTeacher, activeUserName, teachers, selectedTeacherId, selectedDept, role, hodUser.id, adminUser.id]);

  const selectedDeptObj = useMemo(
    () => deptChoices.find((d) => d.key === selectedDept || matchesDepartment(d.name, selectedDept)),
    [deptChoices, selectedDept]
  );

  const canManageAssignment = useCallback(
    (item: TeacherClassAssignment) => {
      if (isLeadership) return true;
      const myId = currentTeacher.id || '';
      const myUid = currentTeacher.userId || '';
      const myEmail = (currentTeacher.email || '').trim().toLowerCase();
      if (item.teacherId && (item.teacherId === myId || item.teacherId === myUid)) return true;
      if (item.teacherEmail && myEmail && item.teacherEmail.trim().toLowerCase() === myEmail) return true;
      return false;
    },
    [isLeadership, currentTeacher.id, currentTeacher.userId, currentTeacher.email]
  );

  const resetForm = () => {
    setEditingId(null);
    setSelectedTeacherId(defaultTeacherId);
    setSelectedDept(defaultDept);
    setSelectedSemester('1st Semester');
    setUseCustomSubject(false);
    setCustomSubjectCode('');
    setCustomSubjectName('');
    setSection('ALL');
    setShift('ALL');
    setClassType('BOTH');
    setSession(systemSettings.academicYear || '2025-2026');
    setFormError('');
  };

  const handleStartEdit = (item: TeacherClassAssignment) => {
    setFormError('');
    setFormSuccess('');
    setEditingId(item.id);
    setSelectedTeacherId(item.teacherId);

    const deptKey = extractDepartmentKey(item.departmentCode || item.department);
    const matchingChoice = deptChoices.find(
      (d) => d.key === deptKey || d.code === item.departmentCode || matchesDepartment(d.name, item.department)
    );
    setSelectedDept(matchingChoice?.key || deptKey || item.department);
    setSelectedSemester(item.semester);

    const nextSubjects = getBtebSubjectsFor(matchingChoice?.key || deptKey || item.department, item.semester);
    const cleanCode = String(item.subjectCode || '').trim().toUpperCase();
    const matchedCatalog = cleanCode
      ? nextSubjects.find((s) => s.code.trim().toUpperCase() === cleanCode)
      : undefined;

    if (matchedCatalog) {
      setUseCustomSubject(false);
      setSelectedSubjectCode(matchedCatalog.code.trim().toUpperCase());
      setCustomSubjectCode('');
      setCustomSubjectName('');
    } else {
      setUseCustomSubject(true);
      setCustomSubjectCode(item.subjectCode || '');
      setCustomSubjectName(item.subjectName || '');
    }

    setSection(item.group || item.section || 'ALL');
    setShift(item.shift || 'ALL');
    setClassType(item.classType || 'BOTH');
    setSession(item.session || systemSettings.academicYear || '2025-2026');

    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const finalCode = (useCustomSubject ? customSubjectCode : selectedSubjectCode).trim().toUpperCase();
    const matchedSub = subjectChoices.find((s) => s.code === finalCode);
    const finalName = useCustomSubject ? customSubjectName.trim() : matchedSub?.name || '';
    const finalNameBn = useCustomSubject ? customSubjectName.trim() : matchedSub?.nameBn || finalName;

    if (!resolvedTeacher.id || !resolvedTeacher.name) {
      setFormError(isBN ? 'অনুগ্রহ করে একজন শিক্ষক নির্বাচন করুন।' : 'Please select a teacher.');
      return;
    }
    if (!selectedDept || !selectedSemester) {
      setFormError(isBN ? 'বিভাগ ও সেমিস্টার নির্বাচন করুন।' : 'Please select Department and Semester.');
      return;
    }
    if (!finalName) {
      setFormError(
        useCustomSubject
          ? isBN
            ? 'অনুগ্রহ করে বিষয় / ক্লাসের নাম লিখুন (কোড ঐচ্ছিক)।'
            : 'Please enter the Subject / Class name (subject code is optional).'
          : isBN
            ? 'তালিকা থেকে একটি বিষয় নির্বাচন করুন বা "+ কাস্টম বিষয়" ব্যবহার করুন।'
            : 'Please select a subject from the list or switch to "+ Custom".'
      );
      return;
    }

    setIsSaving(true);
    try {
      const deptCode = extractDepartmentKey(selectedDeptObj?.code || selectedDept) || selectedDept;
      const payload: Omit<TeacherClassAssignment, 'id' | 'updatedAt'> = {
        teacherId: resolvedTeacher.id,
        teacherName: resolvedTeacher.name,
        teacherEmail: resolvedTeacher.email || undefined,
        department: selectedDeptObj
          ? `${selectedDeptObj.code} — ${isBN ? selectedDeptObj.nameBn : selectedDeptObj.name}`
          : selectedDept,
        departmentCode: deptCode,
        semester: selectedSemester,
        subjectCode: finalCode,
        subjectName: finalName,
        subjectNameBn: finalNameBn,
        section,
        group: section !== 'ALL' ? section : undefined,
        shift,
        classType,
        session: session.trim() || undefined,
        confirmedBy: activeUserName,
        confirmedRole: role,
        isConfirmed: true,
      };

      const saved = editingId
        ? await updateTeacherAssignment(editingId, payload)
        : await saveTeacherAssignment(payload);

      const subjectLabel = saved.subjectCode
        ? `${saved.subjectCode} (${isBN ? saved.subjectNameBn || saved.subjectName : saved.subjectName})`
        : isBN
          ? saved.subjectNameBn || saved.subjectName
          : saved.subjectName;

      setFormSuccess(
        editingId
          ? isBN
            ? `আপডেট সফল হয়েছে: ${saved.teacherName} → ${saved.departmentCode} • ${saved.semester} • ${subjectLabel}`
            : `Updated: ${saved.teacherName} → ${saved.departmentCode} • ${saved.semester} • ${subjectLabel}`
          : isBN
            ? `সফলভাবে সংরক্ষিত হয়েছে: ${saved.teacherName} → ${saved.departmentCode} • ${saved.semester} • ${subjectLabel}`
            : `Allocated: ${saved.teacherName} → ${saved.departmentCode} • ${saved.semester} • ${subjectLabel}`
      );

      if (editingId) {
        setEditingId(null);
      }
      if (useCustomSubject) {
        setCustomSubjectCode('');
        setCustomSubjectName('');
      }
      setTimeout(() => setFormSuccess(''), 6000);
    } catch (err: any) {
      setFormError(
        err?.message ||
          (isBN
            ? 'ক্লাস বণ্টন সংরক্ষণ করা যায়নি। ডুপ্লিকেট বা তথ্য যাচাই করুন।'
            : 'Could not save class allocation. Please check for duplicates or missing fields.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleConfirm = async (item: TeacherClassAssignment) => {
    setBusyId(item.id);
    setFormError('');
    try {
      await toggleConfirmTeacherAssignment(item.id, !item.isConfirmed);
    } catch (err: any) {
      setFormError(err?.message || (isBN ? 'আপডেট করা যায়নি।' : 'Could not update confirmation status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: TeacherClassAssignment) => {
    setBusyId(item.id);
    setFormError('');
    try {
      await deleteTeacherAssignment(item.id);
      if (editingId === item.id) {
        resetForm();
      }
      setConfirmDeleteId(null);
    } catch (err: any) {
      setFormError(err?.message || (isBN ? 'মুছে ফেলা যায়নি।' : 'Could not delete allocation.'));
    } finally {
      setBusyId(null);
    }
  };

  const techFilterChips = useMemo(() => {
    const base = ['ALL', 'CST', 'ET', 'ENT', 'TCT', 'CIVIL', 'MECH'];
    const extras = new Set<string>();
    (teacherAssignments || []).forEach((item) => {
      const k = extractDepartmentKey(item.departmentCode || item.department);
      if (k && !base.includes(k)) extras.add(k);
    });
    return [...base, ...Array.from(extras)];
  }, [teacherAssignments]);

  const hasActiveFilters =
    filterTech !== 'ALL' ||
    filterSem !== 'ALL' ||
    filterShift !== 'ALL' ||
    filterStatus !== 'ALL' ||
    Boolean(searchQuery.trim()) ||
    onlyMyClasses !== isTeacherOnly;

  const resetFilters = () => {
    setFilterTech('ALL');
    setFilterSem('ALL');
    setFilterShift('ALL');
    setFilterStatus('ALL');
    setSearchQuery('');
    setOnlyMyClasses(isTeacherOnly);
  };

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (teacherAssignments || []).filter((item) => {
      if (onlyMyClasses && isTeacherOnly && !canManageAssignment(item)) return false;
      if (onlyMyClasses && !isTeacherOnly) {
        const myId = role === 'HOD' ? hodUser.id : role === 'PRINCIPAL' ? principalUser.id : adminUser.id;
        if (item.teacherId !== myId) return false;
      }
      if (filterTech !== 'ALL') {
        const itemKey = extractDepartmentKey(item.departmentCode || item.department);
        const filterKey = extractDepartmentKey(filterTech);
        if (itemKey !== filterKey) return false;
      }
      if (filterSem !== 'ALL' && !matchesSemester(item.semester, filterSem)) return false;
      if (filterShift !== 'ALL' && (item.shift || 'ALL') !== filterShift) return false;
      if (filterStatus === 'CONFIRMED' && !item.isConfirmed) return false;
      if (filterStatus === 'PENDING' && item.isConfirmed) return false;
      if (q) {
        const blob = `${item.teacherId} ${item.teacherName} ${item.department} ${item.departmentCode} ${item.semester} ${item.subjectCode || ''} ${item.subjectName} ${item.subjectNameBn || ''} ${item.section} ${item.group || ''} ${item.shift}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [
    teacherAssignments,
    onlyMyClasses,
    isTeacherOnly,
    canManageAssignment,
    role,
    hodUser.id,
    principalUser.id,
    adminUser.id,
    filterTech,
    filterSem,
    filterShift,
    filterStatus,
    searchQuery,
  ]);

  const stats = useMemo(() => {
    const total = teacherAssignments.length;
    const confirmed = teacherAssignments.filter((a) => a.isConfirmed).length;
    const deptsCovered = new Set(
      teacherAssignments.map((a) => extractDepartmentKey(a.departmentCode || a.department))
    ).size;
    const activeTeachersCount = new Set(teacherAssignments.map((a) => a.teacherId)).size;
    return { total, confirmed, deptsCovered, activeTeachersCount };
  }, [teacherAssignments]);

  const renderGroupShiftLabel = (item: TeacherClassAssignment) => {
    const grp = item.group || item.section || 'ALL';
    const grpText = grp === 'ALL' ? (isBN ? 'সকল গ্রুপ' : 'All Groups') : `${isBN ? 'গ্রুপ' : 'Grp'} ${grp}`;
    const sh = item.shift && item.shift !== 'ALL' ? item.shift : isBN ? 'সকল শিফট' : 'All Shifts';
    return { grpText, sh };
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="edu-hero-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-xl">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/20 px-3 py-1 text-xs font-semibold text-cyan-200 backdrop-blur-md">
              <ClipboardCheck className="h-3.5 w-3.5 text-cyan-300" />
              <span>{isBN ? 'বিভাগ ও সেমিস্টারভিত্তিক ক্লাস বণ্টন' : 'Department & Semester Class Allocation'}</span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">
              {isBN ? 'শিক্ষক ক্লাস ও বিষয় বণ্টন প্যানেল' : 'Teacher Class Allocation'}
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-slate-200/90 sm:text-sm">
              {isBN
                ? 'CST, ET, ENT, TCT, Civil, Mechanical সহ সকল বিভাগের কোন শিক্ষক কোন সেমিস্টারে কোন ক্লাস নিচ্ছেন তা সহজে অ্যাসাইন, আপডেট ও ফিল্টার করুন।'
                : 'Assign teachers from CST, ET, ENT, TCT, Civil, Mechanical and other departments to specific semesters and classes with duplicate protection.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:shrink-0">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-center backdrop-blur-md">
              <div className="text-lg font-extrabold text-white">{stats.total}</div>
              <div className="text-[10px] font-semibold text-slate-200">{isBN ? 'মোট ক্লাস' : 'Allocated'}</div>
            </div>
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-center backdrop-blur-md">
              <div className="text-lg font-extrabold text-emerald-300">{stats.confirmed}</div>
              <div className="text-[10px] font-semibold text-emerald-100">{isBN ? 'নিশ্চিতকৃত' : 'Confirmed'}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-center backdrop-blur-md">
              <div className="text-lg font-extrabold text-cyan-300">{stats.deptsCovered}</div>
              <div className="text-[10px] font-semibold text-slate-200">{isBN ? 'বিভাগ' : 'Depts'}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-center backdrop-blur-md">
              <div className="text-lg font-extrabold text-amber-300">{stats.activeTeachersCount}</div>
              <div className="text-[10px] font-semibold text-slate-200">{isBN ? 'শিক্ষক' : 'Teachers'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Assign / Edit Class Form */}
      <form
        ref={formRef}
        onSubmit={handleAssignSubmit}
        className={`rounded-3xl border bg-white p-5 shadow-sm transition dark:bg-slate-900 sm:p-6 ${
          editingId
            ? 'border-amber-400/80 ring-2 ring-amber-400/20 dark:border-amber-600/80'
            : 'border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <div className="mb-4 flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white sm:text-base">
              {editingId ? (
                <Pencil className="h-4 w-4 text-amber-500" />
              ) : (
                <Plus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              )}
              <span>
                {editingId
                  ? isBN
                    ? 'ক্লাস বণ্টন আপডেট করুন'
                    : 'Edit Class Allocation'
                  : isBN
                    ? 'শিক্ষককে নতুন ক্লাস অ্যাসাইন করুন'
                    : 'Assign a Class to a Teacher'}
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isBN
                ? 'বিভাগ → সেমিস্টার → বিষয়/ক্লাস নির্বাচন করুন। একই শিক্ষকের ডুপ্লিকেট ক্লাস স্বয়ংক্রিয়ভাবে প্রতিরোধ হবে।'
                : 'Select Department → Semester → Subject/Class. Subject code is optional in custom mode, and duplicate allocations are automatically blocked.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>{isBN ? 'বাতিল করুন' : 'Cancel Edit'}</span>
              </button>
            )}
            {isTeacherOnly && (
              <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                <UserCheck className="h-3.5 w-3.5" />
                {currentTeacher.name}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Teacher */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? '১. শিক্ষক (Teacher)' : '1. Teacher'}
            </label>
            {isTeacherOnly ? (
              <div className="mt-1 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                {currentTeacher.name}
              </div>
            ) : (
              <select
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.departmentCode || extractDepartmentKey(t.department) || t.designation})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Department */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? '২. বিভাগ / টেকনোলজি' : '2. Department'}
            </label>
            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedSubjectCode('');
              }}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {deptChoices.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.code}
                  {d.btebCode ? ` (${d.btebCode})` : ''} — {isBN ? d.nameBn : d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Semester */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? '৩. সেমিস্টার (1st–8th)' : '3. Semester (1st–8th)'}
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => {
                setSelectedSemester(e.target.value);
                setSelectedSubjectCode('');
              }}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          {/* Subject / Class */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                {isBN ? '৪. বিষয় / ক্লাস' : '4. Subject / Class'}
              </label>
              <button
                type="button"
                onClick={() => setUseCustomSubject((p) => !p)}
                className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
              >
                {useCustomSubject
                  ? isBN
                    ? 'তালিকা থেকে নিন'
                    : 'Pick from list'
                  : isBN
                    ? '+ কাস্টম বিষয়'
                    : '+ Custom'}
              </button>
            </div>
            {useCustomSubject ? (
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={customSubjectCode}
                  onChange={(e) => setCustomSubjectCode(e.target.value)}
                  placeholder={isBN ? 'কোড (ঐচ্ছিক)' : 'Code (opt)'}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  type="text"
                  value={customSubjectName}
                  onChange={(e) => setCustomSubjectName(e.target.value)}
                  required
                  placeholder={isBN ? 'বিষয় / ক্লাসের নাম *' : 'Subject / Class Name *'}
                  className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            ) : (
              <select
                value={selectedSubjectCode}
                onChange={(e) => setSelectedSubjectCode(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {subjectChoices.length === 0 ? (
                  <option value="">{isBN ? 'কোনো বিষয় পাওয়া যায়নি' : 'No subjects found'}</option>
                ) : (
                  subjectChoices.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {isBN ? s.nameBn : s.name} ({s.credits} Cr)
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          {/* Group / Section */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? 'গ্রুপ / সেকশন (ঐচ্ছিক)' : 'Group / Section (Optional)'}
            </label>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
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

          {/* Shift */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? 'শিফট (ঐচ্ছিক)' : 'Shift (Optional)'}
            </label>
            <select
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SHIFT_OPTIONS.map((sh) => (
                <option key={sh} value={sh}>
                  {sh === 'ALL' ? (isBN ? 'উভয় শিফট (All)' : 'All Shifts') : sh}
                </option>
              ))}
            </select>
          </div>

          {/* Class Type */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? 'ক্লাসের ধরন' : 'Class Type'}
            </label>
            <select
              value={classType}
              onChange={(e) => setClassType(e.target.value as 'THEORY' | 'PRACTICAL' | 'BOTH')}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="BOTH">{isBN ? 'তাত্ত্বিক ও ব্যবহারিক (Both)' : 'Theory + Practical'}</option>
              <option value="THEORY">{isBN ? 'তাত্ত্বিক (Theory)' : 'Theory Only'}</option>
              <option value="PRACTICAL">{isBN ? 'ব্যবহারিক / ল্যাব (Practical)' : 'Practical / Lab Only'}</option>
            </select>
          </div>

          {/* Session */}
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              {isBN ? 'শিক্ষাবর্ষ / সেশন' : 'Session'}
            </label>
            <input
              type="text"
              value={session}
              onChange={(e) => setSession(e.target.value)}
              placeholder="2025-2026"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {/* Summary Preview + Submit */}
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-indigo-900/60 dark:bg-indigo-950/40">
          <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
            <span className="font-bold">{resolvedTeacher.name}</span>
            <span className="mx-1.5 text-indigo-400">→</span>
            <span className="font-mono font-bold">{selectedDeptObj?.code || selectedDept}</span>
            <span className="mx-1.5 text-indigo-400">•</span>
            <span>{selectedSemester}</span>
            <span className="mx-1.5 text-indigo-400">•</span>
            <span className="font-bold">
              {useCustomSubject
                ? customSubjectCode
                  ? `${customSubjectCode.toUpperCase()} — ${customSubjectName || '—'}`
                  : customSubjectName || '—'
                : selectedSubjectCode || '—'}
            </span>
            <span className="mx-1.5 text-indigo-400">•</span>
            <span>{shift === 'ALL' ? (isBN ? 'সকল শিফট' : 'All Shifts') : shift}</span>
            <span className="mx-1.5 text-indigo-400">/</span>
            <span>{section === 'ALL' ? (isBN ? 'সকল গ্রুপ' : 'All Grp') : `Grp ${section}`}</span>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isSaving
                ? isBN
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : editingId
                  ? isBN
                    ? 'পরিবর্তন সংরক্ষণ করুন'
                    : 'Save Changes'
                  : isBN
                    ? 'ক্লাস অ্যাসাইন ও সংরক্ষণ করুন'
                    : 'Assign & Save Class'}
            </span>
          </button>
        </div>

        {formError && (
          <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormError('')}
              className="rounded p-0.5 hover:bg-rose-200/60 dark:hover:bg-rose-900/60 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {formSuccess && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{formSuccess}</span>
          </div>
        )}
      </form>

      {/* Filterable Allocation Directory */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white sm:text-base">
              <Users className="h-4 w-4 text-emerald-600" />
              <span>
                {isBN
                  ? `ক্লাস ও শিক্ষক বণ্টনের তালিকা (${filteredAssignments.length})`
                  : `Class Allocation Directory (${filteredAssignments.length})`}
              </span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {/* View mode toggle */}
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setViewMode('TABLE')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    viewMode === 'TABLE'
                      ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-700 dark:text-indigo-300'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>{isBN ? 'টেবিল' : 'Table'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('CARDS')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    viewMode === 'CARDS'
                      ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-700 dark:text-indigo-300'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>{isBN ? 'কার্ড' : 'Cards'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setOnlyMyClasses((p) => !p)}
                className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  onlyMyClasses
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {onlyMyClasses
                  ? isBN
                    ? 'শুধু আমার ক্লাস'
                    : 'My Classes Only'
                  : isBN
                    ? 'সকল শিক্ষকের ক্লাস'
                    : 'All Teachers'}
              </button>

              <button
                type="button"
                onClick={loadAllocations}
                disabled={isLoadingList}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                title={isBN ? 'রিফ্রেশ করুন' : 'Refresh list'}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
                <span>{isBN ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Department Quick Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {techFilterChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setFilterTech(chip)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  filterTech === chip
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {chip === 'ALL' ? (isBN ? 'সকল বিভাগ' : 'All Depts') : chip}
              </button>
            ))}
          </div>

          {/* Search + Semester + Shift + Status filters */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isBN ? 'শিক্ষক, কোড বা বিষয়ের নাম...' : 'Search teacher, code, subject...'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={filterSem}
              onChange={(e) => setFilterSem(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">{isBN ? 'সকল সেমিস্টার' : 'All Semesters'}</option>
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>

            <select
              value={filterShift}
              onChange={(e) => setFilterShift(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">{isBN ? 'সকল শিফট' : 'All Shifts'}</option>
              <option value="1st Shift">1st Shift</option>
              <option value="2nd Shift">2nd Shift</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'CONFIRMED' | 'PENDING')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">{isBN ? 'সকল স্ট্যাটাস' : 'All Statuses'}</option>
              <option value="CONFIRMED">{isBN ? 'নিশ্চিতকৃত (Confirmed)' : 'Confirmed Only'}</option>
              <option value="PENDING">{isBN ? 'অপেক্ষমাণ (Pending)' : 'Pending Only'}</option>
            </select>
          </div>
        </div>

        {/* API Error Banner */}
        {listError && (
          <div className="mt-4 flex flex-col justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700 sm:flex-row sm:items-center dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{listError}</span>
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

        {/* Loading State */}
        {isLoadingList && teacherAssignments.length === 0 ? (
          <div className="mt-4 space-y-2.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70"
              />
            ))}
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="py-12 text-center">
            <BookOpen className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isBN
                ? 'এই ফিল্টারে এখনো কোনো শিক্ষক-ক্লাস বণ্টন পাওয়া যায়নি।'
                : 'No teacher class allocations match the current filters.'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {isBN
                ? 'উপরের ফর্ম থেকে শিক্ষক, বিভাগ, সেমিস্টার ও বিষয় নির্বাচন করে যোগ করুন।'
                : 'Use the form above to assign a teacher to a department, semester, and subject.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isBN ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}</span>
              </button>
            )}
          </div>
        ) : viewMode === 'TABLE' ? (
          /* Table View */
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{isBN ? 'শিক্ষক' : 'Teacher'}</th>
                  <th className="px-4 py-3">{isBN ? 'বিভাগ' : 'Department'}</th>
                  <th className="px-4 py-3">{isBN ? 'সেমিস্টার' : 'Semester'}</th>
                  <th className="px-4 py-3">{isBN ? 'বিষয় / ক্লাস' : 'Subject / Class'}</th>
                  <th className="px-4 py-3">{isBN ? 'শিফট / গ্রুপ' : 'Shift / Group'}</th>
                  <th className="px-4 py-3">{isBN ? 'স্ট্যাটাস' : 'Status'}</th>
                  <th className="px-4 py-3 text-right">{isBN ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAssignments.map((item) => {
                  const techKey =
                    extractDepartmentKey(item.departmentCode || item.department) || item.departmentCode;
                  const badgeCls =
                    TECH_BADGE_STYLES[techKey] ||
                    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
                  const editable = canManageAssignment(item);
                  const { grpText, sh } = renderGroupShiftLabel(item);
                  const isDeletingConfirm = confirmDeleteId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                        editingId === item.id ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <GraduationCap className="h-4 w-4 shrink-0 text-emerald-500" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {item.teacherName}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-400 truncate">
                              {item.teacherId}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[10.5px] font-extrabold ${badgeCls}`}>
                          {techKey}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {item.semester}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {isBN ? item.subjectNameBn || item.subjectName : item.subjectName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                          {item.subjectCode && (
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {item.subjectCode}
                            </span>
                          )}
                          <span>• {item.classType}</span>
                          {item.session && <span className="font-mono">• {item.session}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">{sh}</div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{grpText}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {item.isConfirmed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {isBN ? 'নিশ্চিতকৃত' : 'Confirmed'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            {isBN ? 'অপেক্ষমাণ' : 'Pending'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              openAttendanceForClass({
                                allocationId: item.id,
                                department: techKey,
                                semester: item.semester,
                                subjectCode: item.subjectCode,
                                subjectName: isBN ? item.subjectNameBn || item.subjectName : item.subjectName,
                                section: item.section || 'ALL',
                                shift: item.shift || 'ALL',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                            title={isBN ? 'হাজিরা নিন' : 'Take Attendance'}
                          >
                            <span>{isBN ? 'হাজিরা' : 'Attend'}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          {editable && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleToggleConfirm(item)}
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10.5px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                              >
                                {item.isConfirmed
                                  ? isBN
                                    ? 'পেন্ডিং'
                                    : 'Pending'
                                  : isBN
                                    ? 'নিশ্চিত'
                                    : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleStartEdit(item)}
                                className="rounded-lg border border-indigo-200 bg-indigo-50 p-1.5 text-indigo-600 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300 cursor-pointer"
                                title={isBN ? 'এডিট করুন' : 'Edit allocation'}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {isDeletingConfirm ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={() => handleDelete(item)}
                                    className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isBN ? 'মুছুন' : 'Yes'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                                  >
                                    {isBN ? 'না' : 'No'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 cursor-pointer"
                                  title={isBN ? 'মুছে ফেলুন' : 'Delete allocation'}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Card View */
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredAssignments.map((item) => {
              const techKey =
                extractDepartmentKey(item.departmentCode || item.department) || item.departmentCode;
              const badgeCls =
                TECH_BADGE_STYLES[techKey] ||
                'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
              const editable = canManageAssignment(item);
              const { grpText, sh } = renderGroupShiftLabel(item);
              const isDeletingConfirm = confirmDeleteId === item.id;

              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-slate-50/70 p-4 transition dark:bg-slate-800/40 ${
                    editingId === item.id
                      ? 'border-amber-400 dark:border-amber-600'
                      : 'border-slate-200/80 hover:border-indigo-300 dark:border-slate-800 dark:hover:border-indigo-700/70'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${badgeCls}`}>
                          {techKey}
                        </span>
                        <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          {item.semester}
                        </span>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                          {grpText}
                        </span>
                        <span className="rounded-md bg-slate-200/60 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700/70 dark:text-slate-300">
                          {sh}
                        </span>
                      </div>

                      {item.isConfirmed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          {isBN ? 'নিশ্চিতকৃত' : 'Confirmed'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          <Clock className="h-3 w-3" />
                          {isBN ? 'অপেক্ষমাণ' : 'Pending'}
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                      {item.subjectCode && (
                        <span className="font-mono text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                          {item.subjectCode}
                        </span>
                      )}
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isBN ? item.subjectNameBn || item.subjectName : item.subjectName}
                      </h3>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <GraduationCap className="h-3.5 w-3.5 text-emerald-500" />
                        {item.teacherName}
                      </span>
                      <span className="text-slate-400">• {item.classType}</span>
                      {item.session && <span className="font-mono text-slate-400">• {item.session}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() =>
                        openAttendanceForClass({
                          allocationId: item.id,
                          department: techKey,
                          semester: item.semester,
                          subjectCode: item.subjectCode,
                          subjectName: isBN ? item.subjectNameBn || item.subjectName : item.subjectName,
                          section: item.section || 'ALL',
                          shift: item.shift || 'ALL',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer"
                    >
                      <span>{isBN ? 'এই ক্লাসের হাজিরা নিন' : 'Take Attendance'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    {editable && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleConfirm(item)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          {item.isConfirmed
                            ? isBN
                              ? 'পেন্ডিং করুন'
                              : 'Mark Pending'
                            : isBN
                              ? 'নিশ্চিত করুন'
                              : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleStartEdit(item)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 p-1.5 text-indigo-600 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300 cursor-pointer"
                          title={isBN ? 'এডিট করুন' : 'Edit allocation'}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {isDeletingConfirm ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleDelete(item)}
                              className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                            >
                              {isBN ? 'মুছুন' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {isBN ? 'না' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 cursor-pointer"
                            title={isBN ? 'মুছে ফেলুন' : 'Delete allocation'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
