import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Assignment } from '../../types';
import {
  matchesDepartment,
  matchesSemester,
  matchesStudent,
} from '../../utils/academicUtils';
import {
  Upload,
  CheckCircle2,
  X,
  Sparkles,
  FileText,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';

export const StudentAssignments: React.FC = () => {
  const { assignments, submissions, submitAssignment, currentStudent, language } = useApp();
  const isBN = language === 'BN';

  const [scope, setScope] = useState<'my_semester' | 'all_campus'>('my_semester');
  const [activeAsgModal, setActiveAsgModal] = useState<Assignment | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const visibleAssignments = useMemo(() => {
    if (scope === 'all_campus') return assignments || [];
    return (assignments || []).filter(
      (asg) =>
        matchesDepartment(asg.department, currentStudent.department) &&
        matchesSemester(asg.semester, currentStudent.semester)
    );
  }, [assignments, scope, currentStudent.department, currentStudent.semester]);

  const handleOpenModal = (asg: Assignment) => {
    setActiveAsgModal(asg);
    setFileName('');
    setFileSize('');
    setFileUrl('');
    setSubmitError('');
    setSubmittedSuccess(false);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const sizeKb = file.size / 1024;
    setFileSize(
      sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`
    );

    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFileUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setFileUrl('');
    }
  };

  const handleSubmitFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsgModal || !fileName.trim()) {
      setSubmitError(isBN ? 'অনুগ্রহ করে একটি ফাইল বা ফাইলের নাম দিন।' : 'Please select or name your file.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    try {
      await submitAssignment(
        activeAsgModal.id,
        fileName.trim(),
        fileSize || 'Attached File',
        fileUrl.trim() || '#'
      );
      setSubmittedSuccess(true);
      setTimeout(() => {
        setSubmittedSuccess(false);
        setActiveAsgModal(null);
      }, 1200);
    } catch (err: any) {
      setSubmitError(err?.message || (isBN ? 'জমা দিতে সমস্যা হয়েছে।' : 'Failed to submit assignment.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'অ্যাসাইনমেন্ট ও প্রজেক্ট জমাদান' : 'Assignments & Project Submissions'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? `${currentStudent.semester} এর নির্ধারিত অ্যাসাইনমেন্ট দেখুন, ফাইল আপলোড করুন এবং শিক্ষকের মূল্যায়ন দেখুন।`
              : `Tasks assigned to ${currentStudent.semester} (${currentStudent.department}). Upload solutions and track grades.`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setScope('my_semester')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              scope === 'my_semester'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isBN ? `আমার সেমিস্টার (${currentStudent.semester})` : `My Semester (${currentStudent.semester})`}
          </button>
          <button
            type="button"
            onClick={() => setScope('all_campus')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              scope === 'all_campus'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isBN ? 'সকল সেমিস্টার' : 'All'}
          </button>
        </div>
      </div>

      {/* Assignment List */}
      {visibleAssignments.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50">
          <FileText className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600 mb-2" />
          {isBN
            ? `${currentStudent.semester} এর জন্য এখনো কোনো অ্যাসাইনমেন্ট দেওয়া হয়নি।`
            : `No assignments posted for ${currentStudent.semester} yet.`}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleAssignments.map((asg) => {
            const mySubmission = (submissions || []).find(
              (s) => s.assignmentId === asg.id && matchesStudent(s, currentStudent)
            );

            return (
              <div
                key={asg.id}
                className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-mono">
                      {asg.subjectCode}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {asg.semester}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    {isBN ? 'জমা দেওয়ার শেষ সময়' : 'Due Date'}: {asg.dueDate}
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                  {asg.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {asg.description}
                </p>

                {asg.attachmentUrl && asg.attachmentUrl !== '#' && (
                  <a
                    href={asg.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{asg.attachmentName || (isBN ? 'নির্দেশিকা ফাইল খুলুন' : 'Open Assignment Resource')}</span>
                  </a>
                )}

                <div className="mt-4 flex flex-col justify-between gap-3 border-t border-slate-100 pt-3 text-xs sm:flex-row sm:items-center dark:border-slate-800">
                  <div className="text-slate-500 font-medium">
                    {isBN ? 'শিক্ষক' : 'Instructor'}: {asg.teacherName} •{' '}
                    {isBN ? 'সর্বোচ্চ নম্বর' : 'Max Score'}: {asg.maxMarks}
                  </div>

                  <div>
                    {mySubmission ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono text-slate-500">
                          📄 {mySubmission.fileName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {mySubmission.status === 'GRADED'
                            ? isBN
                              ? `মূল্যায়ন সম্পন্ন: ${mySubmission.marksObtained}/${asg.maxMarks}`
                              : `Graded: ${mySubmission.marksObtained}/${asg.maxMarks}`
                            : isBN
                            ? 'জমা দেওয়া হয়েছে'
                            : 'Submitted'}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenModal(asg)}
                        className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{isBN ? 'অ্যাসাইনমেন্ট জমা দিন' : 'Submit Assignment Solution'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Show feedback if graded */}
                {mySubmission?.teacherFeedback && (
                  <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-100 dark:border-slate-700">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">
                      {isBN ? 'শিক্ষকের মন্তব্য ও ফিডব্যাক:' : 'Faculty Feedback:'}
                    </span>{' '}
                    "{mySubmission.teacherFeedback}"
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      {activeAsgModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveAsgModal(null)}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isBN ? 'টাস্ক জমা দিন' : 'Submit Task'}: {activeAsgModal.title}
            </h3>

            <form onSubmit={handleSubmitFile} className="mt-4 space-y-3 text-xs">
              <label className="block rounded-2xl border-2 border-dashed border-slate-300 p-5 text-center dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 hover:border-indigo-500 transition cursor-pointer">
                <Upload className="mx-auto h-7 w-7 text-indigo-500" />
                <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {fileName
                    ? `✓ ${fileName} (${fileSize})`
                    : isBN
                    ? 'আপনার সমাধানের ফাইল (PDF/DOCX/ZIP/Image) সিলেক্ট করুন'
                    : 'Click to select your PDF, DOCX, ZIP, or image file'}
                </p>
                <span className="text-[10px] text-slate-400">
                  {isBN ? 'সরাসরি আপলোডের জন্য সর্বোচ্চ ২ মেগাবাইট' : 'Direct upload supported up to 2MB'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.zip,.png,.jpg,.jpeg,.txt"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'ফাইলের নাম' : 'File Name'}
                </label>
                <input
                  type="text"
                  required
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder={`${currentStudent.rollNumber || 'Roll'}_Solution.pdf`}
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'Google Drive / ডকুমেন্ট লিংক (ঐচ্ছিক)' : 'External Drive / Link URL (Optional)'}
                </label>
                <input
                  type="url"
                  value={fileUrl.startsWith('data:') ? '' : fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {submitError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4" />
                  <span>{submitError}</span>
                </div>
              )}

              {submittedSuccess && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Sparkles className="h-4 w-4" />
                  <span>{isBN ? 'অ্যাসাইনমেন্ট সফলভাবে জমা হয়েছে!' : 'Assignment submitted successfully!'}</span>
                </div>
              )}

              <div className="mt-4 flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveAsgModal(null)}
                  className="w-1/2 rounded-xl border py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isBN ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-1/2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? isBN
                      ? 'জমা হচ্ছে...'
                      : 'Submitting...'
                    : isBN
                    ? 'আপলোড ও সাবমিট'
                    : 'Upload & Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
