import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { UserAvatar } from './UserAvatar';
import { Assignment, Notice, TeacherProfile } from '../../types';
import {
  Search,
  X,
  Users,
  BookOpen,
  FileText,
  Bell,
  Calendar,
  ArrowRight,
  Award,
  Clock,
  UserCheck,
  AlertCircle
} from 'lucide-react';
import { normalizeDigits } from '../../utils/academicUtils';

type SearchFilterTab = 'ALL' | 'ASSIGNMENTS' | 'NOTICES' | 'TEACHERS' | 'ROUTINES' | 'SUBJECTS';

export const GlobalSearchModal: React.FC = () => {
  const {
    role,
    isSearchOpen,
    setIsSearchOpen,
    teachers,
    subjects,
    notices,
    assignments,
    routines,
    results,
    setActiveTab,
    language
  } = useApp();

  const isBN = language === 'BN';
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<SearchFilterTab>('ALL');
  const [previewItem, setPreviewItem] = useState<
    | { type: 'ASSIGNMENT'; data: Assignment }
    | { type: 'NOTICE'; data: Notice }
    | null
  >(null);

  // Handle Cmd+K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (previewItem) {
          setPreviewItem(null);
        } else {
          setIsSearchOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setIsSearchOpen, previewItem]);

  useEffect(() => {
    if (!isSearchOpen) {
      setPreviewItem(null);
      setFilterTab('ALL');
    }
  }, [isSearchOpen]);

  const teacherMapById = useMemo(() => {
    const map = new Map<string, TeacherProfile>();
    (teachers || []).forEach(t => {
      if (t.id) map.set(t.id, t);
      if (t.userId) map.set(t.userId, t);
    });
    return map;
  }, [teachers]);

  const findTeacherForAssignment = (a: Assignment): TeacherProfile | undefined => {
    if (a.teacherId && teacherMapById.has(a.teacherId)) {
      return teacherMapById.get(a.teacherId);
    }
    const nameLower = (a.teacherName || '').trim().toLowerCase();
    if (!nameLower) return undefined;
    return (teachers || []).find(t => (t.name || '').trim().toLowerCase() === nameLower);
  };

  const findTeacherForNotice = (n: Notice): TeacherProfile | undefined => {
    const pubLower = (n.publishedBy || '').trim().toLowerCase();
    if (!pubLower) return undefined;
    return (teachers || []).find(t => {
      const tName = (t.name || '').trim().toLowerCase();
      return tName.length > 2 && pubLower.includes(tName);
    });
  };

  const doesActivityMatchTeacher = (
    authorName: string | undefined,
    authorId: string | undefined,
    teacher: TeacherProfile
  ): boolean => {
    if (authorId && (authorId === teacher.id || authorId === teacher.userId)) return true;
    const aName = (authorName || '').trim().toLowerCase();
    const tName = (teacher.name || '').trim().toLowerCase();
    if (!aName || !tName) return false;
    return aName === tName || aName.includes(tName) || tName.includes(aName);
  };

  // Sort latest assignments & notices for empty-query quick view
  const recentAssignments = useMemo(() => {
    return [...(assignments || [])].sort((a, b) =>
      String(b.createdAt || b.dueDate || '').localeCompare(String(a.createdAt || a.dueDate || ''))
    );
  }, [assignments]);

  const recentNotices = useMemo(() => {
    return [...(notices || [])].sort((a, b) =>
      String(b.publishDate || '').localeCompare(String(a.publishDate || ''))
    );
  }, [notices]);

  // Quick author chips (unique teachers/publishers who actually posted assignments or notices)
  const activeAuthorChips = useMemo(() => {
    const seen = new Set<string>();
    const chips: { label: string; count: number; type: 'ASSIGNMENT' | 'NOTICE' | 'BOTH' }[] = [];
    const counts = new Map<string, { label: string; asg: number; ntc: number }>();

    (assignments || []).forEach(a => {
      const raw = (a.teacherName || '').trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      const prev = counts.get(key) || { label: raw, asg: 0, ntc: 0 };
      prev.asg += 1;
      counts.set(key, prev);
    });
    (notices || []).forEach(n => {
      const raw = (n.publishedBy || '').replace(/\s*\([^)]*\)\s*$/, '').trim() || (n.publishedBy || '').trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      const prev = counts.get(key) || { label: raw, asg: 0, ntc: 0 };
      prev.ntc += 1;
      counts.set(key, prev);
    });

    counts.forEach(val => {
      const lower = val.label.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      chips.push({
        label: val.label,
        count: val.asg + val.ntc,
        type: val.asg > 0 && val.ntc > 0 ? 'BOTH' : val.asg > 0 ? 'ASSIGNMENT' : 'NOTICE'
      });
    });

    return chips.sort((a, b) => b.count - a.count).slice(0, 6);
  }, [assignments, notices]);

  if (!isSearchOpen) return null;

  const q = query.trim().toLowerCase();
  const qNorm = normalizeDigits(query).trim().toLowerCase();

  const filteredTeachers = q
    ? (teachers || []).filter(
        t =>
          (t.name || '').toLowerCase().includes(q) ||
          (t.department || '').toLowerCase().includes(q) ||
          (t.designation || '').toLowerCase().includes(q) ||
          (t.email || '').toLowerCase().includes(q) ||
          (t.subjects || []).some(s => String(s || '').toLowerCase().includes(q))
      )
    : [];

  const filteredAssignments = q
    ? recentAssignments.filter(a => {
        const linkedTeacher = findTeacherForAssignment(a);
        return (
          (a.title || '').toLowerCase().includes(q) ||
          (a.description || '').toLowerCase().includes(q) ||
          (a.subjectName || '').toLowerCase().includes(q) ||
          normalizeDigits(a.subjectCode || '').toLowerCase().includes(qNorm) ||
          (a.teacherName || '').toLowerCase().includes(q) ||
          (a.department || '').toLowerCase().includes(q) ||
          (a.semester || '').toLowerCase().includes(q) ||
          normalizeDigits(a.dueDate || '').toLowerCase().includes(qNorm) ||
          (linkedTeacher?.name || '').toLowerCase().includes(q) ||
          (linkedTeacher?.email || '').toLowerCase().includes(q) ||
          (linkedTeacher?.designation || '').toLowerCase().includes(q)
        );
      })
    : [];

  const filteredNotices = q
    ? recentNotices.filter(n => {
        const linkedTeacher = findTeacherForNotice(n);
        return (
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.publishedBy || '').toLowerCase().includes(q) ||
          (n.category || '').toLowerCase().includes(q) ||
          (n.targetRole || '').toLowerCase().includes(q) ||
          normalizeDigits(n.publishDate || '').toLowerCase().includes(qNorm) ||
          (linkedTeacher?.name || '').toLowerCase().includes(q) ||
          (linkedTeacher?.department || '').toLowerCase().includes(q)
        );
      })
    : [];

  const filteredRoutines = q
    ? (routines || []).filter(
        r =>
          (r.subjectName || '').toLowerCase().includes(q) ||
          normalizeDigits(r.subjectCode || '').toLowerCase().includes(qNorm) ||
          (r.teacherName || '').toLowerCase().includes(q) ||
          (r.day || '').toLowerCase().includes(q) ||
          (r.roomNumber || '').toLowerCase().includes(q) ||
          (r.department || '').toLowerCase().includes(q) ||
          (r.semester || '').toLowerCase().includes(q)
      )
    : [];

  const filteredSubjects = q
    ? (subjects || [])
        .filter(
          s =>
            (s.name || '').toLowerCase().includes(q) ||
            normalizeDigits(s.code || '').toLowerCase().includes(qNorm) ||
            (s.department || '').toLowerCase().includes(q) ||
            (s.semester || '').toLowerCase().includes(q) ||
            (s.teacherName || '').toLowerCase().includes(q)
        )
        .slice(0, 12)
    : [];

  const normalizedQueryDigits = normalizeDigits(query).replace(/\D/g, '');
  const isRollOrResultQuery =
    Boolean(q) &&
    (normalizedQueryDigits.length >= 4 ||
      q.includes('result') ||
      q.includes('রেজাল্ট') ||
      q.includes('রোল') ||
      q.includes('bteb') ||
      q.includes('cgpa') ||
      q.includes('gpa'));

  const filteredResults = q
    ? (results || []).filter(
        r =>
          normalizeDigits(r.rollNumber || '').toLowerCase().includes(qNorm) ||
          (r.studentName || '').toLowerCase().includes(q) ||
          (r.semester || '').toLowerCase().includes(q)
      )
    : [];

  const resultTargetTab = role === 'STUDENT' ? 'results_student' : 'results_teacher';
  const assignmentTargetTab = role === 'STUDENT' ? 'assignments_student' : 'assignments_teacher';
  const routineTargetTab = role === 'STUDENT' ? 'routine_student' : role === 'HOD' ? 'routine_hod' : 'routine_teacher';

  const totalResults =
    filteredTeachers.length +
    filteredSubjects.length +
    filteredNotices.length +
    filteredAssignments.length +
    filteredRoutines.length +
    filteredResults.length +
    (isRollOrResultQuery ? 1 : 0);

  const navigateToTab = (tab: string) => {
    setActiveTab(tab);
    setIsSearchOpen(false);
    setPreviewItem(null);
  };

  const getCategoryBadgeClass = (category: string) => {
    switch (category) {
      case 'Exam':
      case 'Emergency':
        return 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300';
      case 'Event':
        return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300';
      case 'Academic':
        return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300';
      case 'Holiday':
        return 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300';
      default:
        return 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300';
    }
  };

  const showSection = (section: SearchFilterTab) =>
    filterTab === 'ALL' || filterTab === section;

  // Assignments & Notices displayed in empty state (respecting filter tab)
  const emptyAssignments = recentAssignments.slice(0, 5);
  const emptyNotices = recentNotices.slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-4 pt-12 sm:pt-16 backdrop-blur-sm"
      onClick={e => {
        if (e.target === e.currentTarget) setIsSearchOpen(false);
      }}
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-in fade-in zoom-in-95 duration-200">
        {/* Search Input Header */}
        <div className="flex items-center border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <Search className="h-5 w-5 text-indigo-500 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setPreviewItem(null);
            }}
            placeholder={
              isBN
                ? 'শিক্ষকের নাম, অ্যাসাইনমেন্ট, নোটিশ, প্রকাশক বা বিষয় লিখুন...'
                : 'Search teacher name, who posted which assignment or notice...'
            }
            autoFocus
            className="ml-3 flex-1 bg-transparent text-sm font-medium text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPreviewItem(null);
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              title={isBN ? 'মুছে ফেলুন' : 'Clear search'}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            className="ml-2 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            ESC
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-4 py-2 dark:border-slate-800/80 dark:bg-slate-950/40 scrollbar-none">
          {[
            {
              id: 'ALL' as SearchFilterTab,
              label: isBN ? 'সকল' : 'All',
              count: q ? totalResults : (assignments || []).length + (notices || []).length
            },
            {
              id: 'ASSIGNMENTS' as SearchFilterTab,
              label: isBN ? 'অ্যাসাইনমেন্ট' : 'Assignments',
              count: q ? filteredAssignments.length : (assignments || []).length
            },
            {
              id: 'NOTICES' as SearchFilterTab,
              label: isBN ? 'নোটিশ' : 'Notices',
              count: q ? filteredNotices.length : (notices || []).length
            },
            {
              id: 'TEACHERS' as SearchFilterTab,
              label: isBN ? 'শিক্ষক' : 'Teachers',
              count: q ? filteredTeachers.length : (teachers || []).length
            },
            {
              id: 'ROUTINES' as SearchFilterTab,
              label: isBN ? 'রুটিন' : 'Routines',
              count: q ? filteredRoutines.length : (routines || []).length
            },
            {
              id: 'SUBJECTS' as SearchFilterTab,
              label: isBN ? 'বিষয়সমূহ' : 'Subjects',
              count: q ? filteredSubjects.length : (subjects || []).length
            }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterTab(tab.id);
                setPreviewItem(null);
              }}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                  filterTab === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Inline Preview Card for Selected Assignment or Notice */}
        {previewItem && (
          <div className="border-b border-indigo-200/80 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/30">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      previewItem.type === 'ASSIGNMENT'
                        ? 'bg-violet-600 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {previewItem.type === 'ASSIGNMENT'
                      ? isBN
                        ? 'অ্যাসাইনমেন্ট বিস্তারিত'
                        : 'Assignment Detail'
                      : isBN
                      ? 'নোটিশ বিস্তারিত'
                      : 'Notice Detail'}
                  </span>
                  {previewItem.type === 'ASSIGNMENT' ? (
                    <span className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                      {isBN ? 'প্রদানকারী শিক্ষক:' : 'Assigned by:'} {previewItem.data.teacherName || (isBN ? 'উল্লেখ নেই' : 'Unknown')}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      {isBN ? 'প্রকাশক:' : 'Published by:'} {previewItem.data.publishedBy || (isBN ? 'প্রশাসন' : 'Administration')}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {previewItem.data.title}
                </h4>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                  {previewItem.type === 'ASSIGNMENT'
                    ? previewItem.data.description || (isBN ? 'কোনো অতিরিক্ত বিবরণ নেই।' : 'No additional description provided.')
                    : previewItem.data.content || (isBN ? 'কোনো অতিরিক্ত বিবরণ নেই।' : 'No content provided.')}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {previewItem.type === 'ASSIGNMENT' ? (
                    <>
                      <span>{previewItem.data.subjectCode ? `${previewItem.data.subjectCode} • ` : ''}{previewItem.data.subjectName}</span>
                      <span>• {previewItem.data.department} ({previewItem.data.semester})</span>
                      <span>• {isBN ? 'শেষ সময়:' : 'Due:'} {previewItem.data.dueDate}</span>
                      <span>• {isBN ? 'নম্বর:' : 'Marks:'} {previewItem.data.maxMarks}</span>
                    </>
                  ) : (
                    <>
                      <span>{isBN ? 'ক্যাটাগরি:' : 'Category:'} {previewItem.data.category}</span>
                      <span>• {isBN ? 'তারিখ:' : 'Date:'} {previewItem.data.publishDate}</span>
                      <span>• {isBN ? 'যাদের জন্য:' : 'Audience:'} {previewItem.data.targetRole}</span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-white/80 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() =>
                  navigateToTab(previewItem.type === 'ASSIGNMENT' ? assignmentTargetTab : 'notices')
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 transition cursor-pointer"
              >
                <span>
                  {previewItem.type === 'ASSIGNMENT'
                    ? isBN
                      ? 'অ্যাসাইনমেন্ট পেজে যান'
                      : 'Open Assignments Page'
                    : isBN
                    ? 'নোটিশ বোর্ডে যান'
                    : 'Open Notices Page'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Search Results Body */}
        <div className="max-h-[60vh] overflow-y-auto p-4 space-y-5 scrollbar-none">
          {/* EMPTY QUERY: Show recent assignments by teacher & recent notices by publisher */}
          {!q && (
            <div className="space-y-5">
              {activeAuthorChips.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
                    <span>
                      {isBN
                        ? 'যারা অ্যাসাইনমেন্ট বা নোটিশ দিয়েছেন (ক্লিক করে খুঁজুন)'
                        : 'Filter by Teacher / Publisher'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeAuthorChips.map(chip => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setQuery(chip.label)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/50 transition cursor-pointer"
                      >
                        <span>{chip.label}</span>
                        <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                          {chip.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showSection('ASSIGNMENTS') && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <FileText className="h-3.5 w-3.5 text-violet-500" />
                      <span>
                        {isBN
                          ? `সাম্প্রতিক অ্যাসাইনমেন্ট ও প্রদানকারী শিক্ষক (${assignments.length})`
                          : `Recent Assignments & Assigned Teachers (${assignments.length})`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateToTab(assignmentTargetTab)}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      {isBN ? 'সব দেখুন' : 'View all'}
                    </button>
                  </div>
                  {emptyAssignments.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
                      {isBN ? 'এখনো কোনো অ্যাসাইনমেন্ট প্রকাশ করা হয়নি।' : 'No assignments published yet.'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {emptyAssignments.map(a => {
                        const tObj = findTeacherForAssignment(a);
                        return (
                          <div
                            key={a.id}
                            onClick={() => setPreviewItem({ type: 'ASSIGNMENT', data: a })}
                            className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 transition-all hover:border-violet-300 hover:bg-violet-50/60 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-violet-800"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar src={tObj?.avatar} name={a.teacherName || 'Teacher'} size="xs" />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  {a.title}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                  <span className="font-bold text-violet-600 dark:text-violet-400">
                                    {isBN ? 'শিক্ষক:' : 'By:'} {a.teacherName || (isBN ? 'উল্লেখ নেই' : 'Faculty')}
                                  </span>
                                  <span>• {a.subjectCode ? `${a.subjectCode} - ` : ''}{a.subjectName}</span>
                                  <span>• {isBN ? 'শেষ:' : 'Due:'} {a.dueDate}</span>
                                </div>
                              </div>
                            </div>
                            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {showSection('NOTICES') && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <Bell className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {isBN
                          ? `সাম্প্রতিক নোটিশ ও প্রকাশক (${notices.length})`
                          : `Recent Notices & Publishers (${notices.length})`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateToTab('notices')}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      {isBN ? 'সব দেখুন' : 'View all'}
                    </button>
                  </div>
                  {emptyNotices.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
                      {isBN ? 'এখনো কোনো নোটিশ প্রকাশ করা হয়নি।' : 'No notices published yet.'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {emptyNotices.map(n => (
                        <div
                          key={n.id}
                          onClick={() => setPreviewItem({ type: 'NOTICE', data: n })}
                          className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 transition-all hover:border-amber-300 hover:bg-amber-50/60 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-amber-800"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${getCategoryBadgeClass(n.category)}`}>
                                {n.category}
                              </span>
                              <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {n.title}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 dark:text-slate-400">
                              <span className="font-bold text-amber-600 dark:text-amber-400">
                                {isBN ? 'প্রকাশক:' : 'By:'} {n.publishedBy || (isBN ? 'প্রশাসন' : 'Admin')}
                              </span>
                              <span>• {n.publishDate}</span>
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(filterTab === 'TEACHERS' || filterTab === 'ROUTINES' || filterTab === 'SUBJECTS') && (
                <div className="py-6 text-center text-xs text-slate-400">
                  {isBN
                    ? 'উপরের সার্চ বক্সে শিক্ষকের নাম, বিষয় বা কোড লিখে খুঁজুন।'
                    : 'Type a teacher name, subject code, or keyword above to filter.'}
                </div>
              )}
            </div>
          )}

          {/* NO MATCHES */}
          {q && totalResults === 0 && (
            <div className="py-10 text-center text-xs text-slate-500">
              {isBN
                ? `"${query}" এর সাথে মিল রেখে কোনো শিক্ষক, অ্যাসাইনমেন্ট বা নোটিশ পাওয়া যায়নি।`
                : `No matching teachers, assignments, notices, or records found for "${query}".`}
            </div>
          )}

          {/* Board / Roll Result Shortcut & Matched Results */}
          {q && filterTab === 'ALL' && (isRollOrResultQuery || filteredResults.length > 0) && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <Award className="h-3.5 w-3.5 text-emerald-500" />
                <span>{isBN ? 'ফলাফল ও BTEB বোর্ড রেজাল্ট' : 'Results & BTEB Board Check'}</span>
              </div>
              <div className="space-y-1.5">
                {filteredResults.slice(0, 5).map(r => (
                  <div
                    key={r.id}
                    onClick={() => navigateToTab(resultTargetTab)}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-2.5 transition-all hover:border-emerald-400 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {r.studentName} — Roll: {r.rollNumber} ({r.semester})
                      </div>
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                        {Number(r.gpa) > 0 ? `GPA: ${Number(r.gpa).toFixed(2)}` : 'Referred / W/H'} • {r.department}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-emerald-500" />
                  </div>
                ))}

                {isRollOrResultQuery && (
                  <div
                    onClick={() => navigateToTab(resultTargetTab)}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-2.5 transition-all hover:border-indigo-400 dark:border-indigo-900/50 dark:bg-indigo-950/30"
                  >
                    <div>
                      <div className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                        {normalizedQueryDigits.length >= 4
                          ? isBN
                            ? `রোল ${normalizedQueryDigits} এর BTEB বোর্ড রেজাল্ট চেক করুন`
                            : `Check Live BTEB Board Result for Roll ${normalizedQueryDigits}`
                          : isBN
                          ? 'বোর্ড রেজাল্ট ও ট্রান্সক্রিপ্ট পেজ খুলুন'
                          : 'Open Board Result & Transcript Checker'}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {isBN ? 'সরাসরি result.bteb.gov.bd থেকে রেজাল্ট দেখুন' : 'Search official BTEB results & sync transcript'}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-indigo-500" />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Assignments (Prominently shows WHICH TEACHER gave WHICH assignment) */}
          {q && showSection('ASSIGNMENTS') && filteredAssignments.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <FileText className="h-3.5 w-3.5 text-violet-500" />
                <span>
                  {isBN
                    ? `অ্যাসাইনমেন্টসমূহ (${filteredAssignments.length})`
                    : `Assignments (${filteredAssignments.length})`}
                </span>
              </div>
              <div className="space-y-1.5">
                {filteredAssignments.map(a => {
                  const tObj = findTeacherForAssignment(a);
                  return (
                    <div
                      key={a.id}
                      onClick={() => setPreviewItem({ type: 'ASSIGNMENT', data: a })}
                      className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition-all hover:border-violet-300 hover:bg-violet-50/50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-violet-800"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <UserAvatar src={tObj?.avatar} name={a.teacherName || 'Teacher'} size="xs" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {a.title}
                          </div>
                          {a.description && (
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {a.description}
                            </div>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
                            <span className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-1.5 py-0.5 font-bold text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
                              {isBN ? 'শিক্ষক:' : 'By:'} {a.teacherName || (isBN ? 'উল্লেখ নেই' : 'Faculty')}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {a.subjectCode ? `${a.subjectCode}: ` : ''}{a.subjectName}
                            </span>
                            <span className="text-slate-400">• {a.semester}</span>
                            <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
                              <Clock className="h-2.5 w-2.5" />
                              {isBN ? 'শেষ সময়:' : 'Due:'} {a.dueDate}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 mt-1" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notices (Prominently shows WHO posted WHICH notice) */}
          {q && showSection('NOTICES') && filteredNotices.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <Bell className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  {isBN ? `ক্যাম্পাস নোটিশ (${filteredNotices.length})` : `Notices (${filteredNotices.length})`}
                </span>
              </div>
              <div className="space-y-1.5">
                {filteredNotices.map(n => {
                  const tObj = findTeacherForNotice(n);
                  return (
                    <div
                      key={n.id}
                      onClick={() => setPreviewItem({ type: 'NOTICE', data: n })}
                      className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition-all hover:border-amber-300 hover:bg-amber-50/50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-amber-800"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <UserAvatar src={tObj?.avatar} name={n.publishedBy || 'Admin'} size="xs" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${getCategoryBadgeClass(n.category)}`}>
                              {n.category}
                            </span>
                            {n.isImportant && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-600 dark:text-rose-400">
                                <AlertCircle className="h-2.5 w-2.5" />
                                {isBN ? 'জরুরি' : 'Important'}
                              </span>
                            )}
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {n.title}
                            </span>
                          </div>
                          {n.content && (
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {n.content}
                            </div>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              {isBN ? 'প্রকাশক:' : 'By:'} {n.publishedBy || (isBN ? 'প্রশাসন' : 'Administration')}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">{n.publishDate}</span>
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 mt-1" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Teachers (With inline summary of assignments & notices each teacher posted) */}
          {q && showSection('TEACHERS') && filteredTeachers.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <Users className="h-3.5 w-3.5 text-indigo-500" />
                <span>
                  {isBN ? `শিক্ষকবৃন্দ (${filteredTeachers.length})` : `Teachers (${filteredTeachers.length})`}
                </span>
              </div>
              <div className="space-y-2">
                {filteredTeachers.map(t => {
                  const tAssignments = recentAssignments.filter(a =>
                    doesActivityMatchTeacher(a.teacherName, a.teacherId, t)
                  );
                  const tNotices = recentNotices.filter(n =>
                    doesActivityMatchTeacher(n.publishedBy, undefined, t)
                  );
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition-all hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-900"
                    >
                      <div
                        onClick={() => navigateToTab('directory')}
                        className="flex cursor-pointer items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar src={t.avatar} name={t.name} size="xs" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {t.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {t.designation} • {t.department}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </div>

                      {/* Linked Assignments & Notices badges for this teacher */}
                      {(tAssignments.length > 0 || tNotices.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/60">
                          {tAssignments.map(a => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => setPreviewItem({ type: 'ASSIGNMENT', data: a })}
                              className="inline-flex items-center gap-1 rounded-lg bg-violet-100/90 px-2 py-1 text-[10px] font-semibold text-violet-800 hover:bg-violet-200 dark:bg-violet-950/70 dark:text-violet-200 dark:hover:bg-violet-900 transition cursor-pointer"
                            >
                              <FileText className="h-3 w-3" />
                              <span className="max-w-[200px] truncate">{a.title}</span>
                            </button>
                          ))}
                          {tNotices.map(n => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => setPreviewItem({ type: 'NOTICE', data: n })}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-100/90 px-2 py-1 text-[10px] font-semibold text-amber-800 hover:bg-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900 transition cursor-pointer"
                            >
                              <Bell className="h-3 w-3" />
                              <span className="max-w-[200px] truncate">{n.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Routines */}
          {q && showSection('ROUTINES') && filteredRoutines.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <Calendar className="h-3.5 w-3.5 text-sky-500" />
                <span>
                  {isBN ? `ক্লাস রুটিন (${filteredRoutines.length})` : `Routines (${filteredRoutines.length})`}
                </span>
              </div>
              <div className="space-y-1.5">
                {filteredRoutines.map(r => (
                  <div
                    key={r.id}
                    onClick={() => navigateToTab(routineTargetTab)}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 transition-all hover:border-sky-300 hover:bg-sky-50/50 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {r.day} • {r.timeSlot} — {r.subjectName}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {isBN ? 'শিক্ষক:' : 'Teacher:'} {r.teacherName || 'N/A'} • {r.roomNumber || 'TBA'} • {r.semester}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subjects */}
          {q && showSection('SUBJECTS') && filteredSubjects.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <BookOpen className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  {isBN
                    ? `BTEB কোর্স ও বিষয়সমূহ (${filteredSubjects.length})`
                    : `Courses & BTEB Subjects (${filteredSubjects.length})`}
                </span>
              </div>
              <div className="space-y-1.5">
                {filteredSubjects.map(s => (
                  <div
                    key={s.id}
                    onClick={() => navigateToTab('syllabus_bteb')}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 transition-all hover:border-emerald-200 hover:bg-emerald-50/50 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">{s.code}</span>: {s.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {s.department} • {s.semester} • {s.credits} Credits
                        {s.teacherName ? ` • ${s.teacherName}` : ''}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
