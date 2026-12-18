import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { ResultRecord } from '../../types';
import { SEMESTER_OPTIONS, normalizeDigits } from '../../utils/academicUtils';
import {
  Globe,
  Search,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Award,
  Printer,
  Download,
  ShieldCheck,
  Database,
  ArrowLeft,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  BtebPrintPayload,
  buildBtebTranscriptHtml,
  downloadBtebTranscriptPDF,
  downloadHtmlFile,
  printHtmlViaIframe,
} from '../../utils/reportPrintUtils';

interface CurriculumOption {
  curriculumCode: string;
  curriculumName: string;
  totalSemesters: number;
}

interface CaptchaData {
  image: string;
  question?: string | null;
  token: string;
  expiresIn?: number;
}

export interface BoardResultLookupPanelProps {
  defaultRoll?: string;
  defaultRegNo?: string;
  defaultSemester?: string;
  isGuestView?: boolean;
  onBackToAuth?: () => void;
  onResultSynced?: (payload: {
    rollNumber: string;
    results: ResultRecord[];
    source: 'LOCAL_DB' | 'BTEB_LIVE';
  }) => void;
}

const EXAM_YEARS = Array.from({ length: 2026 - 2010 + 1 }, (_, i) => String(2026 - i));

function extractNumericDigits(val?: string | null): string {
  return normalizeDigits(val || '').replace(/\D/g, '').trim();
}

function getSemesterDigit(sem?: string | null): string {
  const m = normalizeDigits(sem || '').match(/([1-8])/);
  return m ? m[1] : '6';
}

