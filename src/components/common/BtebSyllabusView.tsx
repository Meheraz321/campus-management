import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  SEMESTER_OPTIONS,
  extractDepartmentKey,
  extractSemesterNumber,
  matchesDepartment,
  matchesSemester,
  normalizeDigits,
} from '../../utils/academicUtils';
import {
  BTEB_TECH_CATALOG,
  BtebSubjectItem,
  BtebTechKey,
  getBtebSubjectsFor,
  resolveBtebTechKey,
} from '../../utils/btebCurriculum';
import { escapeHtml, printHtmlViaIframe, downloadHtmlFile } from '../../utils/reportPrintUtils';
import {
  BookOpen,
  Search,
  Printer,
  Layers,
  Award,
  CheckCircle2,
  Cpu,
  Zap,
  Radio,
  Laptop,
  Building2,
  Wrench,
} from 'lucide-react';

const TECH_KEYS: BtebTechKey[] = ['CST', 'ET', 'ENT', 'TCT', 'CIVIL', 'MECH'];

const TECH_ICONS: Record<BtebTechKey, React.ElementType> = {
  CST: Laptop,
  ET: Zap,
  ENT: Cpu,
  TCT: Radio,
  CIVIL: Building2,
  MECH: Wrench,
};

export const BtebSyllabusView: React.FC = () => {
  const { role, currentStudent, currentTeacher, hodUser, subjects, language, systemSettings } = useApp();
  const isBN = language === 'BN';

  const initialTechKey = useMemo<BtebTechKey>(() => {
    if (role === 'STUDENT') return resolveBtebTechKey(currentStudent.department);
    if (role === 'TEACHER') return resolveBtebTechKey(currentTeacher.department);
    if (role === 'HOD') return resolveBtebTechKey(hodUser.department);
    return 'CST';
  }, [role, currentStudent.department, currentTeacher.department, hodUser.department]);

  const initialSemester = useMemo<string>(() => {
    if (role === 'STUDENT' && currentStudent.semester) {
      const n = extractSemesterNumber(currentStudent.semester);
      if (n) return SEMESTER_OPTIONS[n - 1];
    }
    return 'ALL';
  }, [role, currentStudent.semester]);

  const [selectedTech, setSelectedTech] = useState<BtebTechKey>(initialTechKey);
  const [selectedSem, setSelectedSem] = useState<string>(initialSemester);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const techMeta = BTEB_TECH_CATALOG[selectedTech];

  // Official BTEB Probidhan-2022 curriculum subjects for selected technology + semester
  const officialSubjects = useMemo<BtebSubjectItem[]>(() => {
    const base = getBtebSubjectsFor(selectedTech, selectedSem);
    const q = normalizeDigits(searchTerm).trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.nameBn.toLowerCase().includes(q)
    );
  }, [selectedTech, selectedSem, searchTerm]);

  // Any extra custom subjects added via Admin/HOD/Teacher that aren't already in official BTEB list
  const customSubjects = useMemo(() => {
    const officialCodes = new Set(officialSubjects.map((s) => `${s.semesterNumber}-${s.code}`));
    const q = normalizeDigits(searchTerm).trim().toLowerCase();
    return (subjects || []).filter((s) => {
      if (String(s.id || '').startsWith('bteb-2022-')) return false;
      if (!matchesDepartment(s.department, techMeta.name) && extractDepartmentKey(s.department) !== selectedTech) {
        return false;
      }
      if (selectedSem !== 'ALL' && !matchesSemester(s.semester, selectedSem)) return false;
      const semNum = extractSemesterNumber(s.semester) || 0;
      if (officialCodes.has(`${semNum}-${s.code}`)) return false;
      if (q && !s.code.toLowerCase().includes(q) && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjects, officialSubjects, selectedTech, selectedSem, techMeta.name, searchTerm]);

  // Group subjects by semester (1st -> 8th)
  const groupedSemesters = useMemo(() => {
    const semNums =
      selectedSem === 'ALL'
        ? [1, 2, 3, 4, 5, 6, 7, 8]
        : [extractSemesterNumber(selectedSem) || 1];

    return semNums
      .map((semNum) => {
        const semLabel = SEMESTER_OPTIONS[semNum - 1];
        const btebList = officialSubjects.filter((s) => s.semesterNumber === semNum);
        const extraList = customSubjects.filter((s) => extractSemesterNumber(s.semester) === semNum);
        const totalCredits =
          btebList.reduce((sum, s) => sum + s.credits, 0) +
          extraList.reduce((sum, s) => sum + (Number(s.credits) || 3), 0);
        const totalMarks =
          btebList.reduce((sum, s) => sum + s.totalMarks, 0) +
          extraList.reduce((sum, s) => sum + (Number(s.credits) || 3) * 50, 0);

        return {
          semNum,
          semLabel,
          btebList,
          extraList,
          totalCredits,
          totalMarks,
        };
      })
      .filter((g) => g.btebList.length > 0 || g.extraList.length > 0);
  }, [officialSubjects, customSubjects, selectedSem]);

  const summaryStats = useMemo(() => {
    const count = officialSubjects.length + customSubjects.length;
    const credits =
      officialSubjects.reduce((sum, s) => sum + s.credits, 0) +
      customSubjects.reduce((sum, s) => sum + (Number(s.credits) || 3), 0);
    const marks =
      officialSubjects.reduce((sum, s) => sum + s.totalMarks, 0) +
      customSubjects.reduce((sum, s) => sum + (Number(s.credits) || 3) * 50, 0);
    return { count, credits, marks };
  }, [officialSubjects, customSubjects]);

  const handlePrintSyllabus = () => {
    const semBlocks = groupedSemesters
      .map((g) => {
        const rows = [
          ...g.btebList.map(
            (s) => `
              <tr>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:700;">${escapeHtml(s.code)}</td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;"><strong>${escapeHtml(s.name)}</strong><br/><span style="font-size:11px;color:#475569;">${escapeHtml(s.nameBn)}</span></td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-family:monospace;">${s.theoryHours}-${s.practicalHours}-${s.credits}</td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;">${s.credits}</td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${s.totalMarks}</td>
              </tr>`
          ),
          ...g.extraList.map(
            (s) => `
              <tr>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:700;">${escapeHtml(s.code)}</td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;"><strong>${escapeHtml(s.name)}</strong></td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-family:monospace;">—</td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;">${Number(s.credits) || 3}</td>
                <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${(Number(s.credits) || 3) * 50}</td>
              </tr>`
          ),
        ].join('');

        return `
          <div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;page-break-inside:avoid;">
            <div style="background:#f1f5f9;padding:9px 14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;">
              <strong style="font-size:13px;color:#0f172a;">${escapeHtml(g.semLabel)}</strong>
              <span style="font-size:11px;font-weight:700;color:#3730a3;">${g.btebList.length + g.extraList.length} Subjects • ${g.totalCredits} Credits • ${g.totalMarks} Marks</span>
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead>
                <tr style="background:#f8fafc;text-align:left;color:#475569;">
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;">Code</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;">Subject Title</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">T-P-C</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Credit</th>
                  <th style="padding:7px 10px;border-bottom:1px solid #cbd5e1;text-align:center;">Marks</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>BTEB_Syllabus_${escapeHtml(selectedTech)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Plus Jakarta Sans', 'Hind Siliguri', Arial, sans-serif; padding: 24px; color: #0f172a; background: #fff; }
    .sheet { max-width: 820px; margin: 0 auto; border: 2px solid #312e81; border-radius: 12px; padding: 24px; }
    @media print { body { padding: 0; } .sheet { border: 1px solid #312e81; border-radius: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #4338ca;padding-bottom:12px;margin-bottom:12px;">
      <div>
        <div style="font-size:18px;font-weight:800;color:#1e1b4b;">${escapeHtml(systemSettings?.campusName || 'EduCampus Portal')}</div>
        <div style="font-size:13px;font-weight:700;color:#3730a3;margin-top:2px;">${escapeHtml(techMeta.name)} (${escapeHtml(techMeta.nameBn)})</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">BTEB Tech Code: ${escapeHtml(techMeta.btebCode)} • ${escapeHtml(techMeta.regulation)} • ${escapeHtml(selectedSem === 'ALL' ? '1st – 8th Semester' : selectedSem)}</div>
      </div>
      <div style="background:#eef2ff;color:#3730a3;border:1px solid #c7d2fe;padding:5px 10px;border-radius:8px;font-size:11px;font-weight:800;">BTEB PROBIDHAN-2022</div>
    </div>
    ${semBlocks}
  </div>
</body>
</html>`;

    if (!printHtmlViaIframe(html)) {
      downloadHtmlFile(`BTEB_Syllabus_${selectedTech}.html`, html);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 px-3 py-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 mb-1.5">
            <BookOpen className="h-3.5 w-3.5" />
            <span>BTEB Diploma-in-Engineering • Probidhan-2022</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'বিটিইবি (BTEB) টেকনোলজি ও সেমিস্টারভিত্তিক বিষয় তালিকা' : 'BTEB Technology & Semester Curriculum'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'প্রতিটি টেকনোলজি ও ১ম থেকে ৮ম সেমিস্টারের বোর্ড অনুমোদিত বিষয় কোড, নাম, ক্রেডিট ও নম্বর দেখুন।'
              : 'Official Bangladesh Technical Education Board subject codes, T-P-C credits, and marks per technology & semester.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handlePrintSyllabus}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 transition cursor-pointer shrink-0"
        >
          <Printer className="h-4 w-4" />
          <span>{isBN ? 'সিলেবাস প্রিন্ট / PDF' : 'Print / Save Syllabus'}</span>
        </button>
      </div>

      {/* Technology Switcher Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {TECH_KEYS.map((key) => {
          const meta = BTEB_TECH_CATALOG[key];
          const Icon = TECH_ICONS[key];
          const active = selectedTech === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedTech(key)}
              className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                active
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                  : 'border-slate-200/80 bg-white text-slate-800 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-indigo-500'}`} />
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Code {meta.btebCode}
                </span>
              </div>
              <div className="mt-2 text-xs font-bold leading-snug">
                {isBN ? meta.nameBn : meta.name}
              </div>
              <div className={`mt-0.5 text-[10px] font-mono ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                {meta.shortCode}
              </div>
            </button>
          );
        })}
      </div>

      {/* Summary Strip + Semester Tabs + Search */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{isBN ? techMeta.nameBn : techMeta.name}</span>
              <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-mono font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                Tech {techMeta.btebCode}
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              {isBN
                ? `মোট বিষয়: ${summaryStats.count}টি • মোট ক্রেডিট: ${summaryStats.credits} • পূর্ণমান: ${summaryStats.marks}`
                : `${summaryStats.count} Subjects • ${summaryStats.credits} Total Credits • ${summaryStats.marks} Full Marks`}
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isBN ? 'বিষয় কোড বা নাম লিখুন...' : 'Search by subject code or name...'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {/* 1st - 8th Semester Pills Strip */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedSem('ALL')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              selectedSem === 'ALL'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {isBN ? 'সকল সেমিস্টার (১ম–৮ম)' : 'All Semesters (1st–8th)'}
          </button>
          {SEMESTER_OPTIONS.map((sem) => {
            const isActive = selectedSem === sem;
            const isMySem =
              role === 'STUDENT' &&
              extractSemesterNumber(currentStudent.semester) === extractSemesterNumber(sem);
            return (
              <button
                key={sem}
                type="button"
                onClick={() => setSelectedSem(sem)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : isMySem
                    ? 'border border-emerald-400/60 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {sem.replace(' Semester', ' Sem')}
                {isMySem ? (isBN ? ' (আমার)' : ' ★') : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Semester Subject Tables */}
      {groupedSemesters.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
          {isBN ? 'কোনো বিষয় খুঁজে পাওয়া যায়নি।' : 'No subjects matched your filter.'}
        </div>
      ) : (
        <div className="space-y-5">
          {groupedSemesters.map((group) => (
            <div
              key={group.semNum}
              className="rounded-3xl border border-slate-200/80 bg-white overflow-hidden shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-5 py-3.5 border-b border-slate-200/80 dark:bg-slate-800/60 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-xs font-extrabold text-white">
                    {group.semNum}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {group.semLabel}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {isBN ? techMeta.nameBn : techMeta.name} • {techMeta.regulation}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    <Layers className="h-3.5 w-3.5" />
                    {group.btebList.length + group.extraList.length} {isBN ? 'টি বিষয়' : 'Subjects'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Award className="h-3.5 w-3.5" />
                    {group.totalCredits} {isBN ? 'ক্রেডিট' : 'Credits'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-mono">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {group.totalMarks} {isBN ? 'মার্কস' : 'Marks'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-semibold">{isBN ? 'বিষয় কোড' : 'Subject Code'}</th>
                      <th className="px-5 py-3 font-semibold">{isBN ? 'বিষয়ের নাম' : 'Subject Title'}</th>
                      <th className="px-5 py-3 font-semibold text-center">{isBN ? 'ধরন' : 'Type'}</th>
                      <th className="px-5 py-3 font-semibold text-center">T - P - C</th>
                      <th className="px-5 py-3 font-semibold text-center">{isBN ? 'ক্রেডিট' : 'Credits'}</th>
                      <th className="px-5 py-3 font-semibold text-right">{isBN ? 'পূর্ণমান' : 'Full Marks'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {group.btebList.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-5 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {sub.code}
                        </td>
                        <td className="px-5 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{sub.name}</div>
                          <div className="text-[11px] text-slate-500">{sub.nameBn}</div>
                        </td>
                        <td className="px-5 py-3 text-center">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              sub.category === 'CORE'
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                                : sub.category === 'PROJECT'
                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300'
                                : sub.category === 'SCIENCE_MATH'
                                ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {sub.category === 'CORE'
                              ? isBN ? 'টেকনিক্যাল কোর' : 'Tech Core'
                              : sub.category === 'PROJECT'
                              ? isBN ? 'প্রজেক্ট / ট্রেনিং' : 'Project / Training'
                              : sub.category === 'SCIENCE_MATH'
                              ? isBN ? 'সায়েন্স ও ম্যাথ' : 'Science & Math'
                              : isBN ? 'সাধারণ (General)' : 'General'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-center font-mono text-slate-600 dark:text-slate-300">
                          {sub.theoryHours} - {sub.practicalHours} - {sub.credits}
                        </td>
                        <td className="px-5 py-3 text-center font-mono font-bold text-slate-900 dark:text-white">
                          {sub.credits}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {sub.totalMarks}
                        </td>
                      </tr>
                    ))}
                    {group.extraList.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-5 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {sub.code}
                        </td>
                        <td className="px-5 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{sub.name}</div>
                          {sub.teacherName && (
                            <div className="text-[11px] text-slate-500">{sub.teacherName}</div>
                          )}
                        </td>
                        <td className="px-5 py-3 text-center">
                          <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                            {isBN ? 'ক্যাম্পাস নির্ধারিত' : 'Custom / Dept'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-center font-mono text-slate-400">—</td>
                        <td className="px-5 py-3 text-center font-mono font-bold text-slate-900 dark:text-white">
                          {sub.credits || 3}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {(Number(sub.credits) || 3) * 50}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
