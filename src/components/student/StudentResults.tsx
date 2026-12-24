import React, { useEffect, useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ExamAssessmentRecord, ResultRecord } from '../../types';
import {
  SEMESTER_OPTIONS,
  computeCumulativeCgpa,
  extractSemesterNumber,
  matchesSemester,
  matchesStudent,
  normalizeDigits,
} from '../../utils/academicUtils';
import { BoardResultLookupPanel } from '../common/BoardResultLookupPanel';
import {
  buildReportCardHtml,
  downloadHtmlFile,
  downloadReportCardPDF,
  printHtmlViaIframe,
} from '../../utils/reportPrintUtils';
import { Award, ClipboardCheck, Download, FileSpreadsheet, FileText, Printer, RotateCcw, X } from 'lucide-react';
import { ExamResultHub } from '../common/ExamResultHub';
import { rawApiFetch } from '../../lib/api';

export const StudentResults: React.FC = () => {
  const { currentStudent, students, results, systemSettings, language } = useApp();
  const isBN = language === 'BN';
  const [viewMode, setViewMode] = useState<'TRANSCRIPT' | 'ASSESSMENTS' | 'HUB'>('TRANSCRIPT');
  const [myAssessments, setMyAssessments] = useState<ExamAssessmentRecord[]>([]);
  const [loadingAsm, setLoadingAsm] = useState(false);
  const [asmFilter, setAsmFilter] = useState<'ALL' | 'MIDTERM' | 'CLASS_TEST' | 'QUIZ'>('ALL');

  const [selectedSemFilter, setSelectedSemFilter] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printFeedback, setPrintFeedback] = useState('');
  const [externalLookup, setExternalLookup] = useState<{
    rollNumber: string;
    results: ResultRecord[];
  } | null>(null);

  // Results belonging strictly to the logged-in student, sorted 1st -> 8th Semester
  const myResults = useMemo(() => {
    return (results || [])
      .filter((r) => matchesStudent(r, currentStudent))
      .sort(
        (a, b) =>
          (extractSemesterNumber(a.semester) ?? 99) -
          (extractSemesterNumber(b.semester) ?? 99)
      );
  }, [results, currentStudent]);

  const myCleanRoll = normalizeDigits(currentStudent.rollNumber || '').trim().toLowerCase();
  const isShowingOtherRoll = Boolean(
    externalLookup &&
      externalLookup.results.length > 0 &&
      normalizeDigits(externalLookup.rollNumber).trim().toLowerCase() !== myCleanRoll
  );

  const displayedResults = useMemo(() => {
    const base = isShowingOtherRoll && externalLookup ? externalLookup.results : myResults;
    return base
      .filter((r) => selectedSemFilter === 'ALL' || matchesSemester(r.semester, selectedSemFilter))
      .sort(
        (a, b) =>
          (extractSemesterNumber(a.semester) ?? 99) -
          (extractSemesterNumber(b.semester) ?? 99)
      );
  }, [myResults, externalLookup, isShowingOtherRoll, selectedSemFilter]);

  const overallCgpa = useMemo(() => {
    const computed = computeCumulativeCgpa(myResults);
    if (computed > 0) return computed;
    return Number(currentStudent.cgpa || 0);
  }, [myResults, currentStudent.cgpa]);

  const cleanDefaultReg = normalizeDigits(currentStudent.registrationNumber || '').replace(/\D/g, '').trim();

  // Auto-load logged-in student's published Midterm, Class Test & Quiz marks
  useEffect(() => {
    const roll = normalizeDigits(currentStudent.rollNumber || '').trim();
    if (!roll) {
      setMyAssessments([]);
      return;
    }
    let active = true;
    setLoadingAsm(true);
    rawApiFetch(`/api/public/online-results?roll=${encodeURIComponent(roll)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        setMyAssessments(Array.isArray(json?.assessments) ? json.assessments : []);
      })
      .catch(() => {
        if (active) setMyAssessments([]);
      })
      .finally(() => {
        if (active) setLoadingAsm(false);
      });
    return () => {
      active = false;
    };
  }, [currentStudent.rollNumber]);

  const filteredMyAssessments = useMemo(
    () =>
      myAssessments
        .filter((a) => asmFilter === 'ALL' || a.examType === asmFilter)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    [myAssessments, asmFilter]
  );

  return (
    <div className="space-y-6">
      {/* View Switcher */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        <button
          type="button"
          onClick={() => setViewMode('TRANSCRIPT')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            viewMode === 'TRANSCRIPT'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>{isBN ? 'আমার ট্রান্সক্রিপ্ট ও বোর্ড রেজাল্ট' : 'My Transcript & Board Result'}</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('ASSESSMENTS')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            viewMode === 'ASSESSMENTS'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>
            {isBN ? 'মিডটার্ম, সিটি ও কুইজ' : 'Midterm, CT & Quiz'}
            {myAssessments.length > 0 ? ` (${myAssessments.length})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('HUB')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            viewMode === 'HUB'
              ? 'bg-gradient-to-r from-teal-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          <span>{isBN ? 'গ্রেডশিট, টেবুলেশন, মেরিট লিস্ট ও অনলাইন চেক' : 'Grade Sheet, Tabulation, Merit & Online Check'}</span>
        </button>
      </div>

      {viewMode === 'ASSESSMENTS' ? (
        <ExamResultHub initialTab="MY_ASSESSMENTS" />
      ) : viewMode === 'HUB' ? (
        <ExamResultHub initialTab="MERIT_LIST" />
      ) : (
      <>
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'একাডেমিক ফলাফল ও বোর্ড ট্রান্সক্রিপ্ট' : 'Academic Transcript & Board Results'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? `${currentStudent.name} (রোল: ${currentStudent.rollNumber || 'N/A'}) — ১ম থেকে ৮ম সেমিস্টার এবং BTEB বোর্ড ফলাফল।`
              : `${currentStudent.name} (Roll: ${currentStudent.rollNumber || 'N/A'}) — 1st to 8th semester results & BTEB board check.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPrintFeedback('');
              setIsPrintModalOpen(true);
            }}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            {isBN ? 'গ্রেডশিট / রিপোর্ট কার্ড প্রিন্ট করুন' : 'Print Official Report Card'}
          </button>
          <button
            type="button"
            onClick={() => {
              const targetRoll =
                isShowingOtherRoll && externalLookup
                  ? externalLookup.rollNumber
                  : currentStudent.rollNumber || 'N/A';
              const matchedStu = isShowingOtherRoll
                ? (students || []).find(
                    (s) =>
                      normalizeDigits(s.rollNumber || '').trim().toLowerCase() ===
                      normalizeDigits(targetRoll).trim().toLowerCase()
                  )
                : currentStudent;
              const activeList = isShowingOtherRoll && externalLookup ? externalLookup.results : myResults;
              const activeCgpa = isShowingOtherRoll
                ? computeCumulativeCgpa(activeList)
                : overallCgpa;
              downloadReportCardPDF({
                campusName: systemSettings?.campusName || 'EduCampus Portal',
                campusTagline: systemSettings?.campusTagline,
                studentName: matchedStu?.name || activeList[0]?.studentName || `Roll ${targetRoll}`,
                rollNumber: targetRoll,
                registrationNumber: matchedStu?.registrationNumber,
                department: matchedStu?.department || activeList[0]?.department || currentStudent.department,
                semester: matchedStu?.semester || currentStudent.semester,
                session: matchedStu?.session,
                cgpa: activeCgpa,
                results: displayedResults,
              });
            }}
            className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-xs font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {isBN ? 'পিডিএফ ডাউনলোড' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* CGPA Summary Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-lg shadow-amber-500/25 shrink-0">
              <Award className="h-8 w-8" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-400 uppercase">
                {isBN ? 'সর্বমোট সিজিপিএ (Cumulative CGPA)' : 'Cumulative CGPA'}
              </div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                {overallCgpa > 0 ? overallCgpa.toFixed(2) : '0.00'} / 4.00
              </div>
              <div className="text-xs font-semibold text-emerald-600">
                {myResults.length > 0
                  ? isBN
                    ? `${myResults.length} টি সেমিস্টারের প্রকাশিত ফলাফল`
                    : `${myResults.length} Semester Result(s) Published`
                  : isBN
                  ? 'ফলাফল প্রকাশিত হলে সিজিপিএ স্বয়ংক্রিয়ভাবে হিসাব হবে'
                  : 'CGPA updates automatically once semester results are published'}
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-slate-500">
            <div className="font-bold text-slate-800 dark:text-slate-200">{currentStudent.department}</div>
            <div className="font-mono mt-0.5">
              Roll: {currentStudent.rollNumber || 'N/A'} • {currentStudent.semester}
            </div>
            {cleanDefaultReg && (cleanDefaultReg.length === 6 || cleanDefaultReg.length === 10) && (
              <div className="font-mono mt-0.5 text-[11px] text-indigo-500">
                Reg: {cleanDefaultReg}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 1st - 8th Semester Strip */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {isBN ? 'প্রতি সেমিস্টারের ফলাফল (১ম - ৮ম)' : 'Semester-Wise Summary (1st – 8th Semester)'}
          </h2>
          <button
            type="button"
            onClick={() => setSelectedSemFilter('ALL')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
              selectedSemFilter === 'ALL'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {isBN ? 'সব সেমিস্টার দেখুন' : 'Show All Semesters'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {SEMESTER_OPTIONS.map((sem) => {
            const semRec = myResults.find((r) => matchesSemester(r.semester, sem));
            const isSelected = selectedSemFilter === sem;

            return (
              <button
                key={sem}
                type="button"
                onClick={() => setSelectedSemFilter(isSelected ? 'ALL' : sem)}
                className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950/50'
                    : semRec
                    ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-400 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                    : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {sem.replace(' Semester', ' Sem')}
                </div>
                <div className="mt-1 text-base font-extrabold font-mono text-slate-900 dark:text-white">
                  {semRec
                    ? Number(semRec.gpa) > 0
                      ? Number(semRec.gpa).toFixed(2)
                      : 'Ref'
                    : '—'}
                </div>
                <div
                  className={`text-[9px] font-bold mt-0.5 ${
                    semRec
                      ? Number(semRec.gpa) > 0
                        ? 'text-emerald-600'
                        : 'text-rose-500'
                      : 'text-slate-400'
                  }`}
                >
                  {semRec
                    ? Number(semRec.gpa) > 0
                      ? isBN
                        ? 'প্রকাশিত'
                        : 'Published'
                      : isBN
                      ? 'রেফার্ড'
                      : 'Referred'
                    : isBN
                    ? 'অপেক্ষমাণ'
                    : 'Pending'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* My Published Midterm, Class Test & Quiz Results Strip */}
      <div className="rounded-3xl border border-teal-200/80 bg-white p-5 shadow-sm dark:border-teal-900/50 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-teal-600" />
              {isBN ? 'আমার মিডটার্ম, ক্লাস টেস্ট ও কুইজ ফলাফল' : 'My Midterm, Class Test & Quiz Results'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isBN
                ? `রোল: ${currentStudent.rollNumber || 'N/A'} — শিক্ষক প্রকাশ করার পর স্বয়ংক্রিয়ভাবে এখানে দেখাবে।`
                : `Roll: ${currentStudent.rollNumber || 'N/A'} — Published marks appear here automatically.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'ALL', label: isBN ? 'সব' : 'All' },
              { id: 'MIDTERM', label: isBN ? 'মিডটার্ম' : 'Midterm' },
              { id: 'CLASS_TEST', label: 'CT' },
              { id: 'QUIZ', label: isBN ? 'কুইজ' : 'Quiz' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAsmFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  asmFilter === opt.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setViewMode('ASSESSMENTS')}
              className="rounded-lg border border-teal-500/40 px-2.5 py-1 text-[11px] font-bold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/40 cursor-pointer"
            >
              {isBN ? 'বিস্তারিত দেখুন' : 'Full View'}
            </button>
          </div>
        </div>

        {loadingAsm ? (
          <div className="py-5 text-center text-xs text-slate-400">
            {isBN ? 'মিডটার্ম ও কুইজ ফলাফল লোড হচ্ছে...' : 'Loading Midterm, CT & Quiz marks...'}
          </div>
        ) : filteredMyAssessments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800">
            {isBN
              ? 'এখনো কোনো মিডটার্ম, ক্লাস টেস্ট বা কুইজ ফলাফল প্রকাশিত হয়নি। শিক্ষক "Exam & Result Suite" থেকে প্রকাশ করলে এখানে সাথে সাথে দেখা যাবে।'
              : 'No published Midterm, Class Test, or Quiz results yet. Once your teacher publishes them in Exam & Result Suite, they will show up right here.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMyAssessments.slice(0, 6).map((a) => {
              const pct = ((Number(a.marksObtained) / Math.max(1, Number(a.maxMarks) || 100)) * 100).toFixed(0);
              return (
                <div
                  key={a.id}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-extrabold text-teal-700 dark:text-teal-300">
                      {a.examType.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{a.date}</span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{a.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {a.subjectCode} — {a.subjectName}
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      {a.marksObtained}/{a.maxMarks} ({pct}%)
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        a.grade === 'F'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {a.grade} • GP {Number(a.gradePoint || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live BTEB & Quick Portal Board Result Checker */}
      <BoardResultLookupPanel
        defaultRoll={currentStudent.rollNumber}
        defaultRegNo={cleanDefaultReg}
        defaultSemester={currentStudent.semester}
        onResultSynced={(payload) => {
          setExternalLookup({ rollNumber: payload.rollNumber, results: payload.results });
        }}
      />

      {/* Indicator when viewing another roll's synced transcript */}
      {isShowingOtherRoll && externalLookup && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/30">
          <span className="font-semibold text-indigo-800 dark:text-indigo-200">
            {isBN
              ? `এখন রোল ${externalLookup.rollNumber} এর সংরক্ষিত ফলাফল দেখানো হচ্ছে।`
              : `Currently viewing synced results for Roll ${externalLookup.rollNumber}.`}
          </span>
          <button
            type="button"
            onClick={() => setExternalLookup(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-500 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isBN ? 'আমার নিজস্ব রেজাল্টে ফিরুন' : 'Back to My Results'}</span>
          </button>
        </div>
      )}

      {/* Detailed Semester Transcripts */}
      {displayedResults.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50">
          <Award className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600 mb-2" />
          {selectedSemFilter === 'ALL'
            ? isBN
              ? `আপনার রোল (${currentStudent.rollNumber || 'N/A'}) এর জন্য এখনো কোনো ফলাফল সংরক্ষিত নেই। উপরের "লাইভ BTEB সার্চ" থেকে রোল, রেজিস্ট্রেশন ও ক্যাপচা দিয়ে বোর্ড থেকে রেজাল্ট আনুন অথবা শিক্ষক প্রকাশ করলে এখানে দেখবেন।`
              : `No saved results yet for Roll ${currentStudent.rollNumber || 'N/A'}. Use Live BTEB Search above with your Registration No to pull your official board result right into your profile.`
            : isBN
            ? `${selectedSemFilter} এর ফলাফল এখনো প্রকাশিত হয়নি।`
            : `No results published for ${selectedSemFilter} yet.`}
        </div>
      ) : (
        <div className="space-y-6">
          {displayedResults.map((res) => (
            <div
              key={res.id}
              className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {res.semester} • Roll {res.rollNumber}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {res.department} • {isBN ? 'প্রকাশের তারিখ' : 'Published'}: {res.publishedDate}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    Number(res.gpa) > 0
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                  }`}
                >
                  {Number(res.gpa) > 0
                    ? `${isBN ? 'সেমিস্টার জিপিএ' : 'Semester GPA'}: ${Number(res.gpa).toFixed(2)}`
                    : isBN
                    ? 'রেফার্ড / স্থগিত'
                    : 'Referred / Withheld'}
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                    <tr>
                      <th className="p-3 font-semibold">{isBN ? 'কোর্স কোড ও শিরোনাম' : 'Course Code & Title'}</th>
                      <th className="p-3 font-semibold">{isBN ? 'ক্রেডিট' : 'Credits'}</th>
                      <th className="p-3 font-semibold">{isBN ? 'প্রাপ্ত নম্বর' : 'Marks'}</th>
                      <th className="p-3 font-semibold">{isBN ? 'গ্রেড' : 'Grade'}</th>
                      <th className="p-3 font-semibold">{isBN ? 'গ্রেড পয়েন্ট' : 'Grade Point'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(res.subjectResults || []).map((sr, idx) => (
                      <tr key={idx}>
                        <td className="p-3 font-bold text-slate-900 dark:text-white">
                          {sr.subjectCode}: {sr.subjectName}
                        </td>
                        <td className="p-3 font-mono">{sr.credits}</td>
                        <td className="p-3 font-mono">
                          {sr.marksObtained > 0 ? `${sr.marksObtained}/100` : '—'}
                        </td>
                        <td
                          className={`p-3 font-bold ${
                            String(sr.grade).startsWith('F') || sr.grade === 'W/H'
                              ? 'text-rose-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          {sr.grade}
                        </td>
                        <td className="p-3 font-bold text-slate-800 dark:text-slate-200 font-mono">
                          {Number(sr.gradePoint || 0).toFixed(2)}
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

      {/* Official Report Card Print & PDF Preview Modal */}
      {isPrintModalOpen && (() => {
        const targetRoll =
          isShowingOtherRoll && externalLookup
            ? externalLookup.rollNumber
            : currentStudent.rollNumber || 'N/A';
        const matchedStu = isShowingOtherRoll
          ? (students || []).find(
              (s) =>
                normalizeDigits(s.rollNumber || '').trim().toLowerCase() ===
                normalizeDigits(targetRoll).trim().toLowerCase()
            )
          : currentStudent;
        const activeList = isShowingOtherRoll && externalLookup ? externalLookup.results : myResults;
        const activeCgpa = isShowingOtherRoll ? computeCumulativeCgpa(activeList) : overallCgpa;
        const reportPayload = {
          campusName: systemSettings?.campusName || 'EduCampus Portal',
          campusTagline: systemSettings?.campusTagline,
          studentName: matchedStu?.name || activeList[0]?.studentName || `Roll ${targetRoll}`,
          rollNumber: targetRoll,
          registrationNumber: matchedStu?.registrationNumber,
          department: matchedStu?.department || activeList[0]?.department || currentStudent.department,
          semester: matchedStu?.semester || currentStudent.semester,
          session: matchedStu?.session,
          cgpa: activeCgpa,
          results: displayedResults,
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
            <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 text-white shadow-2xl">
              {/* Modal Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {isBN ? 'অফিসিয়াল একাডেমিক রিপোর্ট কার্ড প্রিভিউ' : 'Official Academic Report Card Preview'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {isBN
                      ? 'প্রিন্ট করুন অথবা সরাসরি অফিসিয়াল PDF ডাউনলোড করুন।'
                      : 'Print directly or download your official A4 PDF transcript.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadReportCardPDF(reportPayload)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isBN ? 'অফিসিয়াল PDF ডাউনলোড' : 'Download Official PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const html = buildReportCardHtml(reportPayload);
                      const ok = printHtmlViaIframe(html);
                      setPrintFeedback(
                        ok
                          ? isBN
                            ? 'প্রিন্ট ডায়ালগ খোলা হয়েছে। প্রিন্ট ডায়ালগ না এলে "অফিসিয়াল PDF ডাউনলোড" ব্যবহার করুন।'
                            : 'Print dialog triggered. If blocked by browser embed, use "Download Official PDF" or "Save HTML".'
                          : isBN
                          ? 'প্রিন্ট ব্লক করা হয়েছে—অনুগ্রহ করে PDF ডাউনলোড করুন।'
                          : 'Print blocked in this view — please use Download Official PDF.'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 transition cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{isBN ? 'প্রিন্ট করুন' : 'Print Now'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const html = buildReportCardHtml(reportPayload);
                      downloadHtmlFile(`Report_Card_${reportPayload.rollNumber}.html`, html);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{isBN ? 'HTML সেভ' : 'Save HTML'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPrintModalOpen(false)}
                    className="rounded-xl bg-slate-800 p-2 text-slate-400 hover:bg-slate-700 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {printFeedback && (
                <div className="border-b border-indigo-800/60 bg-indigo-950/70 px-5 py-2 text-xs text-indigo-200">
                  {printFeedback}
                </div>
              )}

              {/* Scrollable White A4 Paper Preview */}
              <div className="overflow-y-auto bg-slate-950/70 p-4 sm:p-6">
                <div className="mx-auto max-w-3xl rounded-2xl border-2 border-indigo-950 bg-white p-6 text-slate-900 shadow-xl">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-indigo-600 pb-4">
                    <div>
                      <div className="text-lg font-extrabold text-indigo-950">
                        {reportPayload.campusName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {reportPayload.campusTagline || 'Official Academic Transcript & Semester Grade Sheet'}
                      </div>
                    </div>
                    <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-indigo-700">
                      OFFICIAL REPORT CARD
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-slate-500">Student Name: </span>
                      <strong className="text-slate-900">{reportPayload.studentName}</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono">
                      <span className="font-sans text-slate-500">Roll Number: </span>
                      <strong className="text-slate-900">{reportPayload.rollNumber}</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-slate-500">Department: </span>
                      <strong className="text-slate-900">{reportPayload.department}</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono">
                      <span className="font-sans text-slate-500">Board Reg No: </span>
                      <strong className="text-slate-900">{reportPayload.registrationNumber || '—'}</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-slate-500">Academic Session: </span>
                      <strong className="text-slate-900">{reportPayload.session || '—'}</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-slate-500">Cumulative CGPA: </span>
                      <strong className="text-emerald-700">
                        {reportPayload.cgpa > 0 ? reportPayload.cgpa.toFixed(2) : '0.00'} / 4.00
                      </strong>
                    </div>
                  </div>

                  {/* 1st - 8th Semester Strip */}
                  <div className="mt-4 grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {SEMESTER_OPTIONS.map((sem) => {
                      const rec = displayedResults.find((r) => matchesSemester(r.semester, sem));
                      return (
                        <div key={sem} className="rounded-lg border border-slate-200 p-2 text-center">
                          <div className="text-[10px] font-bold text-slate-500">
                            {sem.replace(' Semester', ' Sem')}
                          </div>
                          <div className="text-xs font-extrabold font-mono text-slate-900 mt-0.5">
                            {rec ? (Number(rec.gpa) > 0 ? Number(rec.gpa).toFixed(2) : 'Ref') : '—'}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Semester Tables */}
                  {displayedResults.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                      {isBN
                        ? 'এই রোল নম্বরের কোনো প্রকাশিত সেমিস্টার ফলাফল এখনো যুক্ত হয়নি।'
                        : 'No published semester results found yet for this roll number.'}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {displayedResults.map((res) => (
                        <div key={res.id} className="overflow-hidden rounded-xl border border-slate-300">
                          <div className="flex items-center justify-between bg-slate-100 px-3.5 py-2 text-xs font-bold">
                            <span>{res.semester}</span>
                            <span className={Number(res.gpa) > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                              {Number(res.gpa) > 0 ? `GPA: ${Number(res.gpa).toFixed(2)}` : 'Referred / Withheld'}
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[360px] text-left text-[11px]">
                              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                <tr>
                                  <th className="p-2">Code</th>
                                  <th className="p-2">Subject</th>
                                  <th className="p-2 text-center">Marks</th>
                                  <th className="p-2 text-center">Grade</th>
                                  <th className="p-2 text-center">GP</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(res.subjectResults || []).map((sr, idx) => (
                                  <tr key={idx}>
                                    <td className="p-2 font-mono font-bold">{sr.subjectCode}</td>
                                    <td className="p-2 font-semibold">{sr.subjectName}</td>
                                    <td className="p-2 text-center font-mono">
                                      {sr.marksObtained > 0 ? `${sr.marksObtained}/100` : '—'}
                                    </td>
                                    <td className="p-2 text-center font-bold">{sr.grade}</td>
                                    <td className="p-2 text-center font-mono font-bold">
                                      {Number(sr.gradePoint || 0).toFixed(2)}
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
              </div>
            </div>
          </div>
        );
      })()}
      </>
      )}
    </div>
  );
};
