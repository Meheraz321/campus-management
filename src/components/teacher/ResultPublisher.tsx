import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  SEMESTER_OPTIONS,
  calculateGradeFromMarks,
  matchesDepartment,
  matchesSemester,
  matchesStudent,
  normalizeDigits,
  parseBtebGazetteText,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  Award,
  Sparkles,
  Send,
  Upload,
  Globe,
  Trash2,
  Search,
  AlertCircle,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';
import { BoardResultLookupPanel } from '../common/BoardResultLookupPanel';
import { ExamResultHub } from '../common/ExamResultHub';

const LegacyResultPublisher: React.FC = () => {
  const {
    students,
    subjects,
    departments,
    results,
    publishResult,
    deleteResult,
    importBoardGazetteResults,
    language,
  } = useApp();

  const isBN = language === 'BN';
  const deptOptions = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const [activeTab, setActiveTab] = useState<'course' | 'board' | 'lookup'>('course');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedSemester, setSelectedSemester] = useState<string>('1st Semester');

  const courseSubjectOptions = useMemo(() => {
    const targetDept = selectedDept === 'ALL' ? (deptOptions[0]?.name || 'CST') : selectedDept;
    const map = new Map<string, { code: string; name: string; credits: number; label: string }>();
    getBtebSubjectsFor(targetDept, selectedSemester).forEach((s) => {
      map.set(s.code, {
        code: s.code,
        name: s.name,
        credits: s.credits,
        label: `${s.code} — ${isBN ? s.nameBn : s.name} (${s.credits} Cr)`,
      });
    });
    (subjects || []).forEach((s) => {
      if (
        s.code &&
        matchesDepartment(s.department, targetDept) &&
        matchesSemester(s.semester, selectedSemester) &&
        !map.has(s.code)
      ) {
        map.set(s.code, {
          code: s.code,
          name: s.name,
          credits: Number(s.credits) || 3,
          label: `${s.code} — ${s.name}`,
        });
      }
    });
    return Array.from(map.values());
  }, [selectedDept, selectedSemester, deptOptions, subjects, isBN]);

  const initialCourseSub = useMemo(
    () => getBtebSubjectsFor(deptOptions[0]?.name || 'CST', '1st Semester')[0],
    [deptOptions]
  );

  // Subject entry state
  const [subjectCode, setSubjectCode] = useState<string>(() => initialCourseSub?.code || '28511');
  const [subjectName, setSubjectName] = useState<string>(
    () => initialCourseSub?.name || 'Computer Office Application'
  );
  const [credits, setCredits] = useState<number>(() => initialCourseSub?.credits || 2);
  const [marksMap, setMarksMap] = useState<Record<string, string>>({});
  const [isPublishing, setIsPublishing] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quick manual roll result entry (for any roll number, registered or not)
  const [manualRoll, setManualRoll] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualMarks, setManualMarks] = useState('82');
  const [manualDept, setManualDept] = useState<string>(
    deptOptions[0]?.name || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি'
  );

  // BTEB Board Gazette Importer state
  const [boardSemester, setBoardSemester] = useState<string>('1st Semester');
  const [boardDept, setBoardDept] = useState<string>(
    deptOptions[0]?.name || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি'
  );
  const [boardRegulation, setBoardRegulation] = useState<string>('2022');
  const [gazetteText, setGazetteText] = useState<string>('');

  // Published results audit filter
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSemFilter, setAuditSemFilter] = useState('ALL');

  const filteredStudents = useMemo(() => {
    return (students || []).filter(
      (s) =>
        matchesDepartment(s.department, selectedDept) &&
        matchesSemester(s.semester, selectedSemester)
    );
  }, [students, selectedDept, selectedSemester]);

  // Prefill marks when switching subject/semester/students
  useEffect(() => {
    const cleanCode = subjectCode.trim().toUpperCase();
    const initial: Record<string, string> = {};
    filteredStudents.forEach((st) => {
      const existingRes = (results || []).find(
        (r) => matchesStudent(r, st) && matchesSemester(r.semester, selectedSemester)
      );
      const existingSub = existingRes?.subjectResults?.find(
        (sub) => String(sub.subjectCode || '').trim().toUpperCase() === cleanCode
      );
      if (existingSub && typeof existingSub.marksObtained === 'number') {
        initial[st.id] = String(existingSub.marksObtained);
      } else {
        initial[st.id] = '';
      }
    });
    setMarksMap(initial);
  }, [filteredStudents, results, selectedSemester, subjectCode]);

  const handlePublishCourseMarks = async () => {
    const cleanCode = subjectCode.trim().toUpperCase();
    const cleanName = subjectName.trim() || cleanCode;
    if (!cleanCode) {
      setFeedbackMsg({
        type: 'error',
        text: isBN ? 'অনুগ্রহ করে বিষয় কোড লিখুন।' : 'Please enter a valid subject code.',
      });
      return;
    }

    const targets = filteredStudents.filter((st) => {
      const val = marksMap[st.id];
      return val !== undefined && val !== '' && !Number.isNaN(Number(val));
    });

    if (targets.length === 0) {
      setFeedbackMsg({
        type: 'error',
        text: isBN
          ? 'প্রকাশ করার আগে অন্তত একজন শিক্ষার্থীর নম্বর ইনপুট দিন।'
          : 'Please enter examination marks for at least one student before publishing.',
      });
      return;
    }

    setIsPublishing(true);
    setFeedbackMsg(null);
    try {
      for (const st of targets) {
        const numericMarks = Math.max(0, Math.min(100, Number(marksMap[st.id])));
        const { grade, gradePoint } = calculateGradeFromMarks(numericMarks);
        await publishResult({
          studentId: st.id,
          studentName: st.name,
          rollNumber: st.rollNumber,
          department: st.department,
          semester: selectedSemester,
          subjectResults: [
            {
              subjectCode: cleanCode,
              subjectName: cleanName,
              credits: Number(credits) || 3,
              marksObtained: numericMarks,
              grade,
              gradePoint,
            },
          ],
        });
      }
      setFeedbackMsg({
        type: 'success',
        text: isBN
          ? `${targets.length} জন শিক্ষার্থীর ${cleanCode} (${selectedSemester}) ফলাফল সফলভাবে প্রকাশিত ও ট্রান্সক্রিপ্টে যুক্ত হয়েছে!`
          : `Published ${cleanCode} (${selectedSemester}) marks for ${targets.length} student(s) to official transcripts!`,
      });
    } catch (err: any) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || (isBN ? 'ফলাফল প্রকাশে ত্রুটি হয়েছে।' : 'Failed to publish results.'),
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handlePublishManualRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const normRoll = normalizeDigits(manualRoll).trim();
    if (!normRoll) return;
    const matchedStudent = (students || []).find(
      (s) => normalizeDigits(s.rollNumber).trim().toLowerCase() === normRoll.toLowerCase()
    );
    const numericMarks = Math.max(0, Math.min(100, Number(manualMarks) || 0));
    const { grade, gradePoint } = calculateGradeFromMarks(numericMarks);

    setIsPublishing(true);
    setFeedbackMsg(null);
    try {
      await publishResult({
        studentId: matchedStudent?.id,
        studentName: matchedStudent?.name || manualName.trim() || `Roll ${normRoll}`,
        rollNumber: normRoll,
        department: matchedStudent?.department || manualDept,
        semester: selectedSemester,
        subjectResults: [
          {
            subjectCode: subjectCode.trim().toUpperCase() || 'SUB-101',
            subjectName: subjectName.trim() || subjectCode.trim().toUpperCase(),
            credits: Number(credits) || 3,
            marksObtained: numericMarks,
            grade,
            gradePoint,
          },
        ],
      });
      setManualRoll('');
      setManualName('');
      setFeedbackMsg({
        type: 'success',
        text: isBN
          ? `রোল ${normRoll} এর ${selectedSemester} ফলাফল ডাটাবেজে সংরক্ষিত হয়েছে!`
          : `Saved ${selectedSemester} result for Roll ${normRoll}!`,
      });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Error saving roll result' });
    } finally {
      setIsPublishing(false);
    }
  };

  const parsedGazettePreview = useMemo(() => parseBtebGazetteText(gazetteText), [gazetteText]);

  const handleGazetteFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setGazetteText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportBoardResults = async () => {
    if (parsedGazettePreview.length === 0) {
      setFeedbackMsg({
        type: 'error',
        text: isBN
          ? 'কোনো বৈধ রোল ও জিপিএ ফরম্যাট পাওয়া যায়নি। উদাহরণ: 841985 (3.65) অথবা 841985, 3.65'
          : 'No valid roll entries found. Expected format like "841985 (3.65)" or "841985, 3.65".',
      });
      return;
    }

    setIsPublishing(true);
    setFeedbackMsg(null);
    try {
      const res = await importBoardGazetteResults({
        gazetteText,
        semester: boardSemester,
        department: boardDept,
        regulation: boardRegulation,
      });
      setFeedbackMsg({
        type: 'success',
        text: isBN
          ? `বোর্ড ফলাফল (${res.semester}) — মোট ${res.importedCount} জন শিক্ষার্থীর রোল অনুযায়ী রেজাল্ট সফলভাবে ডাটাবেজ ও স্টুডেন্ট পোর্টালে যুক্ত হয়েছে!`
          : `Successfully synced ${res.importedCount} BTEB roll results for ${res.semester}!`,
      });
      setGazetteText('');
    } catch (err: any) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || (isBN ? 'বোর্ড ফলাফল ইমপোর্ট ব্যর্থ হয়েছে।' : 'Failed to import board results.'),
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const filteredPublishedResults = useMemo(() => {
    const q = normalizeDigits(auditSearch).trim().toLowerCase();
    return (results || []).filter((r) => {
      if (auditSemFilter !== 'ALL' && !matchesSemester(r.semester, auditSemFilter)) return false;
      if (!q) return true;
      return (
        normalizeDigits(r.rollNumber || '').toLowerCase().includes(q) ||
        String(r.studentName || '').toLowerCase().includes(q)
      );
    });
  }, [results, auditSearch, auditSemFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'ফলাফল প্রকাশ ও বোর্ড রেজাল্ট সিঙ্ক' : 'Academic Results & BTEB Board Importer'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'বিষয়ভিত্তিক নম্বর এন্ট্রি দিন অথবা BTEB বোর্ডের গেজেট থেকে সবার রোল অনুযায়ী সেমিস্টার রেজাল্ট সরাসরি শিক্ষার্থীর পোর্টালে পাঠান।'
              : 'Publish subject marks or import official BTEB gazette roll results synced directly to student transcripts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('course');
              setFeedbackMsg(null);
            }}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'course'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            <span>{isBN ? 'বিষয়ভিত্তিক নম্বর এন্ট্রি' : 'Course Marks Entry'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('board');
              setFeedbackMsg(null);
            }}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'board'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{isBN ? 'বোর্ড রেজাল্ট (BTEB গেজেট)' : 'BTEB Gazette Import'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('lookup');
              setFeedbackMsg(null);
            }}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'lookup'
                ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>{isBN ? 'রোল / BTEB লাইভ সার্চ' : 'Live BTEB Roll Search'}</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div
          className={`flex items-center gap-2 rounded-2xl border p-3.5 text-xs font-semibold ${
            feedbackMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
          }`}
        >
          {feedbackMsg.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedbackMsg.text}</span>
        </div>
      )}

      {/* TAB 1: COURSE MARKS ENTRY */}
      {activeTab === 'course' && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase">
                  {isBN ? 'বিভাগ / টেকনোলজি' : 'Department / Technology'}
                </label>
                <select
                  value={selectedDept}
                  onChange={(e) => {
                    const nextDept = e.target.value;
                    setSelectedDept(nextDept);
                    const lookupDept = nextDept === 'ALL' ? (deptOptions[0]?.name || 'CST') : nextDept;
                    const firstSub = getBtebSubjectsFor(lookupDept, selectedSemester)[0];
                    if (firstSub) {
                      setSubjectCode(firstSub.code);
                      setSubjectName(firstSub.name);
                      setCredits(firstSub.credits);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="ALL">{isBN ? 'সকল বিভাগ' : 'All Departments'}</option>
                  {deptOptions.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase">
                  {isBN ? 'সেমিস্টার' : 'Semester'}
                </label>
                <select
                  value={selectedSemester}
                  onChange={(e) => {
                    const nextSem = e.target.value;
                    setSelectedSemester(nextSem);
                    const lookupDept = selectedDept === 'ALL' ? (deptOptions[0]?.name || 'CST') : selectedDept;
                    const firstSub = getBtebSubjectsFor(lookupDept, nextSem)[0];
                    if (firstSub) {
                      setSubjectCode(firstSub.code);
                      setSubjectName(firstSub.name);
                      setCredits(firstSub.credits);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {SEMESTER_OPTIONS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase">
                  {isBN ? 'BTEB ২০২২ নির্ধারিত বিষয় বাছুন' : 'Select BTEB Subject (Probidhan-2022)'}
                </label>
                <select
                  value={courseSubjectOptions.some((s) => s.code === subjectCode) ? subjectCode : ''}
                  onChange={(e) => {
                    const picked = courseSubjectOptions.find((s) => s.code === e.target.value);
                    if (picked) {
                      setSubjectCode(picked.code);
                      setSubjectName(picked.name);
                      setCredits(picked.credits);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-indigo-200 bg-indigo-50/50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">
                    {isBN ? '-- তালিকা থেকে বিষয় বাছুন --' : '-- Choose Subject --'}
                  </option>
                  {courseSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase">
                  {isBN ? 'বিষয় কোড' : 'Subject Code'}
                </label>
                <input
                  type="text"
                  list="res-subject-codes"
                  value={subjectCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    const found =
                      courseSubjectOptions.find((s) => s.code === code) ||
                      (subjects || []).find((s) => s.code === code);
                    setSubjectCode(code);
                    if (found) {
                      setSubjectName(found.name);
                      setCredits(found.credits || 3);
                    }
                  }}
                  placeholder="e.g. 28511"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-mono font-bold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <datalist id="res-subject-codes">
                  {courseSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase">
                  {isBN ? 'বিষয়ের নাম' : 'Subject Name'}
                </label>
                <input
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase">
                  {isBN ? 'ক্রেডিট' : 'Credits'}
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={credits}
                  onChange={(e) => setCredits(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs font-mono font-bold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Student Marks Table */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {filteredStudents.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {isBN
                  ? `${selectedSemester} এ এখনো কোনো নিবন্ধিত শিক্ষার্থী পাওয়া যায়নি। নিচের "রোল নম্বর দিয়ে ফলাফল যোগ" ফর্মটি ব্যবহার করতে পারেন অথবা BTEB গেজেট ইমপোর্ট করুন।`
                  : `No registered students in ${selectedSemester}. You can still publish directly by Roll Number below or import BTEB Gazette.`}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                    <tr>
                      <th className="p-3.5 font-semibold">{isBN ? 'শিক্ষার্থীর নাম ও রোল' : 'Student Name & Roll'}</th>
                      <th className="p-3.5 font-semibold">{isBN ? 'বিষয়' : 'Subject'}</th>
                      <th className="p-3.5 font-semibold">{isBN ? 'নম্বর (০-১০০)' : 'Marks (0-100)'}</th>
                      <th className="p-3.5 font-semibold">{isBN ? 'গ্রেড' : 'Grade'}</th>
                      <th className="p-3.5 font-semibold">{isBN ? 'জিপিএ পয়েন্ট' : 'Grade Point'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {filteredStudents.map((st) => {
                      const raw = marksMap[st.id] ?? '';
                      const hasVal = raw !== '' && !Number.isNaN(Number(raw));
                      const calc = hasVal ? calculateGradeFromMarks(Number(raw)) : null;

                      return (
                        <tr key={st.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                          <td className="p-3.5">
                            <div className="font-bold text-slate-900 dark:text-white">{st.name}</div>
                            <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                              {st.rollNumber} • {st.department}
                            </div>
                          </td>
                          <td className="p-3.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                            {subjectCode.toUpperCase()}
                          </td>
                          <td className="p-3.5">
                            <input
                              type="number"
                              max={100}
                              min={0}
                              placeholder="—"
                              value={raw}
                              onChange={(e) => setMarksMap({ ...marksMap, [st.id]: e.target.value })}
                              className="w-24 rounded-xl border border-slate-200 p-2 text-xs font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                          </td>
                          <td className="p-3.5 font-bold">
                            {calc ? (
                              <span
                                className={
                                  calc.grade === 'F' ? 'text-rose-600' : 'text-emerald-600'
                                }
                              >
                                {calc.grade}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="p-3.5 font-bold text-slate-800 dark:text-slate-200 font-mono">
                            {calc ? calc.gradePoint.toFixed(2) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredStudents.length > 0 && (
              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={handlePublishCourseMarks}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {isPublishing
                      ? isBN
                        ? 'প্রকাশ হচ্ছে...'
                        : 'Publishing...'
                      : isBN
                      ? `${selectedSemester} এর ফলাফল ট্রান্সক্রিপ্টে প্রকাশ করুন`
                      : `Publish ${selectedSemester} Results to Transcripts`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Direct Roll-Based Result Entry */}
          <form
            onSubmit={handlePublishManualRoll}
            className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 mb-3">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN
                  ? `রোল নম্বর দিয়ে সরাসরি ${selectedSemester} ফলাফল প্রকাশ করুন`
                  : `Publish Directly by Roll Number (${selectedSemester})`}
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 text-xs">
              <input
                type="text"
                required
                value={manualRoll}
                onChange={(e) => setManualRoll(e.target.value)}
                placeholder={isBN ? 'বোর্ড রোল (যেমন: 841985)' : 'Roll Number (e.g. 841985)'}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder={isBN ? 'শিক্ষার্থীর নাম (ঐচ্ছিক)' : 'Student Name (Optional)'}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={manualDept}
                onChange={(e) => setManualDept(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {deptOptions.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={manualMarks}
                onChange={(e) => setManualMarks(e.target.value)}
                placeholder={isBN ? 'নম্বর (০-১০০)' : 'Marks (0-100)'}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={isPublishing}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {isBN ? 'রোল ফলাফল যোগ করুন' : 'Save Roll Result'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: BTEB BOARD RESULT GAZETTE IMPORTER */}
      {activeTab === 'board' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-600" />
                <span>
                  {isBN
                    ? 'BTEB বোর্ড ফলাফল গেজেট ইমপোর্টার (সবার রোল অনুযায়ী)'
                    : 'BTEB Official Gazette Roll Importer'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {isBN
                  ? 'বাংলাদেশ কারিগরি শিক্ষা বোর্ডের (BTEB) প্রকাশিত রেজাল্ট শীট / গেজেট PDF থেকে টেক্সট কপি করে পেস্ট করুন অথবা .txt/.csv ফাইল আপলোড করুন। প্রতিটি শিক্ষার্থীর রোল অনুযায়ী তার ড্যাশবোর্ডে রেজাল্ট চলে যাবে।'
                  : 'Paste result text copied from the official BTEB Gazette PDF (e.g., "841985 (3.65)") or upload a CSV/TXT file. Results sync automatically by roll number.'}
              </p>
            </div>

            <a
              href="http://result.bteb.gov.bd"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 shrink-0"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{isBN ? 'BTEB অফিশিয়াল পোর্টাল খুলুন' : 'Open result.bteb.gov.bd'}</span>
            </a>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {isBN ? 'বোর্ডের সেমিস্টার নির্বাচন' : 'Target Semester'}
              </label>
              <select
                value={boardSemester}
                onChange={(e) => setBoardSemester(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {SEMESTER_OPTIONS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {isBN ? 'বিভাগ / টেকনোলজি' : 'Department / Technology'}
              </label>
              <select
                value={boardDept}
                onChange={(e) => setBoardDept(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {deptOptions.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {isBN ? 'প্রবিধান (Regulation)' : 'Regulation Year'}
              </label>
              <select
                value={boardRegulation}
                onChange={(e) => setBoardRegulation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="2022">2022 Regulation</option>
                <option value="2016">2016 Regulation</option>
                <option value="2010">2010 Regulation</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBN
                  ? 'BTEB গেজেট টেক্সট / রোল তালিকা পেস্ট করুন'
                  : 'Paste BTEB Gazette Result Text / CSV'}
              </label>
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>{isBN ? 'গেজেট ফাইল (.txt/.csv) আপলোড' : 'Upload Gazette (.txt / .csv)'}</span>
                <input
                  type="file"
                  accept=".txt,.csv"
                  onChange={handleGazetteFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={6}
              value={gazetteText}
              onChange={(e) => setGazetteText(e.target.value)}
              placeholder={`Example BTEB Gazette formats supported:\n841985 (3.72)  841986 (3.55)  841987 (65911(T), 65912(T,P))\nOR\n841985, 3.72\n841986, 3.55`}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-mono outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {parsedGazettePreview.length > 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mb-2">
                <Sparkles className="inline h-3.5 w-3.5 mr-1" />
                {isBN
                  ? `শনাক্তকৃত বোর্ড ফলাফল প্রিভিউ (${parsedGazettePreview.length} জন)`
                  : `Parsed Preview (${parsedGazettePreview.length} Roll Entries Detected)`}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                {parsedGazettePreview.map((item) => (
                  <div
                    key={item.rollNumber}
                    className="rounded-xl border border-emerald-200/80 bg-white px-2.5 py-1.5 text-[11px] dark:border-emerald-900 dark:bg-slate-900"
                  >
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {item.rollNumber}
                    </div>
                    <div
                      className={
                        item.status === 'PASSED'
                          ? 'font-bold text-emerald-600'
                          : 'font-bold text-rose-500'
                      }
                    >
                      {item.status === 'PASSED'
                        ? `GPA: ${item.gpa.toFixed(2)}`
                        : `${item.status} ${item.referredSubjects.join(', ')}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={isPublishing || parsedGazettePreview.length === 0}
            onClick={handleImportBoardResults}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>
              {isPublishing
                ? isBN
                  ? 'সিঙ্ক হচ্ছে...'
                  : 'Syncing Board Results...'
                : isBN
                ? `রোল অনুযায়ী সবার পোর্টালে বোর্ড রেজাল্ট পাঠান (${parsedGazettePreview.length} জন)`
                : `Import & Sync ${parsedGazettePreview.length} Board Results`}
            </span>
          </button>
        </div>
      )}

      {/* TAB 3: LIVE BTEB & ROLL SEARCH */}
      {activeTab === 'lookup' && <BoardResultLookupPanel />}

      {/* PUBLISHED RESULTS AUDIT LOG */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBN
                ? `প্রকাশিত ফলাফল তালিকা (${filteredPublishedResults.length})`
                : `Published Student & Board Results (${filteredPublishedResults.length})`}
            </h2>
            <p className="text-[11px] text-slate-400">
              {isBN
                ? 'সকল সেমিস্টারের প্রকাশিত ও বোর্ড থেকে সিঙ্ক করা ফলাফল'
                : 'Live database records visible on matching students’ transcript & board portals'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={isBN ? 'রোল বা নাম খুঁজুন...' : 'Search roll or name...'}
                className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={auditSemFilter}
              onChange={(e) => setAuditSemFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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

        {filteredPublishedResults.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            {isBN ? 'এখনো কোনো ফলাফল প্রকাশিত হয়নি।' : 'No published results found yet.'}
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {filteredPublishedResults.map((res) => (
              <div
                key={res.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {res.studentName}
                    </span>
                    <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-mono font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      Roll: {res.rollNumber}
                    </span>
                    <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {res.semester}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {res.department} • {res.subjectResults?.length || 0}{' '}
                    {isBN ? 'টি বিষয়/এন্ট্রি' : 'Subjects'} • {res.publishedDate}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-xl px-3 py-1 text-xs font-extrabold font-mono ${
                      Number(res.gpa) > 0
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    }`}
                  >
                    {Number(res.gpa) > 0 ? `GPA ${Number(res.gpa).toFixed(2)}` : 'Referred / W/H'}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteResult(res.id)}
                    title={isBN ? 'ফলাফল মুছুন' : 'Delete Result'}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const ResultPublisher: React.FC = () => {
  return <ExamResultHub legacyPublishPanel={<LegacyResultPublisher />} />;
};
