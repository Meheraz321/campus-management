import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { TeacherProfile } from '../../types';
import { UserAvatar } from './UserAvatar';
import {
  Users,
  Search,
  Building2,
  Mail,
  Phone,
  Award,
  BookOpen,
  Clock,
  MapPin,
  GraduationCap,
  ShieldCheck,
  ChevronRight,
  Filter,
  ArrowLeft
} from 'lucide-react';

interface PublicFacultyDirectoryProps {
  onBackToAuth?: () => void;
  isGuestView?: boolean;
}

export const PublicFacultyDirectory: React.FC<PublicFacultyDirectoryProps> = ({
  onBackToAuth,
  isGuestView = false
}) => {
  const { teachers, departments, role, setActiveTab, language } = useApp();
  const isBN = language === 'BN';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [selectedRank, setSelectedRank] = useState<string>('ALL');
  const [activeTeacherModal, setActiveTeacherModal] = useState<TeacherProfile | null>(null);

  useEffect(() => {
    if (!activeTeacherModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTeacherModal(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeTeacherModal]);

  // Helper to match faculty member against a Department (supports Bengali names, English names, and codes like ET/EEE)
  const matchesFacultyDepartment = (fac: TeacherProfile, dept: { code: string; name: string }): boolean => {
    const fDept = (fac.department || '').trim().toLowerCase();
    const fCode = (fac.departmentCode || '').trim().toUpperCase();
    const dCode = (dept.code || '').trim().toUpperCase();
    const dName = (dept.name || '').trim().toLowerCase();

    const normalizedFCode = fCode === 'EEE' ? 'ET' : fCode;
    const normalizedDCode = dCode === 'EEE' ? 'ET' : dCode;
    const hasValidFCode = Boolean(normalizedFCode) && !['NULL', 'NONE', 'N/A'].includes(normalizedFCode);

    if (hasValidFCode && normalizedDCode) {
      return normalizedFCode === normalizedDCode;
    }

    if (fDept && dName && (fDept === dName || fDept.startsWith(dName) || dName.startsWith(fDept))) {
      return true;
    }

    if (normalizedDCode === 'CST') {
      return fDept.includes('computer') || fDept.includes('কম্পিউটার');
    }
    if (normalizedDCode === 'ET') {
      return fDept.includes('electrical') || fDept.includes('ইলেকট্রিক্যাল');
    }
    if (dCode === 'ENT') {
      return fDept.includes('electronics') || fDept.includes('ইলেকট্রনিক্স');
    }
    if (dCode === 'TCT') {
      return fDept.includes('telecommunication') || fDept.includes('টেলিকমিউনিকেশন');
    }
    if (dCode === 'NON-TECH') {
      return (
        fDept.includes('non-tech') ||
        fDept.includes('নন-টেক') ||
        ((fac.category || '').toUpperCase() === 'NON_TECH' && !fCode)
      );
    }
    if (dCode === 'ADMIN') {
      return (
        fDept.includes('administration') ||
        fDept.includes('প্রশাসন') ||
        fDept.includes('academic in-charge') ||
        Boolean(fac.isPrincipal) ||
        (fac.role || '').toUpperCase() === 'PRINCIPAL' ||
        (fac.category || '').toUpperCase() === 'ADMIN'
      );
    }
    return false;
  };

  // Helper function to assign hierarchy rank (1 to 6) with cohesive executive color tokens
  const getHierarchyRank = (
    designation: string,
    isPrincipal?: boolean,
    facRole?: string,
    isHOD?: boolean
  ): {
    rank: number;
    label: string;
    bgClass: string;
    textClass: string;
    stripeClass: string;
    dotClass: string;
    avatarRingClass: string;
    designationClass: string;
    iconBgClass: string;
    iconColorClass: string;
    glowColor: string;
    ctaClass: string;
  } => {
    const des = (designation || '').toLowerCase();
    const roleUpper = (facRole || '').toUpperCase();
    if (isPrincipal || roleUpper === 'PRINCIPAL' || des.includes('principal') || des.includes('vice chancellor')) {
      return {
        rank: 1,
        label: isBN ? 'লেভেল ১: ক্যাম্পাস প্রিন্সিপাল' : 'Level 1: Campus Principal',
        bgClass: 'bg-amber-500/12 border-amber-400/35 dark:bg-amber-500/[0.14] dark:border-amber-400/30',
        textClass: 'text-amber-700 dark:text-amber-200',
        stripeClass: 'from-amber-400 via-orange-500 to-amber-300',
        dotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]',
        avatarRingClass: 'from-amber-400 via-orange-500 to-yellow-300',
        designationClass: 'text-amber-700 dark:text-amber-300',
        iconBgClass: 'bg-amber-500/10 dark:bg-amber-500/[0.12]',
        iconColorClass: 'text-amber-600 dark:text-amber-300',
        glowColor: 'rgba(245, 158, 11, 0.22)',
        ctaClass:
          'border-amber-500/30 bg-amber-500/10 text-amber-800 hover:border-transparent hover:bg-gradient-to-r hover:from-amber-500 hover:to-orange-500 hover:text-white hover:shadow-[0_10px_24px_-8px_rgba(245,158,11,0.55)] dark:border-amber-400/25 dark:bg-amber-400/[0.10] dark:text-amber-200 dark:hover:text-white',
      };
    }
    if (
      isHOD ||
      roleUpper === 'HOD' ||
      roleUpper === 'CI' ||
      des.includes('chief instructor') ||
      des.includes('head') ||
      des.includes('hod')
    ) {
      const isCI = roleUpper === 'CI' || des.includes('chief instructor');
      return {
        rank: 2,
        label: isCI
          ? isBN
            ? 'লেভেল ২: চিফ ইনস্ট্রাক্টর (CI)'
            : 'Level 2: Chief Instructor (CI)'
          : isBN
            ? 'লেভেল ২: বিভাগীয় প্রধান (HOD)'
            : 'Level 2: Head of Department (HOD)',
        bgClass: isCI
          ? 'bg-sky-500/12 border-sky-400/35 dark:bg-sky-500/[0.14] dark:border-sky-400/30'
          : 'bg-violet-500/12 border-violet-400/35 dark:bg-violet-500/[0.14] dark:border-violet-400/30',
        textClass: isCI ? 'text-sky-700 dark:text-sky-200' : 'text-violet-700 dark:text-violet-200',
        stripeClass: isCI
          ? 'from-sky-400 via-blue-500 to-cyan-300'
          : 'from-violet-400 via-purple-500 to-fuchsia-400',
        dotClass: isCI
          ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
          : 'bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.85)]',
        avatarRingClass: isCI
          ? 'from-sky-400 via-blue-500 to-cyan-300'
          : 'from-violet-400 via-purple-500 to-fuchsia-400',
        designationClass: isCI ? 'text-sky-700 dark:text-sky-300' : 'text-violet-700 dark:text-violet-300',
        iconBgClass: isCI
          ? 'bg-sky-500/10 dark:bg-sky-500/[0.12]'
          : 'bg-violet-500/10 dark:bg-violet-500/[0.12]',
        iconColorClass: isCI ? 'text-sky-600 dark:text-sky-300' : 'text-violet-600 dark:text-violet-300',
        glowColor: isCI ? 'rgba(56, 189, 248, 0.20)' : 'rgba(139, 92, 246, 0.22)',
        ctaClass: isCI
          ? 'border-sky-500/25 bg-sky-500/10 text-sky-800 hover:border-transparent hover:bg-gradient-to-r hover:from-sky-500 hover:to-blue-600 hover:text-white hover:shadow-[0_10px_24px_-8px_rgba(14,165,233,0.55)] dark:border-sky-400/25 dark:bg-sky-400/[0.10] dark:text-sky-200 dark:hover:text-white'
          : 'border-violet-500/25 bg-violet-500/10 text-violet-800 hover:border-transparent hover:bg-gradient-to-r hover:from-violet-500 hover:to-fuchsia-600 hover:text-white hover:shadow-[0_10px_24px_-8px_rgba(139,92,246,0.55)] dark:border-violet-400/25 dark:bg-violet-400/[0.10] dark:text-violet-200 dark:hover:text-white',
      };
    }
    if ((des.includes('professor') && !des.includes('associate') && !des.includes('assistant')) || des.includes('senior instructor')) {
      return {
        rank: 3,
        label: des.includes('senior instructor')
          ? isBN
            ? 'লেভেল ৩: সিনিয়র ইনস্ট্রাক্টর'
            : 'Level 3: Senior Instructor'
          : isBN
            ? 'লেভেল ৩: পূর্ণ অধ্যাপক'
            : 'Level 3: Full Professor',
        bgClass: 'bg-indigo-500/12 border-indigo-400/35 dark:bg-indigo-500/[0.14] dark:border-indigo-400/30',
        textClass: 'text-indigo-700 dark:text-indigo-200',
        stripeClass: 'from-indigo-400 via-blue-500 to-violet-400',
        dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]',
        avatarRingClass: 'from-indigo-400 via-blue-500 to-violet-400',
        designationClass: 'text-indigo-700 dark:text-indigo-300',
        iconBgClass: 'bg-indigo-500/10 dark:bg-indigo-500/[0.12]',
        iconColorClass: 'text-indigo-600 dark:text-indigo-300',
        glowColor: 'rgba(99, 102, 241, 0.20)',
        ctaClass:
          'border-indigo-500/25 bg-indigo-500/10 text-indigo-800 hover:border-transparent hover:bg-gradient-to-r hover:from-indigo-500 hover:to-violet-600 hover:text-white hover:shadow-[0_10px_24px_-8px_rgba(99,102,241,0.55)] dark:border-indigo-400/25 dark:bg-indigo-400/[0.10] dark:text-indigo-200 dark:hover:text-white',
      };
    }
    if (des.includes('associate professor') || (des.includes('instructor') && !des.includes('junior'))) {
      return {
        rank: 4,
        label: des.includes('instructor')
          ? isBN
            ? 'লেভেল ৪: ইনস্ট্রাক্টর (টেক)'
            : 'Level 4: Instructor (Tech)'
          : isBN
            ? 'লেভেল ৪: সহযোগী অধ্যাপক'
            : 'Level 4: Associate Professor',
        bgClass: 'bg-cyan-500/12 border-cyan-400/35 dark:bg-cyan-500/[0.14] dark:border-cyan-400/30',
        textClass: 'text-cyan-700 dark:text-cyan-200',
        stripeClass: 'from-cyan-400 via-teal-400 to-blue-400',
        dotClass: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]',
        avatarRingClass: 'from-cyan-400 via-teal-400 to-blue-400',
        designationClass: 'text-cyan-700 dark:text-cyan-300',
        iconBgClass: 'bg-cyan-500/10 dark:bg-cyan-500/[0.12]',
        iconColorClass: 'text-cyan-600 dark:text-cyan-300',
        glowColor: 'rgba(6, 182, 212, 0.18)',
        ctaClass:
          'border-cyan-500/25 bg-cyan-500/10 text-cyan-800 hover:border-transparent hover:bg-gradient-to-r hover:from-cyan-500 hover:to-blue-600 hover:text-white hover:shadow-[0_10px_24px_-8px_rgba(6,182,212,0.5)] dark:border-cyan-400/25 dark:bg-cyan-400/[0.10] dark:text-cyan-200 dark:hover:text-white',
      };
    }
    if (des.includes('assistant professor') || des.includes('junior instructor')) {
      return {
        rank: 5,
        label: des.includes('junior instructor')
          ? isBN
            ? 'লেভেল ৫: জুনিয়র ইনস্ট্রাক্টর'
            : 'Level 5: Junior Instructor'
          : isBN
            ? 'লেভেল ৫: সহকারী অধ্যাপক'
            : 'Level 5: Assistant Professor',
        bgClass: 'bg-emerald-500/12 border-emerald-400/35 dark:bg-emerald-500/[0.14] dark:border-emerald-400/30',
        textClass: 'text-emerald-700 dark:text-emerald-200',
        stripeClass: 'from-emerald-400 via-teal-400 to-cyan-400',
        dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
        avatarRingClass: 'from-emerald-400 via-teal-400 to-cyan-400',
        designationClass: 'text-emerald-700 dark:text-emerald-300',
        iconBgClass: 'bg-emerald-500/10 dark:bg-emerald-500/[0.12]',
        iconColorClass: 'text-emerald-600 dark:text-emerald-300',
        glowColor: 'rgba(16, 185, 129, 0.18)',
        ctaClass:
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 hover:border-transparent hover:bg-gradient-to-r hover:from-emerald-500 hover:to-teal-600 hover:text-white hover:shadow-[0_10px_24px_-8px_rgba(16,185,129,0.5)] dark:border-emerald-400/25 dark:bg-emerald-400/[0.10] dark:text-emerald-200 dark:hover:text-white',
      };
    }
    return {
      rank: 6,
      label: isBN ? 'লেভেল ৬: প্রভাষক / শিক্ষক' : 'Level 6: Faculty Lecturer',
      bgClass: 'bg-slate-500/12 border-slate-400/30 dark:bg-slate-400/[0.10] dark:border-slate-400/20',
      textClass: 'text-slate-700 dark:text-slate-200',
      stripeClass: 'from-slate-400 via-indigo-400 to-slate-300',
      dotClass: 'bg-slate-400 shadow-[0_0_6px_rgba(148,163,184,0.65)]',
      avatarRingClass: 'from-slate-300 via-indigo-400 to-slate-400',
      designationClass: 'text-slate-700 dark:text-slate-300',
      iconBgClass: 'bg-slate-500/10 dark:bg-white/[0.06]',
      iconColorClass: 'text-slate-600 dark:text-slate-300',
      glowColor: 'rgba(148, 163, 184, 0.16)',
      ctaClass:
        'border-slate-300 bg-slate-100 text-slate-800 hover:border-transparent hover:bg-gradient-to-r hover:from-slate-700 hover:to-indigo-600 hover:text-white dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:text-white',
    };
  };

  // Keep only official institutional faculty in the public directory (exclude self-registered accounts)
  const allFaculty: TeacherProfile[] = (teachers || []).filter(fac => {
    if (!fac) return false;
    if (fac.isSelfRegistered === true || fac.publicDirectory === false) return false;
    if (/^tch-(tch|hod|pri)-\d{10,}$/.test(String(fac.id || ''))) return false;
    return true;
  });

  // Sort faculty serially by hierarchy rank ascending (Level 1 Principal down to Level 6 Lecturers)
  const sortedFaculty = [...allFaculty].sort((a, b) => {
    const rankA = getHierarchyRank(a.designation || '', Boolean(a.isPrincipal), a.role, Boolean(a.isHOD || a.isDepartmentHead)).rank;
    const rankB = getHierarchyRank(b.designation || '', Boolean(b.isPrincipal), b.role, Boolean(b.isHOD || b.isDepartmentHead)).rank;
    if (rankA !== rankB) return rankA - rankB;
    return (a.name || '').localeCompare(b.name || '');
  });

  // Filter faculty by search query, department, and rank level
  const filteredFaculty = sortedFaculty.filter(fac => {
    const dept = fac.department || '';
    const selectedDeptObj = (departments || []).find(d => d.name === selectedDepartment || d.code === selectedDepartment);
    const matchesDept =
      selectedDepartment === 'ALL' ||
      (selectedDeptObj ? matchesFacultyDepartment(fac, selectedDeptObj) : dept === selectedDepartment);

    const facRank = getHierarchyRank(
      fac.designation || '',
      Boolean(fac.isPrincipal),
      fac.role,
      Boolean(fac.isHOD || fac.isDepartmentHead)
    ).rank;
    const matchesRank = selectedRank === 'ALL' || facRank === parseInt(selectedRank, 10);

    const q = (searchQuery || '').toLowerCase().trim();
    const subjectsList =
      Array.isArray(fac.subjects) && fac.subjects.length > 0
        ? fac.subjects
        : fac.subjectSpecialty
          ? [fac.subjectSpecialty]
          : [];

    const matchesQuery =
      !q ||
      (fac.name || '').toLowerCase().includes(q) ||
      (fac.designation || '').toLowerCase().includes(q) ||
      dept.toLowerCase().includes(q) ||
      (fac.departmentCode || '').toLowerCase().includes(q) ||
      (fac.qualification || '').toLowerCase().includes(q) ||
      (fac.email || '').toLowerCase().includes(q) ||
      subjectsList.some(s => String(s).toLowerCase().includes(q));

    return matchesDept && matchesRank && matchesQuery;
  });

  return (
    <div className="space-y-6">
      {/* Top Bar for Guest View */}
      {isGuestView && onBackToAuth && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900/90 border border-slate-800 px-5 py-3.5 text-white shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              {isBN
                ? 'পাবলিক গেস্ট ভিউ — প্রাতিষ্ঠানিক শিক্ষক ডিরেক্টরি'
                : 'Public Guest View — Institutional Faculty Directory'}
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToAuth}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition shadow-md shadow-indigo-600/20 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isBN ? 'লগইন / রেজিস্ট্রেশনে ফিরুন' : 'Back to Login / Sign Up'}</span>
          </button>
        </div>
      )}

      {/* Main Header Banner */}
      <div className="edu-hero-surface relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-2xl">
        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3.5 py-1 text-xs font-bold text-indigo-200">
                <Building2 className="h-3.5 w-3.5 text-indigo-400" />
                <span>{isBN ? 'শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট' : 'Shariatpur Government Polytechnic Institute'}</span>
              </div>
              <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {isBN
                  ? `ক্যাম্পাস শিক্ষক ডিরেক্টরি (${allFaculty.length} জন অধ্যাপক ও শিক্ষক)`
                  : `Campus Faculty Directory (${allFaculty.length} Professors & Teachers)`}
              </h1>
            </div>
            {role === 'ADMIN' && (
              <button
                type="button"
                onClick={() => setActiveTab('teachers')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition shrink-0 cursor-pointer shadow-lg shadow-emerald-600/20"
              >
                <Users className="h-4 w-4" />
                <span>{isBN ? 'শিক্ষক তালিকা পরিচালনা' : 'Manage Faculty'}</span>
              </button>
            )}
          </div>
          <p className="mt-2 text-xs sm:text-sm text-slate-300/85 max-w-3xl leading-relaxed">
            {isBN
              ? 'প্রিন্সিপাল, বিভাগীয় প্রধান (HOD), অধ্যাপক এবং প্রভাষকগণের তথ্য ক্রমানুসারে সাজানো হয়েছে। পূর্ণাঙ্গ বায়োগ্রাফি, শিক্ষাগত যোগ্যতা ও যোগাযোগের তথ্য।'
              : 'Organized serially by academic hierarchy rank — from Principal and Heads of Department (HOD) to Senior Professors and Faculty Lecturers. Detailed profile, qualifications, office hours, and contact information.'}
          </p>

          {/* Quick Stats Grid */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-900/75 border border-white/10">
              <div className="text-amber-400 font-bold text-lg">
                {allFaculty.filter(f =>
                  Boolean(f.isPrincipal) ||
                  (f.role || '').toUpperCase() === 'PRINCIPAL' ||
                  (f.role || '').toUpperCase() === 'CI' ||
                  (f.designation || '').toLowerCase().includes('principal') ||
                  (f.designation || '').toLowerCase().includes('chief instructor')
                ).length}
              </div>
              <div className="text-[11px] text-slate-300/80 mt-0.5">
                {isBN ? 'প্রিন্সিপাল ও চিফ ইনস্ট্রাক্টর' : 'Principal & Chief Instructors'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-900/75 border border-white/10">
              <div className="text-purple-400 font-bold text-lg">
                {allFaculty.filter(f =>
                  Boolean(f.isHOD) ||
                  Boolean(f.isDepartmentHead) ||
                  (f.role || '').toUpperCase() === 'HOD' ||
                  (f.designation || '').toLowerCase().includes('head')
                ).length}
              </div>
              <div className="text-[11px] text-slate-300/80 mt-0.5">{isBN ? 'বিভাগীয় প্রধান (HOD)' : 'Heads of Dept (HOD)'}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-900/75 border border-white/10">
              <div className="text-indigo-400 font-bold text-lg">
                {allFaculty.filter(f => {
                  const r = (f.role || '').toUpperCase();
                  const d = (f.designation || '').toLowerCase();
                  return (
                    !f.isPrincipal &&
                    !f.isHOD &&
                    !f.isDepartmentHead &&
                    r !== 'PRINCIPAL' &&
                    r !== 'HOD' &&
                    r !== 'CI' &&
                    !d.includes('principal') &&
                    !d.includes('chief instructor') &&
                    !d.includes('head')
                  );
                }).length}
              </div>
              <div className="text-[11px] text-slate-300/80 mt-0.5">
                {isBN ? 'ইনস্ট্রাক্টর ও শিক্ষকবৃন্দ' : 'Instructors & Teachers'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-900/75 border border-white/10">
              <div className="text-emerald-400 font-bold text-lg">{(departments || []).length}</div>
              <div className="text-[11px] text-slate-300/80 mt-0.5">
                {isBN ? 'একাডেমিক বিভাগ' : 'Academic Departments'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={
                isBN
                  ? 'শিক্ষকের নাম, পদবী, বিষয় বা বিভাগ দিয়ে খুঁজুন...'
                  : 'Search teacher name, rank, department, subject, qualification...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
            <select
              value={selectedRank}
              onChange={e => setSelectedRank(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 focus:outline-none"
            >
              <option value="ALL">
                {isBN ? 'সকল পদমর্যাদা (লেভেল ১-৬)' : 'All Hierarchy Levels (Ranks 1-6)'}
              </option>
              <option value="1">{isBN ? 'লেভেল ১: প্রিন্সিপাল' : 'Level 1: Principal & VC'}</option>
              <option value="2">{isBN ? 'লেভেল ২: চিফ ইনস্ট্রাক্টর ও HOD' : 'Level 2: Chief Instructor & HOD'}</option>
              <option value="3">{isBN ? 'লেভেল ৩: পূর্ণ অধ্যাপক / সিনিয়র ইনস্ট্রাক্টর' : 'Level 3: Full Professor / Senior Instructor'}</option>
              <option value="4">{isBN ? 'লেভেল ৪: ইনস্ট্রাক্টর / সহযোগী অধ্যাপক' : 'Level 4: Instructor / Associate Prof.'}</option>
              <option value="5">{isBN ? 'লেভেল ৫: জুনিয়র ইনস্ট্রাক্টর / সহকারী অধ্যাপক' : 'Level 5: Junior Instructor / Assistant Prof.'}</option>
              <option value="6">{isBN ? 'লেভেল ৬: প্রভাষক' : 'Level 6: Lecturer'}</option>
            </select>
          </div>
        </div>

        {/* Department Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
            <Filter className="h-3.5 w-3.5" /> {isBN ? 'ডিপার্টমেন্ট:' : 'Department:'}
          </span>
          <button
            onClick={() => setSelectedDepartment('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 ${selectedDepartment === 'ALL'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
          >
            {isBN ? `সকল বিভাগ (${allFaculty.length})` : `All Departments (${allFaculty.length})`}
          </button>
          {(departments || []).map(dept => {
            const count = allFaculty.filter(f => matchesFacultyDepartment(f, dept)).length;
            return (
              <button
                key={dept.id}
                onClick={() => setSelectedDepartment(dept.name)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 ${selectedDepartment === dept.name
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
              >
                {dept.code} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Serialized Faculty Cards Grid */}
      <div className="edu-stagger grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredFaculty.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No faculty members match your filter criteria. Try clearing the search query or department filter.
          </div>
        ) : (
          filteredFaculty.map((fac, index) => {
            const rankInfo = getHierarchyRank(
              fac.designation || '',
              Boolean(fac.isPrincipal),
              fac.role,
              Boolean(fac.isHOD || fac.isDepartmentHead)
            );
            const subjectsList =
              Array.isArray(fac.subjects) && fac.subjects.length > 0
                ? fac.subjects
                : fac.subjectSpecialty
                  ? [fac.subjectSpecialty]
                  : [];
            return (
              <div
                key={fac.id}
                className="edu-card-hover group relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-slate-200/85 bg-gradient-to-b from-white via-white to-slate-50/95 p-5 shadow-[0_14px_34px_-18px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-all duration-300 dark:border-white/[0.09] dark:from-[#121c33]/95 dark:via-[#0c1426]/95 dark:to-[#080e1c]/95 dark:shadow-[0_24px_50px_-20px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)]"
              >
                {/* Top Executive Rank Accent Line */}
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r opacity-90 ${rankInfo.stripeClass}`}
                />

                {/* Soft Ambient Top-Right Rank Glow */}
                <div
                  className="pointer-events-none absolute -top-16 -right-14 h-40 w-40 rounded-full blur-3xl opacity-55 transition-opacity duration-500 group-hover:opacity-90"
                  style={{
                    background: `radial-gradient(circle, ${rankInfo.glowColor} 0%, transparent 72%)`,
                  }}
                />

                <div className="relative z-10">
                  {/* Top Bar: Serial Index & Executive Rank Pill */}
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-100/80 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-slate-500 font-mono dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-400">
                      NO. {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-semibold tracking-wide backdrop-blur-md ${rankInfo.bgClass} ${rankInfo.textClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${rankInfo.dotClass}`} />
                      <span className="truncate">{rankInfo.label}</span>
                    </span>
                  </div>

                  {/* Portrait & Identity Header */}
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br p-[1.5px] shadow-md transition-transform duration-300 group-hover:scale-[1.03] ${rankInfo.avatarRingClass}`}
                    >
                      <UserAvatar
                        src={fac.avatar}
                        name={fac.name || ''}
                        size="lg"
                        className="flex h-full w-full leading-none [&>img]:!h-full [&>img]:!w-full [&>img]:!rounded-[14.5px] [&>img]:!border-0 [&>img]:!bg-white [&>img]:!shadow-none [&>img]:!object-cover [&>img]:!object-top [&>div]:!h-full [&>div]:!w-full [&>div]:!rounded-[14.5px] [&>div]:!border-0 [&>div]:!shadow-none"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-[17px] leading-snug font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC] truncate">
                        {fac.name}
                      </h3>
                      <div className={`mt-1 flex items-center gap-1.5 text-xs font-semibold ${rankInfo.designationClass}`}>
                        <span className={`h-3 w-[2.5px] rounded-full bg-gradient-to-b shrink-0 ${rankInfo.stripeClass}`} />
                        <span className="truncate">{fac.designation}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <Building2 className="h-3.5 w-3.5 text-slate-400/90 shrink-0" />
                        <span className="truncate">{fac.department}</span>
                      </div>
                    </div>
                  </div>

                  {/* Structured Frosted Metadata Panel */}
                  <div className="mt-5 rounded-2xl border border-slate-200/75 bg-slate-50/90 p-3 space-y-2.5 dark:border-white/[0.06] dark:bg-[#070d1a]/65">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${rankInfo.iconBgClass} ${rankInfo.iconColorClass}`}>
                          <GraduationCap className="h-3.5 w-3.5" />
                        </span>
                        {isBN ? 'শিক্ষাগত যোগ্যতা' : 'Qualification'}
                      </span>
                      <span className="text-[11px] font-semibold text-right text-slate-800 dark:text-slate-100 max-w-[165px] truncate">
                        {fac.qualification || '—'}
                      </span>
                    </div>

                    <div className="h-px bg-slate-200/70 dark:bg-white/[0.05]" />

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${rankInfo.iconBgClass} ${rankInfo.iconColorClass}`}>
                          <Award className="h-3.5 w-3.5" />
                        </span>
                        {isBN ? 'অভিজ্ঞতা' : 'Experience'}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                        {fac.experienceYears ?? 0} {isBN ? 'বছর' : 'Years Academic'}
                      </span>
                    </div>

                    <div className="h-px bg-slate-200/70 dark:bg-white/[0.05]" />

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${rankInfo.iconBgClass} ${rankInfo.iconColorClass}`}>
                          <MapPin className="h-3.5 w-3.5" />
                        </span>
                        {isBN ? 'অফিস রুম' : 'Office'}
                      </span>
                      <span className="text-[11px] font-semibold text-right text-slate-800 dark:text-slate-100 truncate">
                        {fac.officeRoom || '—'}
                      </span>
                    </div>

                    <div className="h-px bg-slate-200/70 dark:bg-white/[0.05]" />

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${rankInfo.iconBgClass} ${rankInfo.iconColorClass}`}>
                          <Clock className="h-3.5 w-3.5" />
                        </span>
                        {isBN ? 'সাক্ষাতের সময়' : 'Hours'}
                      </span>
                      <span className="text-[11px] font-semibold text-right text-slate-800 dark:text-slate-100 tabular-nums truncate">
                        {fac.officeHours || '—'}
                      </span>
                    </div>
                  </div>

                  {/* Courses & Specializations */}
                  <div className="mt-4">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-400/80 mb-2">
                      <BookOpen className="h-3 w-3" /> {isBN ? 'কোর্স ও গবেষণার ক্ষেত্র' : 'Courses & Specializations'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {subjectsList.map((subj, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg border border-slate-200/85 bg-slate-100/80 px-2.5 py-1 text-[10.5px] font-medium text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.045] dark:text-slate-200"
                        >
                          {subj}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Executive Footer Action Bar */}
                <div className="relative z-10 mt-5 pt-3.5 border-t border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-100/70 dark:border-white/[0.07] dark:bg-white/[0.04]">
                      <Mail className={`h-3.5 w-3.5 ${rankInfo.iconColorClass}`} />
                    </span>
                    <span className="truncate">{fac.email}</span>
                  </div>

                  <button
                    onClick={() => setActiveTeacherModal(fac)}
                    className={`group/btn inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-250 shrink-0 cursor-pointer active:scale-95 ${rankInfo.ctaClass}`}
                  >
                    <span>{isBN ? 'পূর্ণাঙ্গ প্রোফাইল' : 'Full Profile'}</span>
                    <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Faculty Full Profile Modal — portaled to document.body so it always opens in the current viewport */}
      {activeTeacherModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-3 sm:p-4"
            onClick={() => setActiveTeacherModal(null)}
          >
            <div
              className="edu-scale-in w-full max-w-xl rounded-3xl bg-white p-5 sm:p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-h-[88vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-4 min-w-0">
                  <UserAvatar
                    src={activeTeacherModal.avatar}
                    name={activeTeacherModal.name || ''}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                      {activeTeacherModal.name}
                    </h3>
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {activeTeacherModal.designation}
                    </div>
                    <div className="text-xs text-slate-500">{activeTeacherModal.department}</div>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTeacherModal(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label={isBN ? 'বন্ধ করুন' : 'Close'}
                >
                  ✕
                </button>
              </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40">
                <div className="font-bold text-indigo-900 dark:text-indigo-200 mb-1 flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 text-indigo-500" />{' '}
                  {isBN ? 'শিক্ষক পরিচিতি ও গবেষণার ক্ষেত্র' : 'Professional Biography & Focus'}
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeTeacherModal.biography || '—'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 font-semibold mb-1">
                    {isBN ? 'সর্বোচ্চ শিক্ষাগত যোগ্যতা' : 'Highest Qualification'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {activeTeacherModal.qualification || '—'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 font-semibold mb-1">
                    {isBN ? 'শিক্ষকতা অভিজ্ঞতা' : 'Academic Experience'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {activeTeacherModal.experienceYears ?? 0}{' '}
                    {isBN ? 'বছরের শিক্ষকতা' : 'Years Teaching'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 font-semibold mb-1 flex items-center gap-1">
                    <Mail className="h-3 w-3 text-indigo-500" /> {isBN ? 'ইমেইল অ্যাড্রেস' : 'Email Address'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {activeTeacherModal.email || '—'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 font-semibold mb-1 flex items-center gap-1">
                    <Phone className="h-3 w-3 text-indigo-500" /> {isBN ? 'ফোন যোগাযোগ' : 'Phone Contact'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {(activeTeacherModal as any).mobilePhone || activeTeacherModal.phone || '—'}
                    {(activeTeacherModal as any).officePhone &&
                      ` (${isBN ? 'অফিস: ' : 'Off: '}${(activeTeacherModal as any).officePhone})`}
                  </div>
                </div>

                {(activeTeacherModal as any).bcsBatch && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                    <div className="text-slate-400 font-semibold mb-1 flex items-center gap-1">
                      <Award className="h-3 w-3 text-indigo-500" /> {isBN ? 'বিসিএস ব্যাচ' : 'BCS Batch'}
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {(activeTeacherModal as any).bcsBatch}
                      {isBN ? 'তম বিসিএস (কারিগরি শিক্ষা)' : 'th BCS (Technical Education)'}
                    </div>
                  </div>
                )}

                {(activeTeacherModal as any).shift && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                    <div className="text-slate-400 font-semibold mb-1 flex items-center gap-1">
                      <Clock className="h-3 w-3 text-indigo-500" /> {isBN ? 'একাডেমিক শিফট' : 'Academic Shift'}
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {(activeTeacherModal as any).shift}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 font-semibold mb-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-indigo-500" /> {isBN ? 'অফিস রুম' : 'Office Room'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {activeTeacherModal.officeRoom || '—'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="text-slate-400 font-semibold mb-1 flex items-center gap-1">
                    <Clock className="h-3 w-3 text-indigo-500" />{' '}
                    {isBN ? 'শিক্ষার্থী কাউন্সেলিং সময়' : 'Student Consultation Hours'}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {activeTeacherModal.officeHours || '—'}
                  </div>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-indigo-500" />{' '}
                  {isBN ? 'পাঠদানকৃত বিষয়সমূহ' : 'Courses & Subjects Taught'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Array.isArray(activeTeacherModal.subjects) && activeTeacherModal.subjects.length > 0
                    ? activeTeacherModal.subjects
                    : activeTeacherModal.subjectSpecialty
                      ? [activeTeacherModal.subjectSpecialty]
                      : []
                  ).map(
                    (subj, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800"
                      >
                        {subj}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setActiveTeacherModal(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-800 font-bold text-xs cursor-pointer hover:opacity-90 transition"
              >
                {isBN ? 'বন্ধ করুন' : 'Close Profile'}
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};