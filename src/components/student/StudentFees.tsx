import React, { useState, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { FeeRecord } from '../../types';
import {
  SEMESTER_OPTIONS,
  extractSemesterNumber,
  matchesSemester,
  matchesStudent,
} from '../../utils/academicUtils';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Printer,
  FileCheck2,
  CreditCard,
  ShieldCheck,
  Send,
  Receipt,
} from 'lucide-react';
import { printDocumentWindow } from '../../utils/exportUtils';
import { escapeHtml } from '../../utils/reportPrintUtils';
import { FormFillupFeeChart } from '../common/FormFillupFeeChart';

function isFormFillupRecord(f: Pick<FeeRecord, 'id' | 'title'>): boolean {
  const title = String(f.title || '').toLowerCase();
  const id = String(f.id || '').toLowerCase();
  return (
    title.includes('form') ||
    title.includes('ফরম') ||
    id.includes('formfillup')
  );
}

function getCleanReceiptDisplay(receiptNo?: string | null): string {
  if (!receiptNo) return '';
  return String(receiptNo).replace(/^SUBMITTED:/i, '').trim();
}

function isStudentSubmitted(f?: FeeRecord | null): boolean {
  if (!f) return false;
  return f.status === 'PENDING' && String(f.receiptNo || '').startsWith('SUBMITTED:');
}

