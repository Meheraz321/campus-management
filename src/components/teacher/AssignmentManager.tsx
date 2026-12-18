import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { AssignmentSubmission } from '../../types';
import {
  SEMESTER_OPTIONS,
  matchesDepartment,
  matchesSemester,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  FileText,
  Plus,
  X,
  Trash2,
  Download,
  Edit3,
  CheckCircle2,
  Clock,
} from 'lucide-react';

export const AssignmentManager: React.FC = () => {
  const {
    role,
    assignments,
    submissions,
    departments,
    subjects,
    addAssignment,
    deleteAssignment,
    gradeSubmission,
    currentTeacher,
    hodUser,
    principalUser,
    adminUser,
    language,
  } = useApp();

  const isBN = language === 'BN';
  const deptOptions = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const activeAuthor =
    role === 'TEACHER'
      ? currentTeacher
      : role === 'HOD'
      ? hodUser
      : role === 'PRINCIPAL'
      ? principalUser
      : adminUser;

  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<AssignmentSubmission | null>(null);
  const [selectedSubmMaxMarks, setSelectedSubmMaxMarks] = useState<number>(100);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const defaultAsgDept =
    activeAuthor?.department || deptOptions[0]?.name || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি';
  const initialAsgSub = useMemo(
    () => getBtebSubjectsFor(defaultAsgDept, '1st Semester')[0],
    [defaultAsgDept]
  );

  // Assignment Form State
  const [asgForm, setAsgForm] = useState({
    title: '',
    description: '',
    subjectCode: initialAsgSub?.code || '28511',
    subjectName: initialAsgSub?.name || 'Computer Office Application',
    department: defaultAsgDept,
    semester: '1st Semester',
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    maxMarks: 20,
    attachmentName: '',
    attachmentUrl: '',
  });

  const modalSubjectOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; label: string }>();
    getBtebSubjectsFor(asgForm.department, asgForm.semester).forEach((s) => {
      map.set(s.code, {
        code: s.code,
        name: s.name,
        label: `${s.code} — ${isBN ? s.nameBn : s.name} (${s.credits} Cr)`,
      });
    });
    (subjects || []).forEach((s) => {
      if (
        s.code &&
        matchesDepartment(s.department, asgForm.department) &&
        matchesSemester(s.semester, asgForm.semester) &&
        !map.has(s.code)
      ) {
        map.set(s.code, {
          code: s.code,
          name: s.name,
          label: `${s.code} — ${s.name}`,
        });
      }
    });
    return Array.from(map.values());
  }, [asgForm.department, asgForm.semester, subjects, isBN]);

  // Grading Form State
  const [gradeMarks, setGradeMarks] = useState<number>(18);
  const [gradeFeedback, setGradeFeedback] = useState<string>('');

  const filteredAssignments = useMemo(() => {
    return (assignments || []).filter(
      (asg) =>
        matchesDepartment(asg.department, deptFilter) &&
        matchesSemester(asg.semester, semesterFilter)
    );
  }, [assignments, deptFilter, semesterFilter]);

  const filteredAssignmentIds = useMemo(
    () => new Set(filteredAssignments.map((a) => a.id)),
    [filteredAssignments]
  );

  const visibleSubmissions = useMemo(() => {
    if (deptFilter === 'ALL' && semesterFilter === 'ALL') return submissions || [];
    return (submissions || []).filter((s) => filteredAssignmentIds.has(s.assignmentId));
  }, [submissions, deptFilter, semesterFilter, filteredAssignmentIds]);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asgForm.title.trim()) return;
    setIsSubmitting(true);
    try {
      await addAssignment({
        title: asgForm.title.trim(),
        description: asgForm.description.trim(),
        subjectCode: asgForm.subjectCode.trim().toUpperCase(),
        subjectName: asgForm.subjectName.trim(),
        teacherName: activeAuthor?.name || 'Faculty Instructor',
        teacherId: activeAuthor?.id || 'tch-1',
        department: asgForm.department,
        semester: asgForm.semester,
        dueDate: asgForm.dueDate,
        maxMarks: Number(asgForm.maxMarks) || 100,
        attachmentName: asgForm.attachmentName.trim() || undefined,
        attachmentType: 'pdf',
        attachmentUrl: asgForm.attachmentUrl.trim() || undefined,
      });
      setIsModalOpen(false);
      setAsgForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        attachmentName: '',
        attachmentUrl: '',
      }));
      setStatusMessage(
        isBN
          ? `অ্যাসাইনমেন্টটি সফলভাবে ${asgForm.semester} এর শিক্ষার্থীদের জন্য প্রকাশ করা হয়েছে!`
          : `Assignment published directly to ${asgForm.semester} students!`
      );
      setTimeout(() => setStatusMessage(''), 4000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenGradeModal = (subm: AssignmentSubmission) => {
    const parentAsg = (assignments || []).find((a) => a.id === subm.assignmentId);
    const maxM = parentAsg?.maxMarks || 100;
    setSelectedSubmission(subm);
    setSelectedSubmMaxMarks(maxM);
    setGradeMarks(
      typeof subm.marksObtained === 'number' ? subm.marksObtained : Math.round(maxM * 0.85)
    );
    setGradeFeedback(
      subm.teacherFeedback ||
        (isBN ? 'চমৎকার সমাধান ও উপস্থাপনা।' : 'Good effort! Well-structured submission.')
    );
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubmission) return;
    await gradeSubmission(selectedSubmission.id, Number(gradeMarks), gradeFeedback);
    setSelectedSubmission(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'অ্যাসাইনমেন্ট ও প্রোজেক্ট মূল্যায়ন' : 'Assignments & Project Submissions'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'বিভাগ ও সেমিস্টার নির্বাচন করে অ্যাসাইনমেন্ট প্রকাশ করুন; শুধুমাত্র নির্ধারিত সেমিস্টারের শিক্ষার্থীরাই এটি পাবে এবং জমা দিতে পারবে।'
              : 'Publish tasks targeted by department & semester, download student work, and grade submissions.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{isBN ? 'নতুন অ্যাসাইনমেন্ট তৈরি করুন' : 'Create New Assignment'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
          {isBN ? 'সেমিস্টার ও বিভাগ ফিল্টার:' : 'Filter by Department & Semester:'}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">{isBN ? 'সকল বিভাগ' : 'All Departments'}</option>
            {deptOptions.map((d) => (
              <option key={d.id} value={d.name}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Active Assignments */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <FileText className="h-4 w-4 text-emerald-600" />
          <span>
            {isBN
              ? `কোর্স অ্যাসাইনমেন্ট তালিকা (${filteredAssignments.length})`
              : `Course Assignments (${filteredAssignments.length})`}
          </span>
        </h2>

        {filteredAssignments.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50">
            {isBN
              ? 'এই সেমিস্টার বা বিভাগে এখনো কোনো অ্যাসাইনমেন্ট দেওয়া হয়নি।'
              : 'No assignments created for this department/semester yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredAssignments.map((asg) => {
              const subCount = (submissions || []).filter((s) => s.assignmentId === asg.id).length;
              return (
                <div
                  key={asg.id}
                  className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        {asg.subjectCode}
                      </span>
                      <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {asg.semester}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-400">
                        {isBN ? 'শেষ সময়' : 'Due'}: {asg.dueDate}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteAssignment(asg.id)}
                        title={isBN ? 'অ্যাসাইনমেন্ট মুছুন' : 'Delete Assignment'}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                    {asg.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {asg.description}
                  </p>
                  <div className="mt-1.5 text-[11px] text-slate-400">{asg.department}</div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800 font-semibold">
                    <span className="text-slate-500">
                      {isBN ? 'সর্বোচ্চ নম্বর' : 'Max Score'}: {asg.maxMarks} •{' '}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {subCount} {isBN ? 'টি জমা' : 'Submitted'}
                      </span>
                    </span>
                    <span className="text-indigo-600 dark:text-indigo-400">{asg.subjectName}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Student Submissions List */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          {isBN
            ? `শিক্ষার্থীদের জমাকৃত সমাধানসমূহ (${visibleSubmissions.length})`
            : `Student Submissions Log (${visibleSubmissions.length})`}
        </h2>

        {visibleSubmissions.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            <Clock className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600 mb-2" />
            {isBN
              ? 'এখনো কোনো শিক্ষার্থী অ্যাসাইনমেন্ট জমা দেয়নি।'
              : 'No student submissions received yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleSubmissions.map((subm) => {
              const parentAsg = (assignments || []).find((a) => a.id === subm.assignmentId);
              const maxMarks = parentAsg?.maxMarks || 100;
              const hasDownloadableFile = Boolean(subm.fileUrl && subm.fileUrl !== '#');

              return (
                <div
                  key={subm.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">
                        {subm.studentName}
                      </span>
                      <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                        ({subm.rollNumber})
                      </span>
                      {parentAsg && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          {parentAsg.subjectCode} • {parentAsg.title}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        📄 {subm.fileName} ({subm.fileSize})
                      </span>
                      {hasDownloadableFile && (
                        <a
                          href={subm.fileUrl}
                          download={subm.fileName}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
                        >
                          <Download className="h-3 w-3" />
                          {isBN ? 'ফাইল দেখুন' : 'Open File'}
                        </a>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {isBN ? 'জমাদান' : 'Submitted'}: {subm.submittedAt}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {subm.status === 'GRADED' ? (
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            {isBN ? 'নম্বর' : 'Score'}: {subm.marksObtained}/{maxMarks}
                          </span>
                          {subm.teacherFeedback && (
                            <div className="text-[10px] text-slate-400 mt-1">
                              "{subm.teacherFeedback}"
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenGradeModal(subm)}
                          title={isBN ? 'নম্বর পরিবর্তন করুন' : 'Edit Grade'}
                          className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenGradeModal(subm)}
                        className="rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
                      >
                        {isBN ? 'নম্বর ও ফিডব্যাক দিন' : 'Grade & Feedback'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Assignment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isBN ? 'নতুন অ্যাসাইনমেন্ট প্রকাশ করুন' : 'Publish New Assignment'}
            </h3>

            <form onSubmit={handleCreateAssignment} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'শিরোনাম' : 'Title'}
                </label>
                <input
                  type="text"
                  required
                  value={asgForm.title}
                  onChange={(e) => setAsgForm({ ...asgForm, title: e.target.value })}
                  placeholder={isBN ? 'যেমন: ল্যাব রিপোর্ট ১ - ডেটাবেস ডিজাইন' : 'e.g. Lab Report 01'}
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'বিবরণ ও নির্দেশনা' : 'Description & Instructions'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={asgForm.description}
                  onChange={(e) => setAsgForm({ ...asgForm, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'বিভাগ' : 'Department'}
                  </label>
                  <select
                    value={asgForm.department}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      const firstSub = getBtebSubjectsFor(nextDept, asgForm.semester)[0];
                      setAsgForm({
                        ...asgForm,
                        department: nextDept,
                        subjectCode: firstSub?.code || asgForm.subjectCode,
                        subjectName: firstSub?.name || asgForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {deptOptions.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সেমিস্টার' : 'Semester'}
                  </label>
                  <select
                    value={asgForm.semester}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      const firstSub = getBtebSubjectsFor(asgForm.department, nextSem)[0];
                      setAsgForm({
                        ...asgForm,
                        semester: nextSem,
                        subjectCode: firstSub?.code || asgForm.subjectCode,
                        subjectName: firstSub?.name || asgForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'BTEB ২০২২ নির্ধারিত বিষয় বাছুন' : 'Select BTEB Subject (Probidhan-2022)'}
                </label>
                <select
                  value={
                    modalSubjectOptions.some((s) => s.code === asgForm.subjectCode)
                      ? asgForm.subjectCode
                      : ''
                  }
                  onChange={(e) => {
                    const picked = modalSubjectOptions.find((s) => s.code === e.target.value);
                    if (picked) {
                      setAsgForm({
                        ...asgForm,
                        subjectCode: picked.code,
                        subjectName: picked.name,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">
                    {isBN ? '-- তালিকা থেকে বিষয় বাছুন --' : '-- Choose Subject --'}
                  </option>
                  {modalSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'কোর্স কোড' : 'Subject Code'}
                  </label>
                  <input
                    type="text"
                    required
                    list="asg-subject-list"
                    value={asgForm.subjectCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found =
                        modalSubjectOptions.find((s) => s.code === code) ||
                        (subjects || []).find((s) => s.code === code);
                      setAsgForm({
                        ...asgForm,
                        subjectCode: code,
                        subjectName: found ? found.name : asgForm.subjectName,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border p-2.5 font-mono outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <datalist id="asg-subject-list">
                    {modalSubjectOptions.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div className="col-span-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'বিষয়ের নাম' : 'Subject Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={asgForm.subjectName}
                    onChange={(e) => setAsgForm({ ...asgForm, subjectName: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'জমা দেওয়ার শেষ তারিখ' : 'Due Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={asgForm.dueDate}
                    onChange={(e) => setAsgForm({ ...asgForm, dueDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {isBN ? 'সর্বোচ্চ নম্বর' : 'Max Marks'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={asgForm.maxMarks}
                    onChange={(e) => setAsgForm({ ...asgForm, maxMarks: Number(e.target.value) })}
                    className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'রেফারেন্স ফাইল লিংক (ঐচ্ছিক)' : 'Reference File URL (Optional)'}
                </label>
                <input
                  type="text"
                  value={asgForm.attachmentUrl}
                  onChange={(e) => setAsgForm({ ...asgForm, attachmentUrl: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="mt-4 flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-1/2 rounded-xl border py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isBN ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-1/2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? isBN
                      ? 'প্রকাশ হচ্ছে...'
                      : 'Publishing...'
                    : isBN
                    ? 'অ্যাসাইনমেন্ট প্রকাশ করুন'
                    : 'Publish Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grade Modal */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSelectedSubmission(null)}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isBN ? 'মূল্যায়ন করুন' : 'Grade Submission'}: {selectedSubmission.studentName}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Roll: {selectedSubmission.rollNumber} • {selectedSubmission.fileName}
            </p>

            <form onSubmit={handleSaveGrade} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN
                    ? `প্রাপ্ত নম্বর (${selectedSubmMaxMarks} এর মধ্যে)`
                    : `Marks Obtained (out of ${selectedSubmMaxMarks})`}
                </label>
                <input
                  type="number"
                  max={selectedSubmMaxMarks}
                  min={0}
                  required
                  value={gradeMarks}
                  onChange={(e) => setGradeMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {isBN ? 'শিক্ষকের মন্তব্য ও ফিডব্যাক' : 'Faculty Feedback'}
                </label>
                <textarea
                  rows={3}
                  value={gradeFeedback}
                  onChange={(e) => setGradeFeedback(e.target.value)}
                  placeholder={isBN ? 'শিক্ষার্থীর জন্য গঠনমূলক মন্তব্য লিখুন...' : 'Enter comments for student...'}
                  className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="mt-4 flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedSubmission(null)}
                  className="w-1/2 rounded-xl border py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isBN ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="w-1/2 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
                >
                  {isBN ? 'গ্রেড সংরক্ষণ করুন' : 'Save Grade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
