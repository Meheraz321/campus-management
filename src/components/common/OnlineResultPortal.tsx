import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ExamAssessmentRecord, ResultRecord } from '../../types';
import { SEMESTER_OPTIONS } from '../../utils/academicUtils';
import { BoardResultLookupPanel } from './BoardResultLookupPanel';
import { buildUniqueGradeSheetHtml, printHtmlViaIframe, downloadHtmlFile } from '../../utils/examSheetPrintUtils';
import { rawApiFetch } from '../../lib/api';
import {
  Search,
  Award,
  Globe,
  Building2,
  Printer,
  Download,
  ShieldCheck,
  ArrowLeft,
  AlertCircle,
  Trophy,
  ClipboardCheck,
  GraduationCap,
} from 'lucide-react';

interface OnlineResultResponse {
  rollNumber: string;
  found: boolean;
  finalResults: Array<ResultRecord & { meritRank?: number | null; cohortSize?: number }>;
  assessments: ExamAssessmentRecord[];
  error?: string;
}

interface OnlineResultPortalProps {
  isGuestView?: boolean;
  onBackToAuth?: () => void;
  defaultRoll?: string;
  embedded?: boolean;
}

export const OnlineResultPortal: React.FC<OnlineResultPortalProps> = ({
  isGuestView = false,
  onBackToAuth,
  defaultRoll = '',
  embedded = false,
}) => {
  const { language, systemSettings } = useApp();
  const isBN = language === 'BN';

  const [mode, setMode] = useState<'INSTITUTE' | 'BTEB'>('INSTITUTE');
  const [roll, setRoll] = useState(defaultRoll);
  const [semester, setSemester] = useState('ALL');
  const [examType, setExamType] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState<OnlineResultResponse | null>(null);

  const instituteName =
    systemSettings?.campusName ||
    (isBN ? 'শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট' : 'Shariatpur Government Polytechnic Institute');

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRoll = roll.trim();
    if (!cleanRoll) {
      setError(isBN ? 'অনুগ্রহ করে রোল নম্বর লিখুন।' : 'Please enter a valid Roll Number.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        roll: cleanRoll,
        semester,
        examType,
      });
      const resp = await rawApiFetch(`/api/public/online-results?${qs.toString()}`);
      const json = (await resp.json().catch(() => null)) as OnlineResultResponse | null;
      if (!resp.ok || !json) {
        throw new Error(json?.error || (isBN ? 'ফলাফল অনুসন্ধানে সমস্যা হয়েছে।' : 'Could not fetch online results.'));
      }
      setResponse(json);
    } catch (err: any) {
      setError(err?.message || (isBN ? 'সার্ভার ত্রুটি।' : 'Server error.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePrintResult = (res: ResultRecord & { meritRank?: number | null; cohortSize?: number }) => {
    const html = buildUniqueGradeSheetHtml({
      instituteName,
      studentName: res.studentName,
      rollNumber: res.rollNumber,
      department: res.department,
      semester: res.semester,
      gpa: res.gpa,
      meritRank: res.meritRank,
      cohortSize: res.cohortSize,
      publishedDate: res.publishedDate,
      subjects: res.subjectResults || [],
      assessments: response?.assessments || [],
    });
    printHtmlViaIframe(html);
  };

  const handleDownloadResult = (res: ResultRecord & { meritRank?: number | null; cohortSize?: number }) => {
    const html = buildUniqueGradeSheetHtml({
      instituteName,
      studentName: res.studentName,
      rollNumber: res.rollNumber,
      department: res.department,
      semester: res.semester,
      gpa: res.gpa,
      meritRank: res.meritRank,
      cohortSize: res.cohortSize,
      publishedDate: res.publishedDate,
      subjects: res.subjectResults || [],
      assessments: response?.assessments || [],
    });
    downloadHtmlFile(`GradeSheet_${res.rollNumber}_${res.semester.replace(/\s+/g, '')}.html`, html);
  };

  return (
    <div className="space-y-5">
      {isGuestView && onBackToAuth && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900/90 border border-slate-800 px-5 py-3.5 text-white shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              {isBN
                ? 'অনলাইন রেজাল্ট পোর্টাল — ইনস্টিটিউট ও BTEB বোর্ড ফলাফল'
                : 'Online Result Checking — Institute & Live BTEB Board Portal'}
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToAuth}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isBN ? 'লগইনে ফিরুন' : 'Back to Login'}</span>
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        <button
          type="button"
          onClick={() => setMode('INSTITUTE')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            mode === 'INSTITUTE'
              ? 'bg-gradient-to-r from-teal-600 to-indigo-600 text-white shadow-md'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>{isBN ? 'ইনস্টিটিউট অনলাইন রেজাল্ট' : 'SGPI Online Result Check'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('BTEB')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            mode === 'BTEB'
              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{isBN ? 'BTEB বোর্ড রেজাল্ট (লাইভ)' : 'BTEB Board Result (Live)'}</span>
        </button>
      </div>

      {mode === 'BTEB' ? (
        <BoardResultLookupPanel defaultRoll={roll} />
      ) : (
        <div className="space-y-5">
          {/* Unique Result Lookup Card */}
          <form
            onSubmit={handleCheck}
            className="rounded-3xl border border-teal-500/25 bg-gradient-to-br from-slate-900 via-teal-950/60 to-indigo-950/80 p-6 text-white shadow-xl"
          >
            {!embedded && (
              <div className="mb-5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 border border-teal-400/30 px-3 py-1 text-[11px] font-bold text-teal-200">
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>{instituteName}</span>
                </div>
                <h2 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight">
                  {isBN ? 'অনলাইন ফলাফল অনুসন্ধান' : 'Online Result Checking Portal'}
                </h2>
                <p className="mt-1 text-xs text-slate-300/85">
                  {isBN
                    ? 'রোল নম্বর দিয়ে মিডটার্ম, ক্লাস টেস্ট, কুইজ ও সেমিস্টার ফাইনাল ফলাফল, মেরিট পজিশন এবং প্রিন্টেবল গ্রেডশিট দেখুন।'
                    : 'Enter your Roll Number to view published Midterm, Class Test, Quiz, and Semester Final results with Merit Rank & printable Grade Sheet.'}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-teal-200 mb-1">
                  {isBN ? 'রোল নম্বর *' : 'Roll Number *'}
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={roll}
                    onChange={e => setRoll(e.target.value)}
                    placeholder={isBN ? 'যেমন: 841985' : 'e.g. 841985'}
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 pl-9 pr-3 py-2.5 text-sm font-bold text-white placeholder-slate-400 focus:border-teal-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-teal-200 mb-1">
                  {isBN ? 'সেমিস্টার' : 'Semester'}
                </label>
                <select
                  value={semester}
                  onChange={e => setSemester(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2.5 text-xs font-semibold text-white focus:border-teal-400 focus:outline-none"
                >
                  <option value="ALL">{isBN ? 'সকল সেমিস্টার' : 'All Semesters'}</option>
                  {SEMESTER_OPTIONS.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-teal-200 mb-1">
                  {isBN ? 'পরীক্ষার ধরন' : 'Exam Type'}
                </label>
                <select
                  value={examType}
                  onChange={e => setExamType(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2.5 text-xs font-semibold text-white focus:border-teal-400 focus:outline-none"
                >
                  <option value="ALL">{isBN ? 'সকল পরীক্ষা' : 'All Exams'}</option>
                  <option value="FINAL">{isBN ? 'সেমিস্টার ফাইনাল' : 'Semester Final'}</option>
                  <option value="MIDTERM">{isBN ? 'মিডটার্ম পরীক্ষা' : 'Midterm Exam'}</option>
                  <option value="CLASS_TEST">{isBN ? 'ক্লাস টেস্ট (CT)' : 'Class Test (CT)'}</option>
                  <option value="QUIZ">{isBN ? 'কুইজ' : 'Quiz'}</option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-60 px-6 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg cursor-pointer transition"
              >
                <Search className="h-4 w-4" />
                {loading
                  ? isBN
                    ? 'খোঁজা হচ্ছে...'
                    : 'Searching...'
                  : isBN
                  ? 'ফলাফল দেখুন'
                  : 'Check Result'}
              </button>
              {error && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                  <AlertCircle className="h-4 w-4" />
                  {error}
                </span>
              )}
            </div>
          </form>

          {/* Search Output */}
          {response && !response.found && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <AlertCircle className="h-9 w-9 mx-auto text-amber-500 mb-2" />
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                {isBN
                  ? `রোল ${response.rollNumber} এর কোনো প্রকাশিত ফলাফল পাওয়া যায়নি`
                  : `No published results found for Roll ${response.rollNumber}`}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {isBN
                  ? 'BTEB বোর্ড রেজাল্ট দেখতে উপরের "BTEB বোর্ড রেজাল্ট (লাইভ)" ট্যাবে ক্লিক করুন।'
                  : 'Switch to the "BTEB Board Result (Live)" tab above to check official board results.'}
              </p>
            </div>
          )}

          {/* Published Semester Final Result Cards */}
          {response?.finalResults && response.finalResults.length > 0 && (
            <div className="space-y-4">
              {response.finalResults.map(res => {
                const failedCount = (res.subjectResults || []).filter(s => s.grade === 'F' || s.gradePoint <= 0).length;
                return (
                  <div
                    key={res.id}
                    className="rounded-3xl border border-teal-200/80 bg-white p-5 shadow-md dark:border-teal-900/60 dark:bg-slate-900"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white shadow-lg shrink-0">
                          <span className="text-[9px] font-bold uppercase opacity-80">SGPA</span>
                          <span className="text-lg font-extrabold leading-none">{Number(res.gpa || 0).toFixed(2)}</span>
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                              {res.studentName}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                failedCount === 0
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {failedCount === 0 ? 'PASSED' : `REFERRED (${failedCount})`}
                            </span>
                            {res.meritRank && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                                <Trophy className="h-3 w-3" />
                                Merit #{res.meritRank}
                                {res.cohortSize ? ` / ${res.cohortSize}` : ''}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Roll: <strong className="font-mono">{res.rollNumber}</strong> • {res.department} • {res.semester}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handlePrintResult(res)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          {isBN ? 'গ্রেডশিট প্রিন্ট' : 'Print Grade Sheet'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadResult(res)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {isBN ? 'ডাউনলোড' : 'Download'}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                            <th className="px-3 py-2 text-left rounded-l-xl">Code</th>
                            <th className="px-3 py-2 text-left">Subject</th>
                            <th className="px-3 py-2 text-center">Credits</th>
                            <th className="px-3 py-2 text-center">Marks</th>
                            <th className="px-3 py-2 text-center">Grade</th>
                            <th className="px-3 py-2 text-center rounded-r-xl">GP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {(res.subjectResults || []).map(sub => (
                            <tr key={sub.subjectCode}>
                              <td className="px-3 py-2 font-mono font-bold text-slate-700 dark:text-slate-300">
                                {sub.subjectCode}
                              </td>
                              <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                                {sub.subjectName}
                              </td>
                              <td className="px-3 py-2 text-center">{sub.credits}</td>
                              <td className="px-3 py-2 text-center font-bold">{sub.marksObtained}</td>
                              <td className="px-3 py-2 text-center">
                                <span
                                  className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                                    sub.grade === 'F'
                                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {sub.grade}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center font-bold">{Number(sub.gradePoint || 0).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Published Midterm / Class Test / Quiz Results */}
          {response?.assessments && response.assessments.length > 0 && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                {isBN
                  ? `মিডটার্ম, ক্লাস টেস্ট ও কুইজ নম্বর (${response.assessments.length})`
                  : `Published Midterm, Class Test & Quiz Marks (${response.assessments.length})`}
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {response.assessments.map(a => (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300">
                        {a.examType.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">{a.date}</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{a.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {a.subjectCode} — {a.subjectName} • {a.semester}
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="text-lg font-extrabold text-teal-600 dark:text-teal-400">
                        {a.marksObtained} <span className="text-xs font-semibold text-slate-400">/ {a.maxMarks}</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                          a.grade === 'F'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        {a.grade} ({Number(a.gradePoint || 0).toFixed(2)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
