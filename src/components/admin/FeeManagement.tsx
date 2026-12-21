import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { FeeRecord } from '../../types';
import {
  SEMESTER_OPTIONS,
  normalizeDigits,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import {
  CheckCircle2,
  Printer,
  Plus,
  Trash2,
  Search,
  Users,
  AlertCircle,
  FileCheck2,
} from 'lucide-react';
import { printDocumentWindow } from '../../utils/exportUtils';
import { escapeHtml } from '../../utils/reportPrintUtils';
import { FormFillupFeeChart } from '../common/FormFillupFeeChart';

function isFormFillup(f: Pick<FeeRecord, 'id' | 'title'>): boolean {
  const title = String(f.title || '').toLowerCase();
  const id = String(f.id || '').toLowerCase();
  return title.includes('form') || title.includes('ফরম') || id.includes('formfillup');
}

function cleanReceipt(receiptNo?: string | null): string {
  if (!receiptNo) return '';
  return String(receiptNo).replace(/^SUBMITTED:/i, '').trim();
}

export const FeeManagement: React.FC = () => {
  const {
    fees,
    students,
    departments,
    payFee,
    upsertFeeRecord,
    bulkAssignFeeRecords,
    deleteFeeRecordItem,
    language,
  } = useApp();
  const isBN = language === 'BN';
  const deptOptions = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const [filter, setFilter] = useState<'ALL' | 'PAID' | 'PENDING' | 'OVERDUE'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [receiptModalFee, setReceiptModalFee] = useState<FeeRecord | null>(null);

  // Single student Semester Fee / Form Fill-up Entry State
  const [rollNumber, setRollNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [semester, setSemester] = useState<string>('1st Semester');
  const [feeType, setFeeType] = useState<'SEMESTER_FEE' | 'FORM_FILLUP'>('SEMESTER_FEE');
  const [amount, setAmount] = useState<string>('');
  const [status, setStatus] = useState<'PAID' | 'PENDING' | 'OVERDUE'>('PAID');
  const [receiptNo, setReceiptNo] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [isSaving, setIsSaving] = useState(false);

  // Bulk Assign State
  const [bulkDept, setBulkDept] = useState('ALL');
  const [bulkSem, setBulkSem] = useState<string>('1st Semester');
  const [bulkType, setBulkType] = useState<'SEMESTER_FEE' | 'FORM_FILLUP'>('SEMESTER_FEE');
  const [bulkAmount, setBulkAmount] = useState<string>('');
  const [bulkStatus, setBulkStatus] = useState<'PAID' | 'PENDING' | 'OVERDUE'>('PENDING');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanRoll = normalizeDigits(rollNumber).trim();
    if (!cleanRoll) {
      setFeedback({
        type: 'error',
        text: isBN ? 'শিক্ষার্থীর রোল নম্বর লিখুন।' : 'Please enter the student Roll Number.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const matched = (students || []).find(
        (s) => normalizeDigits(s.rollNumber).trim().toLowerCase() === cleanRoll.toLowerCase()
      );
      await upsertFeeRecord({
        studentId: matched?.id,
        studentName: matched?.name || studentName.trim() || `Roll ${cleanRoll}`,
        rollNumber: matched?.rollNumber || cleanRoll,
        department: matched?.department || deptOptions[0]?.name || 'General',
        semester,
        title: feeType === 'FORM_FILLUP' ? 'Form Fill-up' : 'Semester Fee',
        feeType,
        amount: Math.max(0, Number(amount) || 0),
        dueDate,
        status,
        receiptNo: receiptNo.trim() || undefined,
      });
      setRollNumber('');
      setStudentName('');
      setReceiptNo('');
      setFeedback({
        type: 'success',
        text: isBN
          ? `রোল ${cleanRoll} এর ${semester} (${
              feeType === 'FORM_FILLUP' ? 'ফরম ফিলাপ' : 'সেমিস্টার ফি'
            }) স্ট্যাটাস সফলভাবে সংরক্ষিত হয়েছে!`
          : `Saved ${feeType === 'FORM_FILLUP' ? 'Form Fill-up' : 'Semester Fee'} status for Roll ${cleanRoll} (${semester})!`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save fee record.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSaving(true);
    try {
      const res = await bulkAssignFeeRecords({
        department: bulkDept,
        semester: bulkSem,
        title: bulkType === 'FORM_FILLUP' ? 'Form Fill-up' : 'Semester Fee',
        amount: Math.max(0, Number(bulkAmount) || 0),
        dueDate,
        status: bulkStatus,
      });
      setFeedback({
        type: 'success',
        text: isBN
          ? `${bulkSem} এর মোট ${res.count} জন শিক্ষার্থীর জন্য ${
              bulkType === 'FORM_FILLUP' ? 'ফরম ফিলাপ' : 'সেমিস্টার ফি'
            } এন্ট্রি আপডেট করা হয়েছে।`
          : `Updated ${bulkType === 'FORM_FILLUP' ? 'Form Fill-up' : 'Semester Fee'} records for ${res.count} student(s) in ${bulkSem}.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Bulk assign failed.' });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredFees = useMemo(() => {
    const q = normalizeDigits(searchTerm).trim().toLowerCase();
    return (fees || []).filter((f) => {
      if (filter !== 'ALL' && f.status !== filter) return false;
      if (!q) return true;
      return (
        normalizeDigits(f.rollNumber || '').toLowerCase().includes(q) ||
        String(f.studentName || '').toLowerCase().includes(q) ||
        String(f.semester || '').toLowerCase().includes(q) ||
        String(f.title || '').toLowerCase().includes(q)
      );
    });
  }, [fees, filter, searchTerm]);

  const filterLabels = {
    ALL: isBN ? 'সকল' : 'ALL',
    PAID: isBN ? 'ভেরিফাইড / সম্পন্ন' : 'VERIFIED / PAID',
    PENDING: isBN ? 'অপেক্ষমাণ / বকেয়া' : 'PENDING',
    OVERDUE: isBN ? 'মেয়াদোত্তীর্ণ' : 'OVERDUE',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN
              ? 'সেমিস্টার ফি ও ফরম ফিলাপ যাচাই প্যানেল'
              : 'Semester Fee & Form Fill-up Verification'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'শিক্ষার্থীদের সেমিস্টার ফি পরিশোধ ও ফরম ফিলাপ স্ট্যাটাস এন্ট্রি দিন এবং জমাকৃত স্লিপ যাচাই করুন।'
              : 'Record, verify, and audit student Semester Fees and Board Form Fill-up completion across all semesters.'}
          </p>
        </div>

        {/* Filter buttons */}
        <div className="flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(['ALL', 'PAID', 'PENDING', 'OVERDUE'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === st
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {filterLabels[st]}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border p-3.5 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Board Form Fill-up & Referred Fee Chart (1st - 8th Semester) */}
      <FormFillupFeeChart mode="STAFF" />

      {/* Single Roll Update Form + Bulk Assign */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Individual Student Fee / Form Fill-up Update */}
        <form
          onSubmit={handleSaveSingle}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Plus className="h-4 w-4 text-indigo-600" />
            <span>
              {isBN
                ? 'একক শিক্ষার্থীর ফি / ফরম ফিলাপ স্ট্যাটাস সেট করুন'
                : 'Update Student Semester Fee / Form Fill-up'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
            <input
              type="text"
              required
              list="fee-student-rolls"
              value={rollNumber}
              onChange={(e) => {
                const v = e.target.value;
                setRollNumber(v);
                const found = (students || []).find(
                  (s) => normalizeDigits(s.rollNumber).toLowerCase() === normalizeDigits(v).toLowerCase()
                );
                if (found) {
                  setStudentName(found.name);
                  setSemester(found.semester);
                }
              }}
              placeholder={isBN ? 'রোল নম্বর (যেমন: 841985)' : 'Student Roll Number'}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <datalist id="fee-student-rolls">
              {(students || []).map((s) => (
                <option key={s.id} value={s.rollNumber}>
                  {s.name} ({s.semester})
                </option>
              ))}
            </datalist>

            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder={isBN ? 'শিক্ষার্থীর নাম (ঐচ্ছিক)' : 'Student Name (Optional)'}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <select
              value={feeType}
              onChange={(e) => setFeeType(e.target.value as 'SEMESTER_FEE' | 'FORM_FILLUP')}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="SEMESTER_FEE">
                {isBN ? 'সেমিস্টার ফি (Semester Fee)' : 'Semester Fee'}
              </option>
              <option value="FORM_FILLUP">
                {isBN ? 'ফরম ফিলাপ (Form Fill-up)' : 'Form Fill-up'}
              </option>
            </select>

            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={isBN ? 'টাকার পরিমাণ (৳)' : 'Amount (৳)'}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'PAID' | 'PENDING' | 'OVERDUE')}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="PAID">
                {isBN ? 'ভেরিফাইড / সম্পন্ন (PAID)' : 'Verified / Completed (PAID)'}
              </option>
              <option value="PENDING">
                {isBN ? 'বকেয়া / অপেক্ষমাণ (PENDING)' : 'Pending / Unpaid'}
              </option>
              <option value="OVERDUE">
                {isBN ? 'মেয়াদোত্তীর্ণ (OVERDUE)' : 'Overdue'}
              </option>
            </select>

            <input
              type="text"
              value={receiptNo}
              onChange={(e) => setReceiptNo(e.target.value)}
              placeholder={isBN ? 'রসিদ / ফরম রেফারেন্স নং' : 'Receipt / Slip Ref (Optional)'}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition cursor-pointer"
          >
            {isBN ? 'স্ট্যাটাস সংরক্ষণ ও পোর্টালে পাঠান' : 'Save & Sync Status'}
          </button>
        </form>

        {/* Bulk Assign by Department + Semester */}
        <form
          onSubmit={handleBulkAssign}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Users className="h-4 w-4 text-emerald-600" />
            <span>
              {isBN
                ? 'সম্পূর্ণ সেমিস্টার / ডিপার্টমেন্টে একসাথে এন্ট্রি পাঠান'
                : 'Bulk Assign to Semester / Department'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            {isBN
              ? 'উক্ত সেমিস্টারে নিবন্ধিত সকল শিক্ষার্থীর প্রোফাইলে সেমিস্টার ফি বা ফরম ফিলাপ স্ট্যাটাস এক ক্লিকে পাঠান।'
              : 'Push a Semester Fee or Form Fill-up checklist item to all registered students in the selected semester.'}
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
            <select
              value={bulkDept}
              onChange={(e) => setBulkDept(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">{isBN ? 'সকল বিভাগ' : 'All Departments'}</option>
              {deptOptions.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={bulkSem}
              onChange={(e) => setBulkSem(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>

            <select
              value={bulkType}
              onChange={(e) => setBulkType(e.target.value as 'SEMESTER_FEE' | 'FORM_FILLUP')}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="SEMESTER_FEE">
                {isBN ? 'সেমিস্টার ফি (Semester Fee)' : 'Semester Fee'}
              </option>
              <option value="FORM_FILLUP">
                {isBN ? 'ফরম ফিলাপ (Form Fill-up)' : 'Form Fill-up'}
              </option>
            </select>

            <input
              type="number"
              min={0}
              value={bulkAmount}
              onChange={(e) => setBulkAmount(e.target.value)}
              placeholder={isBN ? 'পরিমাণ (৳)' : 'Amount (৳)'}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono font-bold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as 'PAID' | 'PENDING' | 'OVERDUE')}
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="PENDING">
                {isBN ? 'বকেয়া / বাকি হিসেবে পাঠান (PENDING)' : 'Assign as Pending / Due'}
              </option>
              <option value="PAID">
                {isBN ? 'ভেরিফাইড / সম্পন্ন হিসেবে পাঠান (PAID)' : 'Assign as Verified / Paid'}
              </option>
            </select>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
          >
            {isBN ? 'সবার পোর্টালে ফি / ফরম ফিলাপ পাঠান' : 'Bulk Assign to Semester Students'}
          </button>
        </form>
      </div>

      {/* Fee & Form Fill-up Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {isBN
              ? `সকল সেমিস্টার ফি ও ফরম ফিলাপ রেকর্ড (${filteredFees.length})`
              : `Semester Fee & Form Fill-up Ledger (${filteredFees.length})`}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isBN ? 'রোল, নাম বা সেমিস্টার খুঁজুন...' : 'Search roll, name, semester...'}
              className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {filteredFees.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            <FileCheck2 className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            {isBN
              ? 'এখনো কোনো সেমিস্টার ফি বা ফরম ফিলাপ রেকর্ড নেই। উপর থেকে এন্ট্রি যোগ করুন।'
              : 'No Semester Fee or Form Fill-up records found yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="p-4 font-semibold">{isBN ? 'শিক্ষার্থীর নাম ও রোল' : 'Student Name & Roll'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'ধরন ও সেমিস্টার' : 'Type & Semester'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'পরিমাণ' : 'Amount'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'রসিদ / স্লিপ' : 'Receipt / Slip'}</th>
                  <th className="p-4 font-semibold">{isBN ? 'অবস্থা' : 'Status'}</th>
                  <th className="p-4 font-semibold text-right">{isBN ? 'পদক্ষেপ' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredFees.map((f) => {
                  const submittedByStudent =
                    f.status === 'PENDING' && String(f.receiptNo || '').startsWith('SUBMITTED:');
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-white">{f.studentName}</div>
                        <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                          {f.rollNumber} • {f.department}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {isFormFillup(f)
                            ? isBN
                              ? 'ফরম ফিলাপ (Form Fill-up)'
                              : 'Form Fill-up'
                            : isBN
                            ? 'সেমিস্টার ফি (Semester Fee)'
                            : f.title || 'Semester Fee'}
                        </div>
                        <div className="text-[11px] text-slate-400">{f.semester}</div>
                      </td>
                      <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">
                        ৳{f.amount}
                      </td>
                      <td className="p-4 font-mono text-slate-500">
                        {cleanReceipt(f.receiptNo) || '—'}
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            f.status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : submittedByStudent
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                              : f.status === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {f.status === 'PAID'
                            ? isBN
                              ? 'ভেরিফাইড / সম্পন্ন'
                              : 'VERIFIED'
                            : submittedByStudent
                            ? isBN
                              ? 'স্লিপ জমা হয়েছে (যাচাই করুন)'
                              : 'SUBMITTED (REVIEW)'
                            : f.status === 'OVERDUE'
                            ? isBN
                              ? 'মেয়াদোত্তীর্ণ'
                              : 'OVERDUE'
                            : isBN
                            ? 'বকেয়া'
                            : 'PENDING'}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {f.status === 'PAID' ? (
                            <button
                              type="button"
                              onClick={() => setReceiptModalFee(f)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>{isBN ? 'রসিদ' : 'Slip'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => payFee(f.id)}
                              className="rounded-xl bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                            >
                              {isBN ? 'ভেরিফাই ও ক্লিয়ার করুন' : 'Approve & Verify'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteFeeRecordItem(f.id)}
                            title={isBN ? 'মুছুন' : 'Delete'}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Receipt Modal */}
      {receiptModalFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-white">
            <div className="border-b border-dashed border-slate-200 pb-4 text-center dark:border-slate-800">
              <div className="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {isBN ? 'অফিশিয়াল ক্লিয়ারেন্স ভাউচার' : 'Official Clearance Voucher'}
              </div>
              <div className="mt-2 font-mono text-xs font-bold">
                {cleanReceipt(receiptModalFee.receiptNo) || 'VERIFIED'}
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'শিক্ষার্থী' : 'Student'}</span>
                <span className="font-bold">{receiptModalFee.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'রোল নম্বর' : 'Roll Number'}</span>
                <span className="font-mono">{receiptModalFee.rollNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'সেমিস্টার ও ধরন' : 'Semester & Type'}</span>
                <span>{receiptModalFee.semester} • {receiptModalFee.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isBN ? 'ভেরিফাই তারিখ' : 'Verified Date'}</span>
                <span>{receiptModalFee.paidDate || receiptModalFee.dueDate}</span>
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
                        <h1>Official Clearance Voucher</h1>
                        <p>Verified Semester Fee & Form Fill-up Record</p>
                      </div>
                      <div class="header-badge">${escapeHtml(cleanReceipt(receiptModalFee.receiptNo) || 'VERIFIED')}</div>
                    </div>
                    <div class="card-section">
                      <div class="card-header"><span>Voucher Summary</span><span>${escapeHtml(receiptModalFee.semester)}</span></div>
                      <table class="details-table">
                        <tr><td class="label-col">Student Name</td><td class="value-col">${escapeHtml(receiptModalFee.studentName)}</td></tr>
                        <tr><td class="label-col">Roll Number</td><td class="value-col">${escapeHtml(receiptModalFee.rollNumber)}</td></tr>
                        <tr><td class="label-col">Semester & Type</td><td class="value-col">${escapeHtml(receiptModalFee.semester)} • ${escapeHtml(receiptModalFee.title)}</td></tr>
                        <tr><td class="label-col">Verified Date</td><td class="value-col">${escapeHtml(receiptModalFee.paidDate || receiptModalFee.dueDate)}</td></tr>
                        <tr><td class="label-col">Total Amount</td><td class="value-col">৳${escapeHtml(receiptModalFee.amount)}</td></tr>
                      </table>
                    </div>
                    <div class="footer-stamp">
                      <div class="security-block">Receipt: ${escapeHtml(cleanReceipt(receiptModalFee.receiptNo) || 'VERIFIED')}<br/>Generated: ${new Date().toLocaleDateString()}</div>
                      <div class="signature-block"><div class="sig-line">Authorized Accounts Office</div></div>
                    </div>`;
                  printDocumentWindow(`Voucher_${receiptModalFee.rollNumber || 'Fee'}`, html);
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