export const BoardResultLookupPanel: React.FC<BoardResultLookupPanelProps> = ({
  defaultRoll = '',
  defaultRegNo = '',
  defaultSemester = '6th Semester',
  isGuestView = false,
  onBackToAuth,
  onResultSynced,
}) => {
  const {
    language,
    systemSettings,
    fetchBtebCurriculums,
    fetchBtebCaptcha,
    searchLiveBtebResult,
    lookupBoardResultByRoll,
  } = useApp();
  const isBN = language === 'BN';

  const [lookupMode, setLookupMode] = useState<'live' | 'saved'>('live');

  // Shared Roll
  const [rollNo, setRollNo] = useState<string>(extractNumericDigits(defaultRoll));

  // Live BTEB form fields
  const cleanDefaultReg = extractNumericDigits(defaultRegNo);
  const [regNo, setRegNo] = useState<string>(
    cleanDefaultReg.length === 6 || cleanDefaultReg.length === 10 ? cleanDefaultReg : ''
  );
  const [curriculumCode, setCurriculumCode] = useState<string>('15');
  const [curriculums, setCurriculums] = useState<CurriculumOption[]>([
    { curriculumCode: '15', curriculumName: 'Diploma-in-Engineering', totalSemesters: 8 },
  ]);
  const [semesterNum, setSemesterNum] = useState<string>(getSemesterDigit(defaultSemester));
  const [examYear, setExamYear] = useState<string>('2025');
  const [captcha, setCaptcha] = useState<CaptchaData | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState<string>('');
  const [isLoadingCaptcha, setIsLoadingCaptcha] = useState<boolean>(false);
  const [isSearchingLive, setIsSearchingLive] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string>('');
  const [liveResult, setLiveResult] = useState<{
    rollNumber: string;
    regNo: string;
    officialData: any;
    results: ResultRecord[];
  } | null>(null);

  // Saved Portal DB Lookup state
  const [savedSemFilter, setSavedSemFilter] = useState<string>('ALL');
  const [savedRegYear, setSavedRegYear] = useState<string>('2022');
  const [isSearchingSaved, setIsSearchingSaved] = useState<boolean>(false);
  const [savedResponse, setSavedResponse] = useState<{
    rollNumber: string;
    found: boolean;
    results: ResultRecord[];
    portalUrl: string;
  } | null>(null);
  const [savedError, setSavedError] = useState<string>('');

  // Keep defaults synced when student profile loads
  useEffect(() => {
    const r = extractNumericDigits(defaultRoll);
    if (r) setRollNo((prev) => prev || r);
  }, [defaultRoll]);

  useEffect(() => {
    const reg = extractNumericDigits(defaultRegNo);
    if (reg.length === 6 || reg.length === 10) {
      setRegNo((prev) => prev || reg);
    }
  }, [defaultRegNo]);

  useEffect(() => {
    if (defaultSemester) {
      setSemesterNum(getSemesterDigit(defaultSemester));
    }
  }, [defaultSemester]);

  const isBNRef = useRef(isBN);
  useEffect(() => {
    isBNRef.current = isBN;
  }, [isBN]);

  const hasLoadedInitialRef = useRef(false);

  const loadCaptcha = useCallback(async () => {
    setIsLoadingCaptcha(true);
    try {
      const data = await fetchBtebCaptcha();
      setCaptcha(data);
      setCaptchaAnswer('');
    } catch (err: any) {
      setCaptcha(null);
      setLiveError(
        err?.message ||
          (isBNRef.current
            ? 'BTEB ক্যাপচা লোড করা যায়নি। রিফ্রেশ বাটনে ক্লিক করে আবার চেষ্টা করুন।'
            : 'Could not load BTEB security CAPTCHA. Please click Refresh to retry.')
      );
    } finally {
      setIsLoadingCaptcha(false);
    }
  }, [fetchBtebCaptcha]);

  useEffect(() => {
    let active = true;
    fetchBtebCurriculums()
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          setCurriculums(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fetchBtebCurriculums]);

  useEffect(() => {
    if (hasLoadedInitialRef.current) return;
    hasLoadedInitialRef.current = true;
    loadCaptcha();
  }, [loadCaptcha]);

  const handleLiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLiveError('');

    const cleanRoll = extractNumericDigits(rollNo);
    const cleanReg = extractNumericDigits(regNo);
    const cleanCaptchaAns = normalizeDigits(captchaAnswer).trim();

    if (!cleanRoll || cleanRoll.length < 5) {
      setLiveError(
        isBN
          ? 'অনুগ্রহ করে সঠিক ৬ ডিজিটের বোর্ড রোল নম্বর লিখুন।'
          : 'Please enter a valid 6-digit BTEB Roll Number.'
      );
      return;
    }
    if (!cleanReg || (cleanReg.length !== 6 && cleanReg.length !== 10)) {
      setLiveError(
        isBN
          ? 'অফিশিয়াল BTEB ফলাফল আনতে ৬ অথবা ১০ ডিজিটের রেজিস্ট্রেশন নম্বর লিখুন।'
          : 'Official BTEB lookup requires your 6 or 10 digit Registration Number.'
      );
      return;
    }
    if (!captcha?.token || !cleanCaptchaAns) {
      setLiveError(
        isBN
          ? 'অনুগ্রহ করে ছবির নিরাপত্তা প্রশ্ন / ক্যাপচা উত্তর লিখুন।'
          : 'Please enter the security check answer from the CAPTCHA image.'
      );
      return;
    }

    setIsSearchingLive(true);
    try {
      const res = await searchLiveBtebResult({
        rollNo: cleanRoll,
        regNo: cleanReg,
        semester: semesterNum,
        examYear,
        curriculumCode,
        captchaToken: captcha.token,
        captchaAnswer: cleanCaptchaAns,
      });

      if (!res.found) {
        setLiveError(
          res.code === 'CAPTCHA_INVALID'
            ? isBN
              ? 'ক্যাপচা উত্তর সঠিক হয়নি। নতুন ক্যাপচা দিয়ে আবার চেষ্টা করুন।'
              : 'Incorrect security CAPTCHA answer. A new CAPTCHA has been loaded.'
            : res.message ||
              (isBN
                ? 'এই রোল, রেজিস্ট্রেশন, সেমিস্টার ও পরীক্ষার বছরের জন্য কোনো বোর্ড ফলাফল পাওয়া যায়নি।'
                : 'No board result found for the provided Roll, Registration No, Semester, and Exam Year.')
        );
        await loadCaptcha();
        return;
      }

      const syncedPayload = {
        rollNumber: res.rollNumber || cleanRoll,
        regNo: res.regNo || cleanReg,
        officialData: res.officialData,
        results: res.results || [],
      };
      setLiveResult(syncedPayload);
      onResultSynced?.({
        rollNumber: syncedPayload.rollNumber,
        results: syncedPayload.results,
        source: 'BTEB_LIVE',
      });
      // Refresh captcha for next check
      await loadCaptcha();
    } catch (err: any) {
      setLiveError(
        err?.message ||
          (isBN
            ? 'BTEB বোর্ড সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।'
            : 'Failed to connect to BTEB official result server.')
      );
      await loadCaptcha();
    } finally {
      setIsSearchingLive(false);
    }
  };

  const handleSavedLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedError('');
    const cleanRoll = extractNumericDigits(rollNo) || normalizeDigits(rollNo).trim();
    if (!cleanRoll) {
      setSavedError(isBN ? 'অনুগ্রহ করে রোল নম্বর লিখুন।' : 'Please enter a Roll Number.');
      return;
    }

    setIsSearchingSaved(true);
    try {
      const res = await lookupBoardResultByRoll(
        cleanRoll,
        savedSemFilter === 'ALL' ? '' : savedSemFilter,
        savedRegYear
      );
      setSavedResponse(res);
      if (res.found) {
        onResultSynced?.({
          rollNumber: res.rollNumber,
          results: res.results,
          source: 'LOCAL_DB',
        });
      }
    } catch (err: any) {
      setSavedError(
        err?.message ||
          (isBN ? 'পোর্টাল ডাটাবেজে ফলাফল খোঁজা যায়নি।' : 'Failed to search portal results.')
      );
    } finally {
      setIsSearchingSaved(false);
    }
  };

  const selectedCurriculumObj = curriculums.find((c) => c.curriculumCode === curriculumCode);
  const maxSem = Math.min(8, Math.max(1, Number(selectedCurriculumObj?.totalSemesters || 8)));

  const cardContainerClass = isGuestView
    ? 'rounded-3xl border border-slate-800/80 bg-[#080c18]/92 backdrop-blur-xl p-6 sm:p-7 shadow-2xl text-white'
    : 'rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/50 via-white to-white p-5 sm:p-6 shadow-sm dark:border-emerald-900/40 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900';

  const inputClass = isGuestView
    ? 'w-full rounded-xl border border-slate-700/80 bg-[#0e1526] px-3 py-2.5 text-xs font-semibold text-white placeholder-slate-500 outline-none focus:border-emerald-500 transition'
    : 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white transition';

  const labelClass = isGuestView
    ? 'block text-[11px] font-bold text-slate-300 mb-1'
    : 'block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1';

  return (
    <div className="space-y-5">
      <div className={cardContainerClass}>
        {/* Top Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/60 dark:border-slate-800 pb-4 mb-5">
          <div>
            {isGuestView && onBackToAuth && (
              <button
                type="button"
                onClick={onBackToAuth}
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{isBN ? 'লগইন পেজে ফিরুন' : 'Back to Login'}</span>
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25 shrink-0">
                <Globe className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2
                  className={`text-base sm:text-lg font-extrabold tracking-tight ${
                    isGuestView ? 'text-white' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {isBN
                    ? 'বোর্ড রেজাল্ট ও ট্রান্সক্রিপ্ট চেকার (BTEB Live)'
                    : 'BTEB Board Result & Transcript Checker'}
                </h2>
                <p className={`text-[11px] ${isGuestView ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isBN
                    ? 'সরাসরি বাংলাদেশ কারিগরি শিক্ষা বোর্ড (result.bteb.gov.bd) থেকে রেজাল্ট দেখুন এবং প্রোফাইলে অটো-সেভ করুন।'
                    : 'Search official BTEB results directly inside this portal & auto-sync to student transcripts.'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switcher */}
            <div
              className={`flex items-center rounded-xl p-1 text-[11px] font-bold ${
                isGuestView
                  ? 'bg-[#0e1424] border border-slate-800'
                  : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setLookupMode('live')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  lookupMode === 'live'
                    ? 'bg-emerald-600 text-white shadow'
                    : isGuestView
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{isBN ? 'লাইভ BTEB সার্চ' : 'Live BTEB Search'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLookupMode('saved')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  lookupMode === 'saved'
                    ? 'bg-indigo-600 text-white shadow'
                    : isGuestView
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                <span>{isBN ? 'রোল দিয়ে কুইক সার্চ' : 'Saved Roll Lookup'}</span>
              </button>
            </div>

            <a
              href="https://result.bteb.gov.bd"
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition shrink-0 ${
                isGuestView
                  ? 'border-slate-700 bg-[#0e1526] text-emerald-400 hover:bg-slate-800'
                  : 'border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-emerald-300'
              }`}
            >
              <ExternalLink className="h-3 w-3" />
              <span>result.bteb.gov.bd</span>
            </a>
          </div>
        </div>

        {/* MODE 1: LIVE BTEB SEARCH */}
        {lookupMode === 'live' ? (
          <form onSubmit={handleLiveSearch} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className={labelClass}>
                  {isBN ? 'বোর্ড রোল নম্বর (৬ ডিজিট)' : 'Board Roll Number (6 digits)'}
                </label>
                <input
                  type="text"
                  required
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  placeholder="e.g. 841985"
                  className={`${inputClass} font-mono font-bold`}
                />
              </div>

              <div>
                <label className={labelClass}>
                  {isBN ? 'রেজিস্ট্রেশন নম্বর (৬ বা ১০ ডিজিট)' : 'Registration No (6 or 10 digits)'}
                </label>
                <input
                  type="text"
                  required
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                  placeholder="e.g. 1502234567"
                  className={`${inputClass} font-mono font-bold`}
                />
              </div>

              <div>
                <label className={labelClass}>
                  {isBN ? 'কারিকুলাম / প্রোগ্রাম' : 'Curriculum / Program'}
                </label>
                <select
                  value={curriculumCode}
                  onChange={(e) => setCurriculumCode(e.target.value)}
                  className={inputClass}
                >
                  {curriculums.map((c) => (
                    <option key={c.curriculumCode} value={c.curriculumCode}>
                      {c.curriculumName} ({c.curriculumCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>{isBN ? 'সেমিস্টার' : 'Semester'}</label>
                <select
                  value={semesterNum}
                  onChange={(e) => setSemesterNum(e.target.value)}
                  className={inputClass}
                >
                  {Array.from({ length: maxSem }, (_, idx) => {
                    const num = String(idx + 1);
                    return (
                      <option key={num} value={num}>
                        {SEMESTER_OPTIONS[idx] || `${num}th Semester`}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className={labelClass}>{isBN ? 'পরীক্ষার বছর' : 'Exam Year'}</label>
                <select
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  className={inputClass}
                >
                  {EXAM_YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Security CAPTCHA + Submit Row */}
            <div
              className={`flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                isGuestView
                  ? 'border-slate-800 bg-[#0d1324]'
                  : 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700">
                  {isLoadingCaptcha ? (
                    <div className="flex h-10 w-36 items-center justify-center text-[11px] font-semibold text-slate-500">
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      {isBN ? 'ক্যাপচা লোড হচ্ছে...' : 'Loading CAPTCHA...'}
                    </div>
                  ) : captcha?.image ? (
                    <img
                      src={captcha.image}
                      alt="BTEB Security CAPTCHA"
                      className="h-10 w-auto rounded object-contain"
                    />
                  ) : (
                    <span className="px-2 py-2 text-[11px] font-semibold text-rose-500">
                      {isBN ? 'ক্যাপচা লোড হয়নি' : 'CAPTCHA unavailable'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={loadCaptcha}
                    disabled={isLoadingCaptcha}
                    title={isBN ? 'নতুন ক্যাপচা আনুন' : 'Refresh CAPTCHA'}
                    className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isLoadingCaptcha ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="min-w-[180px] flex-1">
                  {captcha?.question && (
                    <div
                      className={`text-[10px] font-semibold mb-1 ${
                        isGuestView ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {captcha.question}
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                    placeholder={isBN ? 'ছবির অক্ষর বা উত্তর লিখুন' : 'Enter CAPTCHA as shown'}
                    className={`${inputClass} font-mono font-bold`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSearchingLive || isLoadingCaptcha}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer shrink-0"
              >
                {isSearchingLive ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>
                  {isSearchingLive
                    ? isBN
                      ? 'বোর্ড সার্ভার থেকে খুঁজছি...'
                      : 'Fetching from BTEB...'
                    : isBN
                    ? 'অফিশিয়াল রেজাল্ট দেখুন ও সেভ করুন'
                    : 'Get Official BTEB Result'}
                </span>
              </button>
            </div>

            {liveError && (
              <div
                className={`flex items-start gap-2 rounded-2xl border p-3.5 text-xs font-semibold ${
                  isGuestView
                    ? 'border-rose-800/80 bg-rose-950/60 text-rose-200'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{liveError}</span>
              </div>
            )}
          </form>
        ) : (
          /* MODE 2: QUICK SAVED ROLL LOOKUP */
          <div className="space-y-4">
            <form onSubmit={handleSavedLookup} className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 text-xs">
              <input
                type="text"
                required
                value={rollNo}
                onChange={(e) => setRollNo(e.target.value)}
                placeholder={isBN ? 'রোল নম্বর লিখুন (যেমন: 841985)' : 'Enter Roll Number (e.g. 841985)'}
                className={`${inputClass} font-mono font-bold`}
              />

              <select
                value={savedSemFilter}
                onChange={(e) => setSavedSemFilter(e.target.value)}
                className={inputClass}
              >
                <option value="ALL">{isBN ? 'সকল সেমিস্টার' : 'All Semesters'}</option>
                {SEMESTER_OPTIONS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>

              <select
                value={savedRegYear}
                onChange={(e) => setSavedRegYear(e.target.value)}
                className={inputClass}
              >
                <option value="2022">2022 Regulation</option>
                <option value="2016">2016 Regulation</option>
                <option value="2010">2010 Regulation</option>
              </select>

              <button
                type="submit"
                disabled={isSearchingSaved}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                <span>
                  {isSearchingSaved
                    ? isBN
                      ? 'খুঁজছি...'
                      : 'Checking...'
                    : isBN
                    ? 'সংরক্ষিত রেজাল্ট দেখুন'
                    : 'Check Saved Result'}
                </span>
              </button>
            </form>

            {savedError && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs font-semibold text-rose-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{savedError}</span>
              </div>
            )}

            {savedResponse && !savedResponse.found && (
              <div
                className={`flex flex-col gap-3 rounded-2xl border p-4 text-xs sm:flex-row sm:items-center sm:justify-between ${
                  isGuestView
                    ? 'border-amber-700/50 bg-amber-950/30 text-amber-200'
                    : 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                }`}
              >
                <div className="flex items-start gap-2">
                  <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                  <span>
                    {isBN
                      ? `রোল ${savedResponse.rollNumber} এর ফলাফল এখনো আমাদের পোর্টালে সংরক্ষিত নেই। পাশের "লাইভ BTEB সার্চ" থেকে রেজিস্ট্রেশন নম্বর ও ক্যাপচা দিয়ে সরাসরি বোর্ড থেকে আনতে পারেন!`
                      : `No saved result yet in campus DB for Roll ${savedResponse.rollNumber}. Fetch it live from official BTEB right now!`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setLookupMode('live')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isBN ? 'লাইভ BTEB থেকে আনুন' : 'Fetch Live from BTEB'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* LIVE OFFICIAL BTEB TRANSCRIPT DISPLAY */}
      {liveResult && liveResult.officialData && (
        <div
          className={`rounded-3xl border p-6 shadow-md space-y-5 ${
            isGuestView
              ? 'border-emerald-500/40 bg-[#080f1d] text-white'
              : 'border-emerald-200 bg-white dark:border-emerald-900/60 dark:bg-slate-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500">
                    OFFICIAL BTEB VERIFIED
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isBN ? 'পোর্টালে স্বয়ংক্রিয়ভাবে সংরক্ষিত' : 'Synced to Portal DB'}
                  </span>
                </div>
                <h3
                  className={`text-base font-extrabold mt-0.5 ${
                    isGuestView ? 'text-white' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {liveResult.officialData.student?.studentName || `Roll ${liveResult.rollNumber}`}
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  Roll: {liveResult.rollNumber} • Reg: {liveResult.regNo}
                  {liveResult.officialData.student?.technology?.name
                    ? ` • ${liveResult.officialData.student.technology.name}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const payload: BtebPrintPayload = {
                    campusName: systemSettings?.campusName || 'EduCampus Portal',
                    studentName: liveResult.officialData.student?.studentName || `Roll ${liveResult.rollNumber}`,
                    rollNumber: liveResult.rollNumber,
                    regNo: liveResult.regNo,
                    technology: liveResult.officialData.student?.technology?.name || '',
                    semesters: (liveResult.officialData.semesters || []).map((semObj: any) => {
                      const instName =
                        typeof semObj.institute === 'string'
                          ? semObj.institute
                          : semObj.institute?.name || semObj.meta?.instituteName || '';
                      const gpaVal = Number(semObj.gpa?.gpa ?? semObj.gpa?.gpaWithOptional ?? 0);
                      const gpaStatus = String(semObj.gpa?.status || (gpaVal > 0 ? 'PASSED' : 'REFERRED'));
                      const allSubs = [
                        ...(Array.isArray(semObj.subjects) ? semObj.subjects : []),
                        ...(Array.isArray(semObj.optionalSubjects) ? semObj.optionalSubjects : []),
                      ];
                      const historyGpas = Array.from({ length: 7 }, (_, i) => {
                        const v = Number(semObj.gpa?.[`gpa${i + 1}`]);
                        return Number.isFinite(v) && v > 0 ? { sem: i + 1, gpa: v } : null;
                      }).filter(Boolean) as Array<{ sem: number; gpa: number }>;

                      return {
                        semesterLabel:
                          SEMESTER_OPTIONS[Math.max(0, Math.min(7, (Number(semObj.semester) || 1) - 1))] ||
                          `Semester ${semObj.semester}`,
                        examYear: semObj.meta?.examYear || '',
                        instituteName: instName,
                        gpa: gpaVal,
                        status: gpaStatus,
                        historyGpas,
                        subjects: allSubs.map((sub: any) => ({
                          code: String(sub.subjectCode || '—'),
                          name: String(sub.subjectName || ''),
                          grade: String(sub.gradeLetter || '—'),
                          gradePoint:
                            sub.gradePoint !== undefined ? Number(sub.gradePoint).toFixed(2) : '—',
                          status: String(sub.gradeLetter || '').startsWith('F') ? 'Referred' : 'Passed',
                        })),
                      };
                    }),
                  };
                  const html = buildBtebTranscriptHtml(payload);
                  if (!printHtmlViaIframe(html)) {
                    downloadHtmlFile(`BTEB_Transcript_${liveResult.rollNumber}.html`, html);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isBN ? 'ট্রান্সক্রিপ্ট প্রিন্ট' : 'Print Transcript'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload: BtebPrintPayload = {
                    campusName: systemSettings?.campusName || 'EduCampus Portal',
                    studentName: liveResult.officialData.student?.studentName || `Roll ${liveResult.rollNumber}`,
                    rollNumber: liveResult.rollNumber,
                    regNo: liveResult.regNo,
                    technology: liveResult.officialData.student?.technology?.name || '',
                    semesters: (liveResult.officialData.semesters || []).map((semObj: any) => {
                      const instName =
                        typeof semObj.institute === 'string'
                          ? semObj.institute
                          : semObj.institute?.name || semObj.meta?.instituteName || '';
                      const gpaVal = Number(semObj.gpa?.gpa ?? semObj.gpa?.gpaWithOptional ?? 0);
                      const gpaStatus = String(semObj.gpa?.status || (gpaVal > 0 ? 'PASSED' : 'REFERRED'));
                      const allSubs = [
                        ...(Array.isArray(semObj.subjects) ? semObj.subjects : []),
                        ...(Array.isArray(semObj.optionalSubjects) ? semObj.optionalSubjects : []),
                      ];
                      const historyGpas = Array.from({ length: 7 }, (_, i) => {
                        const v = Number(semObj.gpa?.[`gpa${i + 1}`]);
                        return Number.isFinite(v) && v > 0 ? { sem: i + 1, gpa: v } : null;
                      }).filter(Boolean) as Array<{ sem: number; gpa: number }>;

                      return {
                        semesterLabel:
                          SEMESTER_OPTIONS[Math.max(0, Math.min(7, (Number(semObj.semester) || 1) - 1))] ||
                          `Semester ${semObj.semester}`,
                        examYear: semObj.meta?.examYear || '',
                        instituteName: instName,
                        gpa: gpaVal,
                        status: gpaStatus,
                        historyGpas,
                        subjects: allSubs.map((sub: any) => ({
                          code: String(sub.subjectCode || '—'),
                          name: String(sub.subjectName || ''),
                          grade: String(sub.gradeLetter || '—'),
                          gradePoint:
                            sub.gradePoint !== undefined ? Number(sub.gradePoint).toFixed(2) : '—',
                          status: String(sub.gradeLetter || '').startsWith('F') ? 'Referred' : 'Passed',
                        })),
                      };
                    }),
                  };
                  downloadBtebTranscriptPDF(payload);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-600/90 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isBN ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
              </button>
            </div>
          </div>

          {(liveResult.officialData.semesters || []).map((semObj: any, idx: number) => {
            const instName =
              typeof semObj.institute === 'string'
                ? semObj.institute
                : semObj.institute?.name || semObj.meta?.instituteName || '';
            const gpaVal = Number(semObj.gpa?.gpa ?? semObj.gpa?.gpaWithOptional ?? 0);
            const gpaStatus = String(semObj.gpa?.status || (gpaVal > 0 ? 'PASSED' : 'REFERRED'));
            const allSubs = [
              ...(Array.isArray(semObj.subjects) ? semObj.subjects : []),
              ...(Array.isArray(semObj.optionalSubjects) ? semObj.optionalSubjects : []),
            ];

            // Collect 1st-7th historical GPAs if provided by BTEB
            const historyGpas = Array.from({ length: 7 }, (_, i) => {
              const v = Number(semObj.gpa?.[`gpa${i + 1}`]);
              return Number.isFinite(v) && v > 0 ? { sem: i + 1, gpa: v } : null;
            }).filter(Boolean) as Array<{ sem: number; gpa: number }>;

            return (
              <div key={idx} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">
                      {SEMESTER_OPTIONS[Math.max(0, Math.min(7, (Number(semObj.semester) || 1) - 1))] ||
                        `Semester ${semObj.semester}`}
                      {semObj.meta?.examYear ? ` • Exam Year ${semObj.meta.examYear}` : ''}
                    </div>
                    {instName && <div className="text-xs text-slate-400">{instName}</div>}
                  </div>
                  <div
                    className={`rounded-2xl px-4 py-2 text-xs font-extrabold font-mono ${
                      gpaVal > 0 && !gpaStatus.toUpperCase().includes('FAIL') && !gpaStatus.toUpperCase().includes('REF')
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {gpaVal > 0 ? `GPA: ${gpaVal.toFixed(2)} (${gpaStatus})` : gpaStatus}
                  </div>
                </div>

                {historyGpas.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {historyGpas.map((h) => (
                      <div
                        key={h.sem}
                        className={`rounded-xl border px-3 py-1.5 text-[11px] font-mono font-bold ${
                          isGuestView
                            ? 'border-slate-800 bg-[#0d1527] text-indigo-300'
                            : 'border-indigo-200 bg-indigo-50/70 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300'
                        }`}
                      >
                        Sem {h.sem}: {h.gpa.toFixed(2)}
                      </div>
                    ))}
                  </div>
                )}

                {allSubs.length > 0 && (
                  <div className="overflow-x-auto rounded-2xl border border-slate-200/60 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead
                        className={
                          isGuestView
                            ? 'bg-[#0e1629] text-slate-300'
                            : 'bg-slate-50 text-slate-500 dark:bg-slate-800/70'
                        }
                      >
                        <tr>
                          <th className="p-3 font-semibold">{isBN ? 'বিষয় কোড ও নাম' : 'Subject Code & Name'}</th>
                          <th className="p-3 font-semibold">{isBN ? 'ক্রেডিট' : 'Credit'}</th>
                          <th className="p-3 font-semibold">{isBN ? 'মোট নম্বর' : 'Marks'}</th>
                          <th className="p-3 font-semibold">{isBN ? 'গ্রেড' : 'Grade'}</th>
                          <th className="p-3 font-semibold">{isBN ? 'জিপি' : 'GP'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800">
                        {allSubs.map((sub: any, sIdx: number) => (
                          <tr key={sIdx}>
                            <td className="p-3 font-semibold">
                              <span className="font-mono text-indigo-500 mr-1.5">{sub.subjectCode}</span>
                              {sub.subjectName || ''}
                            </td>
                            <td className="p-3 font-mono">{sub.creditHour ?? '—'}</td>
                            <td className="p-3 font-mono">{sub.totalMark ?? '—'}</td>
                            <td
                              className={`p-3 font-bold ${
                                String(sub.gradeLetter || '').startsWith('F')
                                  ? 'text-rose-500'
                                  : 'text-emerald-500'
                              }`}
                            >
                              {sub.gradeLetter || '—'}
                            </td>
                            <td className="p-3 font-mono font-bold">
                              {sub.gradePoint !== undefined ? Number(sub.gradePoint).toFixed(2) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SAVED DB LOOKUP RESULTS DISPLAY */}
      {lookupMode === 'saved' && savedResponse && savedResponse.found && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {isBN
                ? `রোল ${savedResponse.rollNumber} এর জন্য ${savedResponse.results.length} টি সেমিস্টারের ফলাফল পাওয়া গেছে।`
                : `Found ${savedResponse.results.length} synced semester result(s) for Roll ${savedResponse.rollNumber}.`}
            </span>
          </div>

          {isGuestView &&
            savedResponse.results.map((res) => (
              <div
                key={res.id}
                className="rounded-3xl border border-slate-800 bg-[#080f1d] p-5 text-white space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Award className="h-4 w-4 text-amber-400" />
                      <span>
                        {res.semester} • Roll {res.rollNumber}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {res.studentName} • {res.department} • {res.publishedDate}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold font-mono ${
                      Number(res.gpa) > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {Number(res.gpa) > 0 ? `GPA: ${Number(res.gpa).toFixed(2)}` : 'Referred / W/H'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0e1629] text-slate-300">
                      <tr>
                        <th className="p-2.5">Subject</th>
                        <th className="p-2.5">Credits</th>
                        <th className="p-2.5">Grade</th>
                        <th className="p-2.5">GP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {(res.subjectResults || []).map((sr, idx) => (
                        <tr key={idx}>
                          <td className="p-2.5 font-semibold">
                            {sr.subjectCode}: {sr.subjectName}
                          </td>
                          <td className="p-2.5 font-mono">{sr.credits}</td>
                          <td className="p-2.5 font-bold text-emerald-400">{sr.grade}</td>
                          <td className="p-2.5 font-mono">{Number(sr.gradePoint || 0).toFixed(2)}</td>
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