export const StudentFees: React.FC = () => {
  const { fees, payFee, submitOwnFeeProof, currentStudent, language } = useApp();
  const isBN = language === 'BN';

  const [selectedSemFilter, setSelectedSemFilter] = useState<string>('ALL');
  const [receiptModalFee, setReceiptModalFee] = useState<FeeRecord | null>(null);

  // Student submission form state
  const [submitCategory, setSubmitCategory] = useState<'SEMESTER_FEE' | 'FORM_FILLUP'>('SEMESTER_FEE');
  const [submitSemester, setSubmitSemester] = useState<string>(currentStudent.semester || '1st Semester');
  const [submitAmount, setSubmitAmount] = useState<string>('');
  const [submitReceiptNo, setSubmitReceiptNo] = useState<string>('');
  const [submitDate, setSubmitDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const submitFormRef = useRef<HTMLDivElement>(null);

  const handleUseChartAmount = (sem: string, amt: number) => {
    setSubmitCategory('FORM_FILLUP');
    setSubmitSemester(sem);
    if (amt > 0) setSubmitAmount(String(amt));
    submitFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // All fee & form fill-up records matching logged-in student
  const myRecords = useMemo(() => {
    return (fees || [])
      .filter((f) => matchesStudent(f, currentStudent))
      .sort(
        (a, b) =>
          (extractSemesterNumber(a.semester) ?? 99) -
          (extractSemesterNumber(b.semester) ?? 99)
      );
  }, [fees, currentStudent]);

  // Active semester records (for top summary cards)
  const activeSemesterLabel =
    selectedSemFilter !== 'ALL' ? selectedSemFilter : currentStudent.semester || '1st Semester';

  const activeSemFeeRecord = useMemo(
    () =>
      myRecords.find(
        (f) => matchesSemester(f.semester, activeSemesterLabel) && !isFormFillupRecord(f)
      ) || null,
    [myRecords, activeSemesterLabel]
  );

  const activeFormFillupRecord = useMemo(
    () =>
      myRecords.find(
        (f) => matchesSemester(f.semester, activeSemesterLabel) && isFormFillupRecord(f)
      ) || null,
    [myRecords, activeSemesterLabel]
  );

  const filteredRecords = useMemo(() => {
    if (selectedSemFilter === 'ALL') return myRecords;
    return myRecords.filter((f) => matchesSemester(f.semester, selectedSemFilter));
  }, [myRecords, selectedSemFilter]);

  const isSemFeeVerified = activeSemFeeRecord?.status === 'PAID';
  const isFormVerified = activeFormFillupRecord?.status === 'PAID';
  const isFullyCleared = Boolean(isSemFeeVerified && isFormVerified);

  const personalTotals = useMemo(() => {
    let paid = 0;
    let due = 0;
    let inReview = 0;
    for (const r of myRecords) {
      const amt = Math.max(0, Number(r.amount) || 0);
      if (r.status === 'PAID') paid += amt;
      else if (isStudentSubmitted(r)) inReview += amt;
      else due += amt;
    }
    return { paid, due, inReview };
  }, [myRecords]);

  const handleSelfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!submitReceiptNo.trim()) {
      setFeedback({
        type: 'error',
        text: isBN
          ? 'অনুগ্রহ করে ব্যাংক রসিদ / বিকাশ-নগদ TrxID অথবা ফরম ফিলাপ রেফারেন্স নম্বর লিখুন।'
          : 'Please enter your Bank Slip, bKash/Nagad TrxID, or Form Reference number.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await submitOwnFeeProof({
        category: submitCategory,
        semester: submitSemester,
        amount: Math.max(0, Number(submitAmount) || 0),
        receiptNo: submitReceiptNo.trim(),
        paidDate: submitDate,
      });
      setSubmitReceiptNo('');
      setFeedback({
        type: 'success',
        text: isBN
          ? `${submitSemester} এর ${
              submitCategory === 'FORM_FILLUP' ? 'ফরম ফিলাপ' : 'সেমিস্টার ফি'
            } তথ্য সফলভাবে জমা হয়েছে! অফিস ভেরিফাই করলে স্ট্যাটাস স্বয়ংক্রিয়ভাবে সবুজ (Cleared) হয়ে যাবে।`
          : `Your ${submitCategory === 'FORM_FILLUP' ? 'Form Fill-up' : 'Semester Fee'} proof for ${submitSemester} has been submitted for office verification!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text:
          err?.message ||
          (isBN ? 'তথ্য জমা দেওয়া যায়নি। আবার চেষ্টা করুন।' : 'Failed to submit confirmation.'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (rec: FeeRecord | null, type: 'fee' | 'form') => {
    if (!rec) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Clock className="h-3 w-3 text-slate-400" />
          {type === 'form'
            ? isBN
              ? 'ফরম ফিলাপ বাকি'
              : 'Not Completed'
            : isBN
            ? 'ফি তথ্য নেই / বকেয়া'
            : 'Not Recorded'}
        </span>
      );
    }

    if (rec.status === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          {type === 'form'
            ? isBN
              ? 'ফরম ফিলাপ সম্পন্ন'
              : 'Completed & Verified'
            : isBN
            ? 'ফি পরিশোধিত'
            : 'Paid & Verified'}
        </span>
      );
    }

    if (isStudentSubmitted(rec)) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
          <Clock className="h-3 w-3" />
          {isBN ? 'যাচাইয়ের অপেক্ষায়' : 'Submitted (Pending Review)'}
        </span>
      );
    }

    if (rec.status === 'OVERDUE') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[10px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
          <AlertCircle className="h-3 w-3" />
          {isBN ? 'মেয়াদোত্তীর্ণ / জরুরি' : 'Overdue'}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
        <Clock className="h-3 w-3" />
        {type === 'form'
          ? isBN
            ? 'ফরম ফিলাপ বকেয়া'
            : 'Pending Fill-up'
          : isBN
          ? 'ফি বকেয়া (Unpaid)'
          : 'Unpaid / Due'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'সেমিস্টার ফি ও ফরম ফিলাপ স্ট্যাটাস' : 'Semester Fee & Form Fill-up Status'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? `${currentStudent.name} (রোল: ${currentStudent.rollNumber || 'N/A'}) — আপনার সেমিস্টার ফি পরিশোধ ও ফরম ফিলাপ সম্পন্ন হয়েছে কিনা যাচাই করুন।`
              : `${currentStudent.name} (Roll: ${currentStudent.rollNumber || 'N/A'}) — Track whether your Semester Fee is paid and Board Form Fill-up is completed.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const rowsHtml = filteredRecords
              .map(
                (r) => `
                  <tr>
                    <td class="label-col">${escapeHtml(r.semester)} — ${escapeHtml(r.title)}</td>
                    <td class="value-col">৳${escapeHtml(r.amount)} • ${escapeHtml(r.status)} ${
                  getCleanReceiptDisplay(r.receiptNo) ? `(${escapeHtml(getCleanReceiptDisplay(r.receiptNo))})` : ''
                }</td>
                  </tr>`
              )
              .join('');
            const html = `
              <div class="header-bar">
                <div class="header-left">
                  <h1>Semester Fee & Form Fill-up Clearance</h1>
                  <p>${escapeHtml(currentStudent.name)} • Roll: ${escapeHtml(currentStudent.rollNumber || 'N/A')} • ${escapeHtml(activeSemesterLabel)}</p>
                </div>
                <div class="header-badge">${isFullyCleared ? 'CLEARED' : 'STATUS REPORT'}</div>
              </div>
              <div class="card-section">
                <div class="card-header"><span>Active Semester Summary</span><span>${escapeHtml(activeSemesterLabel)}</span></div>
                <table class="details-table">
                  <tr><td class="label-col">Semester Fee Status</td><td class="value-col">${isSemFeeVerified ? 'Verified / Paid' : 'Pending / Unpaid'}</td></tr>
                  <tr><td class="label-col">Form Fill-up Status</td><td class="value-col">${isFormVerified ? 'Completed / Verified' : 'Pending'}</td></tr>
                  ${rowsHtml}
                </table>
              </div>
              <div class="footer-stamp">
                <div class="security-block">Generated: ${new Date().toLocaleDateString()}<br/>EduCampus Academic & Accounts Portal</div>
                <div class="signature-block"><div class="sig-line">Accounts / Registrar Office</div></div>
              </div>`;
            printDocumentWindow(`Clearance_Summary_${currentStudent.rollNumber || 'Student'}`, html);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 transition cursor-pointer shrink-0"
        >
          <Printer className="h-4 w-4" />
          <span>{isBN ? 'ক্লিয়ারেন্স স্ট্যাটাস প্রিন্ট' : 'Print Clearance Summary'}</span>
        </button>
      </div>

      {/* 3 Status Summary Cards for Active Semester */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card 1: Semester Fee Status */}
        <div
          className={`rounded-3xl border p-5 shadow-sm transition ${
            isSemFeeVerified
              ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20'
              : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl shrink-0 ${
                  isSemFeeVerified
                    ? 'bg-emerald-600 text-white'
                    : 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-400'
                }`}
              >
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  {activeSemesterLabel}
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isBN ? 'সেমিস্টার ফি স্ট্যাটাস' : 'Semester Fee Status'}
                </h2>
              </div>
            </div>
            {renderStatusBadge(activeSemFeeRecord, 'fee')}
          </div>

          <div className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200/60 dark:border-slate-800 pt-3">
            <div className="flex justify-between">
              <span className="text-slate-400">{isBN ? 'নির্ধারিত / জমাকৃত পরিমাণ' : 'Fee Amount'}:</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {activeSemFeeRecord ? `৳${activeSemFeeRecord.amount}` : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{isBN ? 'রসিদ / TrxID' : 'Slip / Receipt'}:</span>
              <span className="font-mono font-semibold">
                {getCleanReceiptDisplay(activeSemFeeRecord?.receiptNo) || '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{isBN ? 'তারিখ' : 'Date'}:</span>
              <span className="font-mono">
                {activeSemFeeRecord?.paidDate || activeSemFeeRecord?.dueDate || '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Form Fill-up Status */}
        <div
          className={`rounded-3xl border p-5 shadow-sm transition ${
            isFormVerified
              ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20'
              : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl shrink-0 ${
                  isFormVerified
                    ? 'bg-emerald-600 text-white'
                    : 'bg-violet-600/15 text-violet-600 dark:text-violet-400'
                }`}
              >
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  {activeSemesterLabel}
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isBN ? 'ফরম ফিলাপ স্ট্যাটাস' : 'Form Fill-up Status'}
                </h2>
              </div>
            </div>
            {renderStatusBadge(activeFormFillupRecord, 'form')}
          </div>

          <div className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200/60 dark:border-slate-800 pt-3">
            <div className="flex justify-between">
              <span className="text-slate-400">{isBN ? 'বোর্ড / ফরম ফি' : 'Form Fill-up Fee'}:</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {activeFormFillupRecord ? `৳${activeFormFillupRecord.amount}` : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{isBN ? 'ফরম রেফারেন্স / স্লিপ' : 'Form Slip / Ref'}:</span>
              <span className="font-mono font-semibold">
                {getCleanReceiptDisplay(activeFormFillupRecord?.receiptNo) || '—'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400">{isBN ? 'সম্পন্ন / শেষ তারিখ' : 'Date / Deadline'}:</span>
              <span className="font-mono">
                {activeFormFillupRecord?.paidDate || activeFormFillupRecord?.dueDate || '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Overall Exam / Admit Card Clearance */}
        <div
          className={`rounded-3xl border p-5 shadow-sm transition ${
            isFullyCleared
              ? 'border-emerald-300 bg-gradient-to-br from-emerald-500/15 via-white to-white dark:border-emerald-800 dark:from-emerald-950/50 dark:via-slate-900 dark:to-slate-900'
              : 'border-amber-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl shrink-0 ${
                  isFullyCleared
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}
              >
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase">
                  {activeSemesterLabel}
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isBN ? 'পরীক্ষার ক্লিয়ারেন্স' : 'Exam & Admit Clearance'}
                </h2>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-200/60 dark:border-slate-800 pt-3">
            {isFullyCleared ? (
              <div className="space-y-1 text-xs">
                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                  {isBN
                    ? '✓ সেমিস্টার ফি ও ফরম ফিলাপ দুটোই সঠিকভাবে সম্পন্ন হয়েছে!'
                    : '✓ Both Semester Fee & Form Fill-up are Verified!'}
                </div>
                <p className="text-[11px] text-slate-500">
                  {isBN
                    ? 'আপনি চূড়ান্ত সেমিস্টার পরীক্ষায় অংশগ্রহণের জন্য সম্পূর্ণ যোগ্য।'
                    : 'You are cleared to sit for final semester examinations.'}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-amber-600 dark:text-amber-400">
                  {isBN ? 'ক্লিয়ারেন্স এখনো অসম্পূর্ণ' : 'Clearance Pending'}
                </div>
                <ul className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <li>
                    • {isBN ? 'সেমিস্টার ফি:' : 'Semester Fee:'}{' '}
                    <strong className={isSemFeeVerified ? 'text-emerald-600' : 'text-rose-500'}>
                      {isSemFeeVerified
                        ? isBN ? 'জমা হয়েছে ✓' : 'Paid ✓'
                        : isStudentSubmitted(activeSemFeeRecord)
                        ? isBN ? 'অফিস যাচাই বাকি' : 'Awaiting Verification'
                        : isBN ? 'বাকি / জমা হয়নি' : 'Pending'}
                    </strong>
                  </li>
                  <li>
                    • {isBN ? 'ফরম ফিলাপ:' : 'Form Fill-up:'}{' '}
                    <strong className={isFormVerified ? 'text-emerald-600' : 'text-rose-500'}>
                      {isFormVerified
                        ? isBN ? 'সম্পন্ন হয়েছে ✓' : 'Completed ✓'
                        : isStudentSubmitted(activeFormFillupRecord)
                        ? isBN ? 'অফিস যাচাই বাকি' : 'Awaiting Verification'
                        : isBN ? 'সম্পন্ন হয়নি' : 'Not Completed'}
                    </strong>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Board Form Fill-up & Referred Fee Chart (1st - 8th Semester) */}
      <FormFillupFeeChart mode="STUDENT" onUseAmount={handleUseChartAmount} />

      {/* 1st - 8th Semester Overview Grid */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBN
                ? 'সকল সেমিস্টারের ফি ও ফরম ফিলাপ অবস্থা (১ম – ৮ম সেমিস্টার)'
                : 'Semester-by-Semester Fee & Form Fill-up Checklist (1st – 8th)'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {isBN
                ? 'যেকোনো সেমিস্টারে ক্লিক করে বিস্তারিত অবস্থা ও টাকার হিসাব দেখুন'
                : 'Click any semester card to inspect its exact fee & Form Fill-up details'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono font-bold text-emerald-600 dark:text-emerald-300">
              {isBN ? 'পরিশোধিত:' : 'Paid:'} ৳{personalTotals.paid.toLocaleString('en-US')}
            </span>
            {personalTotals.inReview > 0 && (
              <span className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 font-mono font-bold text-indigo-600 dark:text-indigo-300">
                {isBN ? 'যাচাই বাকি:' : 'Review:'} ৳{personalTotals.inReview.toLocaleString('en-US')}
              </span>
            )}
            <span className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 font-mono font-bold text-amber-600 dark:text-amber-300">
              {isBN ? 'বকেয়া:' : 'Due:'} ৳{personalTotals.due.toLocaleString('en-US')}
            </span>
            <button
              type="button"
              onClick={() => setSelectedSemFilter('ALL')}
              className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                selectedSemFilter === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isBN ? 'সব সেমিস্টার' : 'All Semesters'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {SEMESTER_OPTIONS.map((sem) => {
            const semFee = myRecords.find(
              (f) => matchesSemester(f.semester, sem) && !isFormFillupRecord(f)
            );
            const formRec = myRecords.find(
              (f) => matchesSemester(f.semester, sem) && isFormFillupRecord(f)
            );
            const isSelected = selectedSemFilter === sem;
            const bothPaid = semFee?.status === 'PAID' && formRec?.status === 'PAID';

            return (
              <button
                key={sem}
                type="button"
                onClick={() => setSelectedSemFilter(isSelected ? 'ALL' : sem)}
                className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950/50'
                    : bothPaid
                    ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-400 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                    : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="text-[11px] font-extrabold text-slate-800 dark:text-white">
                  {sem.replace(' Semester', ' Sem')}
                </div>
                    <div className="mt-2 space-y-1 text-[10px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-400">{isBN ? 'ফি' : 'Fee'}:</span>
                        <span
                          className={`font-mono font-bold ${
                            semFee?.status === 'PAID'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isStudentSubmitted(semFee)
                              ? 'text-indigo-500'
                              : semFee
                              ? 'text-amber-600'
                              : 'text-slate-400'
                          }`}
                        >
                          {semFee?.status === 'PAID'
                            ? `৳${semFee.amount} ✓`
                            : isStudentSubmitted(semFee)
                            ? `৳${semFee?.amount}`
                            : semFee
                            ? `৳${semFee.amount}`
                            : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-400">{isBN ? 'ফরম' : 'Form'}:</span>
                        <span
                          className={`font-mono font-bold ${
                            formRec?.status === 'PAID'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isStudentSubmitted(formRec)
                              ? 'text-indigo-500'
                              : formRec
                              ? 'text-amber-600'
                              : 'text-slate-400'
                          }`}
                        >
                          {formRec?.status === 'PAID'
                            ? `৳${formRec.amount} ✓`
                            : isStudentSubmitted(formRec)
                            ? `৳${formRec?.amount}`
                            : formRec
                            ? `৳${formRec.amount}`
                            : '—'}
                        </span>
                      </div>
                    </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Student Submission Box: Submit Semester Fee Slip or Form Fill-up Confirmation */}
      <div
        ref={submitFormRef}
        className="rounded-3xl border border-indigo-200/80 bg-white p-5 shadow-sm dark:border-indigo-900/40 dark:bg-slate-900"
      >
        <div className="mb-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>
              {isBN
                ? 'সেমিস্টার ফি রসিদ / ফরম ফিলাপ কনফার্মেশন জমা দিন'
                : 'Submit Semester Fee Slip / Form Fill-up Confirmation'}
            </span>
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isBN
              ? 'আপনি ব্যাংকে বা অনলাইনে সেমিস্টার ফি / ফরম ফিলাপ করে থাকলে রসিদ বা TrxID নম্বর এখানে জমা দিন যেন অফিস যাচাই করে স্ট্যাটাস হালনাগাদ করতে পারে।'
              : 'Already paid at bank/bKash or completed form fill-up? Submit your slip or reference ID so the office can verify & clear your status.'}
          </p>
        </div>

        {feedback && (
          <div
            className={`mb-4 flex items-start gap-2 rounded-2xl border p-3 text-xs font-semibold ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <form onSubmit={handleSelfSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'ধরন নির্বাচন করুন' : 'Record Type'}
            </label>
            <select
              value={submitCategory}
              onChange={(e) =>
                setSubmitCategory(e.target.value as 'SEMESTER_FEE' | 'FORM_FILLUP')
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="SEMESTER_FEE">
                {isBN ? 'সেমিস্টার ফি (Semester Fee)' : 'Semester Fee'}
              </option>
              <option value="FORM_FILLUP">
                {isBN ? 'ফরম ফিলাপ (Form Fill-up)' : 'Board Form Fill-up'}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'সেমিস্টার' : 'Semester'}
            </label>
            <select
              value={submitSemester}
              onChange={(e) => setSubmitSemester(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT ৳)'}
            </label>
            <input
              type="number"
              min={0}
              required
              value={submitAmount}
              onChange={(e) => setSubmitAmount(e.target.value)}
              placeholder="e.g. 1500"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'রসিদ / TrxID / ফরম নং' : 'Bank Slip / TrxID / Form Ref'}
            </label>
            <input
              type="text"
              required
              value={submitReceiptNo}
              onChange={(e) => setSubmitReceiptNo(e.target.value)}
              placeholder="e.g. SLIP-841985"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'জমা দেওয়ার তারিখ' : 'Payment / Submit Date'}
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={submitDate}
                onChange={(e) => setSubmitDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition cursor-pointer shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isBN ? 'জমা দিন' : 'Submit'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Detailed Semester Fee & Form Fill-up Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isBN
              ? `বিস্তারিত সেমিস্টার ফি ও ফরম ফিলাপ রেকর্ড (${filteredRecords.length})`
              : `Detailed Semester Fee & Form Fill-up Records (${filteredRecords.length})`}
          </h3>
          {selectedSemFilter !== 'ALL' && (
            <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {selectedSemFilter}
            </span>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <FileCheck2 className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            {isBN
              ? `${
                  selectedSemFilter === 'ALL' ? 'আপনার রোলের' : selectedSemFilter + ' এর'
                } জন্য এখনো কোনো সেমিস্টার ফি বা ফরম ফিলাপ রেকর্ড অফিস থেকে এন্ট্রি করা হয়নি। আপনি চাইলে উপরের ফর্ম থেকে আপনার ফি রসিদ বা ফরম ফিলাপ তথ্য জমা দিতে পারেন।`
              : `No Semester Fee or Form Fill-up records assigned yet for ${
                  selectedSemFilter === 'ALL' ? `Roll ${currentStudent.rollNumber || 'N/A'}` : selectedSemFilter
                }. You can submit your payment slip or form fill-up reference above.`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="p-4 font-semibold">{isBN ? 'বিষয় / ধরন' : 'Category / Title'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'সেমিস্টার' : 'Semester'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'পরিমাণ' : 'Amount'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'তারিখ / শেষ সময়' : 'Date / Due Date'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'রসিদ / স্লিপ নং' : 'Slip / Ref No'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'স্ট্যাটাস' : 'Status'}</th>
                  <th className="p-4 font-semibold text-right">{isBN ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredRecords.map((f) => {
                  const isForm = isFormFillupRecord(f);
                  const cleanReceipt = getCleanReceiptDisplay(f.receiptNo);
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                      <td className="p-4 font-bold text-slate-900 dark:text-white">
                        {isForm
                          ? isBN
                            ? 'বোর্ড / সেমিস্টার ফরম ফিলাপ'
                            : 'Form Fill-up'
                          : isBN
                          ? 'সেমিস্টার ফি'
                          : f.title || 'Semester Fee'}
                      </td>
                      <td className="p-4 font-semibold text-slate-700 dark:text-slate-300">
                        {f.semester}
                      </td>
                      <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">
                        ৳{f.amount}
                      </td>
                      <td className="p-4 text-slate-500 font-mono">
                        {f.paidDate || f.dueDate}
                      </td>
                      <td className="p-4 font-mono text-slate-600 dark:text-slate-300">
                        {cleanReceipt || '—'}
                      </td>
                      <td className="p-4">{renderStatusBadge(f, isForm ? 'form' : 'fee')}</td>
                      <td className="p-4 text-right">
                        {f.status === 'PAID' ? (
                          <button
                            type="button"
                            onClick={() => setReceiptModalFee(f)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>{isBN ? 'ক্লিয়ারেন্স রসিদ' : 'View Slip'}</span>
                          </button>
                        ) : isStudentSubmitted(f) ? (
                          <span className="text-[11px] font-semibold text-indigo-500">
                            {isBN ? 'যাচাই প্রক্রিয়াধীন' : 'Pending Verification'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => payFee(f.id)}
                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 shadow-sm cursor-pointer transition"
                          >
                            {isForm
                              ? isBN
                                ? 'ফরম ফিলাপ কনফার্ম করুন'
                                : 'Confirm Form Fill-up'
                              : isBN
                              ? `ফি পে করুন (৳${f.amount})`
                              : `Pay Fee (৳${f.amount})`}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Verification / Clearance Receipt Modal */}
      {receiptModalFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-white">
            <div className="border-b border-dashed border-slate-200 pb-4 text-center dark:border-slate-800">
              <div className="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {isBN ? 'অফিশিয়াল ক্লিয়ারেন্স স্লিপ' : 'Official Clearance Slip'}
              </div>
              <div className="text-[10px] text-slate-400">
                {isFormFillupRecord(receiptModalFee)
                  ? isBN
                    ? 'সেমিস্টার / বোর্ড ফরম ফিলাপ ভেরিফাইড'
                    : 'Form Fill-up Verification Voucher'
                  : isBN
                  ? 'সেমিস্টার ফি পরিশোধিত ভাউচার'
                  : 'Semester Fee Verification Voucher'}
              </div>
              <div className="mt-2 font-mono text-xs font-bold">
                {getCleanReceiptDisplay(receiptModalFee.receiptNo) || 'VERIFIED'}
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'শিক্ষার্থী' : 'Student'}</span>
                <span className="font-bold">{currentStudent.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'রোল নং' : 'Roll Number'}</span>
                <span className="font-mono">{currentStudent.rollNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'সেমিস্টার' : 'Semester'}</span>
                <span className="font-semibold">{receiptModalFee.semester}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'ধরন' : 'Category'}</span>
                <span>{receiptModalFee.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'ভেরিফাই তারিখ' : 'Verified Date'}</span>
                <span className="font-mono">{receiptModalFee.paidDate || receiptModalFee.dueDate}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-bold text-emerald-600 dark:border-slate-800">
                <span>{isBN ? 'মোট পরিমাণ' : 'Total Amount'}</span>
                <span>৳{receiptModalFee.amount}</span>
              </div>
            </div>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const html = `
                    <div class="header-bar">
                      <div class="header-left">
                        <h1>Official Clearance Slip</h1>
                        <p>${isFormFillupRecord(receiptModalFee) ? 'Form Fill-up Verification Voucher' : 'Semester Fee Verification Voucher'}</p>
                      </div>
                      <div class="header-badge">${escapeHtml(getCleanReceiptDisplay(receiptModalFee.receiptNo) || 'VERIFIED')}</div>
                    </div>
                    <div class="card-section">
                      <div class="card-header"><span>Payment & Verification Details</span><span>${escapeHtml(receiptModalFee.semester)}</span></div>
                      <table class="details-table">
                        <tr><td class="label-col">Student Name</td><td class="value-col">${escapeHtml(currentStudent.name)}</td></tr>
                        <tr><td class="label-col">Roll Number</td><td class="value-col">${escapeHtml(currentStudent.rollNumber)}</td></tr>
                        <tr><td class="label-col">Semester</td><td class="value-col">${escapeHtml(receiptModalFee.semester)}</td></tr>
                        <tr><td class="label-col">Category</td><td class="value-col">${escapeHtml(receiptModalFee.title)}</td></tr>
                        <tr><td class="label-col">Verified Date</td><td class="value-col">${escapeHtml(receiptModalFee.paidDate || receiptModalFee.dueDate)}</td></tr>
                        <tr><td class="label-col">Total Amount</td><td class="value-col">৳${escapeHtml(receiptModalFee.amount)}</td></tr>
                      </table>
                    </div>
                    <div class="footer-stamp">
                      <div class="security-block">Receipt: ${escapeHtml(getCleanReceiptDisplay(receiptModalFee.receiptNo) || 'VERIFIED')}<br/>Generated: ${new Date().toLocaleDateString()}</div>
                      <div class="signature-block"><div class="sig-line">Accounts Officer</div></div>
                    </div>`;
                  printDocumentWindow(`Clearance_Slip_${currentStudent.rollNumber || 'Fee'}`, html);
                }}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                {isBN ? 'প্রিন্ট' : 'Print'}
              </button>
              <button
                type="button"
                onClick={() => setReceiptModalFee(null)}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
              >
                {isBN ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
