import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ExamAssessmentRecord, ExamAssessmentType } from '../../types';
import {
  SEMESTER_OPTIONS,
  calculateGradeFromMarks,
  matchesDepartment,
  matchesSemester,
  normalizeDigits,
  sortDepartmentsWithFallback,
} from '../../utils/academicUtils';
import { getBtebSubjectsFor } from '../../utils/btebCurriculum';
import {
  BTEB_GRADING_SCALE,
  buildUniqueGradeSheetHtml,
  downloadHtmlFile,
  exportCsvFile,
  printHtmlViaIframe,
  printMeritList,
  printTabulationSheet,
} from '../../utils/examSheetPrintUtils';
import { OnlineResultPortal } from './OnlineResultPortal';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  ListOrdered,
  Printer,
  Save,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  AlertCircle,
  Building2,
} from 'lucide-react';

export type ExamHubTab =
  | 'MIDTERM'
  | 'CT_QUIZ'
  | 'SUBJECT_MARKS'
  | 'MY_ASSESSMENTS'
  | 'GRADE_SHEET'
  | 'TABULATION'
  | 'MERIT_LIST'
  | 'PUBLISH'
  | 'ONLINE_CHECK';

interface ExamResultHubProps {
  legacyPublishPanel?: React.ReactNode;
  initialTab?: ExamHubTab;
}

export const ExamResultHub: React.FC<ExamResultHubProps> = ({
  legacyPublishPanel,
  initialTab = 'MIDTERM',
}) => {
  const {
    currentStudent,
    students,
    results,
    departments,
    subjects,
    systemSettings,
    role,
    language,
    refreshWorkspaceData,
  } = useApp();
  const isBN = language === 'BN';
  const isStaff = role !== 'STUDENT';
  const deptOptions = useMemo(() => sortDepartmentsWithFallback(departments), [departments]);

  const instituteName =
    systemSettings?.campusName ||
    (isBN ? 'শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট' : 'Shariatpur Government Polytechnic Institute');

  const [activeTab, setActiveTab] = useState<ExamHubTab>(initialTab);
  const [assessments, setAssessments] = useState<ExamAssessmentRecord[]>([]);
  const [loadingAsm, setLoadingAsm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Shared Cohort Filters
  const [selectedDept, setSelectedDept] = useState<string>(deptOptions[0]?.name || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি');
  const [selectedSemester, setSelectedSemester] = useState<string>('1st Semester');

  // Subject options aligned with BTEB Probidhan-2022
  const subjectOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; credits: number; label: string }>();
    getBtebSubjectsFor(selectedDept, selectedSemester).forEach(s => {
      map.set(s.code, {
        code: s.code,
        name: s.name,
        credits: s.credits,
        label: `${s.code} — ${isBN ? s.nameBn : s.name} (${s.credits} Cr)`,
      });
    });
    (subjects || []).forEach(s => {
      if (
        s.code &&
        matchesDepartment(s.department, selectedDept) &&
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
  }, [selectedDept, selectedSemester, subjects, isBN]);

  const [selectedSubjectCode, setSelectedSubjectCode] = useState<string>('');
  useEffect(() => {
    if (subjectOptions.length > 0 && !subjectOptions.some(s => s.code === selectedSubjectCode)) {
      setSelectedSubjectCode(subjectOptions[0].code);
    }
  }, [subjectOptions, selectedSubjectCode]);

  const activeSubject = useMemo(
    () => subjectOptions.find(s => s.code === selectedSubjectCode) || { code: '28511', name: 'Subject', credits: 3, label: 'Subject' },
    [subjectOptions, selectedSubjectCode]
  );

  // Cohort students
  const cohortStudents = useMemo(
    () =>
      (students || [])
        .filter(s => matchesDepartment(s.department, selectedDept) && matchesSemester(s.semester, selectedSemester))
        .sort((a, b) => String(a.rollNumber || '').localeCompare(String(b.rollNumber || ''), undefined, { numeric: true })),
    [students, selectedDept, selectedSemester]
  );

  // Midterm & CT/Quiz Entry State
  const [ctQuizType, setCtQuizType] = useState<'CLASS_TEST' | 'QUIZ'>('CLASS_TEST');
  const [examTitle, setExamTitle] = useState('Midterm Examination 2026');
  const [maxMarks, setMaxMarks] = useState(50);
  const [examDate, setExamDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [simpleMarks, setSimpleMarks] = useState<Record<string, string>>({});

  // Subject-wise component breakdown state
  const [componentMarks, setComponentMarks] = useState<
    Record<string, { mid: string; ct: string; quiz: string; final: string; practical: string }>
  >({});

  // Grade sheet selection
  const [gradeRoll, setGradeRoll] = useState('');

  // Assessment results viewer filters (Midterm / CT / Quiz)
  const [asmTypeFilter, setAsmTypeFilter] = useState<'ALL' | 'MIDTERM' | 'CLASS_TEST' | 'QUIZ'>('ALL');
  const [asmSearch, setAsmSearch] = useState('');

  // Load saved assessments from backend (students strictly load their own published marks)
  const fetchAssessments = useCallback(async () => {
    setLoadingAsm(true);
    try {
      if (!isStaff) {
        const myRoll = normalizeDigits(currentStudent?.rollNumber || '').trim();
        if (!myRoll) {
          setAssessments([]);
          return;
        }
        const resp = await fetch(`/api/public/online-results?roll=${encodeURIComponent(myRoll)}`);
        if (resp.ok) {
          const json = await resp.json();
          setAssessments(Array.isArray(json?.assessments) ? json.assessments : []);
        }
        return;
      }
      const resp = await fetch('/api/assessments', { credentials: 'include' });
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json)) setAssessments(json);
      }
    } catch {
      // silent
    } finally {
      setLoadingAsm(false);
    }
  }, [isStaff, currentStudent?.rollNumber]);

  useEffect(() => {
    fetchAssessments();
  }, [fetchAssessments]);

  // Adjust default title & max marks when switching entry tab
  useEffect(() => {
    if (activeTab === 'MIDTERM') {
      setExamTitle(`Midterm Examination (${selectedSemester})`);
      setMaxMarks(50);
    } else if (activeTab === 'CT_QUIZ') {
      setExamTitle(ctQuizType === 'CLASS_TEST' ? 'Class Test 1' : 'Quiz 1');
      setMaxMarks(ctQuizType === 'CLASS_TEST' ? 20 : 10);
    }
  }, [activeTab, ctQuizType, selectedSemester]);

  // Prefill simple marks (Midterm / CT / Quiz)
  useEffect(() => {
    if (activeTab !== 'MIDTERM' && activeTab !== 'CT_QUIZ') return;
    const targetType: ExamAssessmentType = activeTab === 'MIDTERM' ? 'MIDTERM' : ctQuizType;
    const next: Record<string, string> = {};
    cohortStudents.forEach(st => {
      const hit = assessments.find(
        a =>
          a.examType === targetType &&
          a.subjectCode.toUpperCase() === activeSubject.code.toUpperCase() &&
          matchesSemester(a.semester, selectedSemester) &&
          a.title.toLowerCase() === examTitle.trim().toLowerCase() &&
          normalizeDigits(a.rollNumber).toLowerCase() === normalizeDigits(st.rollNumber).toLowerCase()
      );
      next[st.id] = hit ? String(hit.marksObtained) : '';
    });
    setSimpleMarks(next);
  }, [activeTab, ctQuizType, cohortStudents, assessments, activeSubject.code, selectedSemester, examTitle]);

  // Prefill Subject-wise component breakdown
  useEffect(() => {
    if (activeTab !== 'SUBJECT_MARKS') return;
    const next: Record<string, { mid: string; ct: string; quiz: string; final: string; practical: string }> = {};
    cohortStudents.forEach(st => {
      const hit = assessments.find(
        a =>
          a.examType === 'SUBJECT_FINAL' &&
          a.subjectCode.toUpperCase() === activeSubject.code.toUpperCase() &&
          matchesSemester(a.semester, selectedSemester) &&
          normalizeDigits(a.rollNumber).toLowerCase() === normalizeDigits(st.rollNumber).toLowerCase()
      );
      const midHit = assessments.find(
        a =>
          a.examType === 'MIDTERM' &&
          a.subjectCode.toUpperCase() === activeSubject.code.toUpperCase() &&
          matchesSemester(a.semester, selectedSemester) &&
          normalizeDigits(a.rollNumber).toLowerCase() === normalizeDigits(st.rollNumber).toLowerCase()
      );
      const ctHit = assessments.find(
        a =>
          a.examType === 'CLASS_TEST' &&
          a.subjectCode.toUpperCase() === activeSubject.code.toUpperCase() &&
          matchesSemester(a.semester, selectedSemester) &&
          normalizeDigits(a.rollNumber).toLowerCase() === normalizeDigits(st.rollNumber).toLowerCase()
      );
      const quizHit = assessments.find(
        a =>
          a.examType === 'QUIZ' &&
          a.subjectCode.toUpperCase() === activeSubject.code.toUpperCase() &&
          matchesSemester(a.semester, selectedSemester) &&
          normalizeDigits(a.rollNumber).toLowerCase() === normalizeDigits(st.rollNumber).toLowerCase()
      );
      next[st.id] = {
        mid: hit?.midtermMarks !== undefined ? String(hit.midtermMarks) : midHit ? String(Math.min(20, Math.round((midHit.marksObtained / Math.max(1, midHit.maxMarks)) * 20))) : '',
        ct: hit?.ctMarks !== undefined ? String(hit.ctMarks) : ctHit ? String(Math.min(10, Math.round((ctHit.marksObtained / Math.max(1, ctHit.maxMarks)) * 10))) : '',
        quiz: hit?.quizMarks !== undefined ? String(hit.quizMarks) : quizHit ? String(Math.min(10, Math.round((quizHit.marksObtained / Math.max(1, quizHit.maxMarks)) * 10))) : '',
        final: hit?.theoryFinalMarks !== undefined ? String(hit.theoryFinalMarks) : '',
        practical: hit?.practicalMarks !== undefined ? String(hit.practicalMarks) : '',
      };
    });
    setComponentMarks(next);
  }, [activeTab, cohortStudents, assessments, activeSubject.code, selectedSemester]);

  const handleSaveSimpleMarks = async (examType: 'MIDTERM' | 'CLASS_TEST' | 'QUIZ') => {
    const entries = cohortStudents
      .filter(st => simpleMarks[st.id] !== undefined && simpleMarks[st.id] !== '' && !Number.isNaN(Number(simpleMarks[st.id])))
      .map(st => ({
        studentId: st.id,
        studentName: st.name,
        rollNumber: st.rollNumber,
        marksObtained: Number(simpleMarks[st.id]),
      }));

    if (entries.length === 0) {
      setFeedback({
        type: 'error',
        text: isBN ? 'সংরক্ষণ করার আগে অন্তত একজন শিক্ষার্থীর নম্বর লিখুন।' : 'Enter marks for at least one student first.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/assessments/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          examType,
          title: examTitle.trim() || examType,
          department: selectedDept,
          semester: selectedSemester,
          subjectCode: activeSubject.code,
          subjectName: activeSubject.name,
          credits: activeSubject.credits,
          maxMarks: Math.max(1, Number(maxMarks) || 20),
          date: examDate,
          isPublished: publishImmediately,
          entries,
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok) throw new Error(json?.error || 'Failed to save marks');
      await fetchAssessments();
      setFeedback({
        type: 'success',
        text: isBN
          ? `সফলভাবে ${json.savedCount} জন শিক্ষার্থীর নম্বর সংরক্ষণ${publishImmediately ? ' ও প্রকাশ' : ''} হয়েছে!`
          : `Saved ${publishImmediately ? '& published ' : ''}${json.savedCount} student mark${json.savedCount === 1 ? '' : 's'}!`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Error saving marks.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSubjectBreakdown = async (syncToFinal: boolean) => {
    const entries = cohortStudents
      .map(st => {
        const c = componentMarks[st.id];
        if (!c) return null;
        const hasAny = c.mid !== '' || c.ct !== '' || c.quiz !== '' || c.final !== '' || c.practical !== '';
        if (!hasAny) return null;
        const mid = Number(c.mid) || 0;
        const ct = Number(c.ct) || 0;
        const quiz = Number(c.quiz) || 0;
        const fin = Number(c.final) || 0;
        const prac = Number(c.practical) || 0;
        const total = Math.min(100, mid + ct + quiz + fin + prac);
        return {
          studentId: st.id,
          studentName: st.name,
          rollNumber: st.rollNumber,
          midtermMarks: mid,
          ctMarks: ct,
          quizMarks: quiz,
          theoryFinalMarks: fin,
          practicalMarks: prac,
          marksObtained: total,
        };
      })
      .filter(Boolean);

    if (entries.length === 0) {
      setFeedback({
        type: 'error',
        text: isBN ? 'সংরক্ষণ করার আগে অন্তত একজন শিক্ষার্থীর নম্বর লিখুন।' : 'Please enter subject breakdown marks for at least one student.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/assessments/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          examType: 'SUBJECT_FINAL',
          title: `Subject Total — ${activeSubject.code}`,
          department: selectedDept,
          semester: selectedSemester,
          subjectCode: activeSubject.code,
          subjectName: activeSubject.name,
          credits: activeSubject.credits,
          maxMarks: 100,
          date: examDate,
          isPublished: publishImmediately || syncToFinal,
          syncToFinal,
          entries,
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok) throw new Error(json?.error || 'Failed to save subject breakdown');
      await fetchAssessments();
      if (syncToFinal) await refreshWorkspaceData();
      setFeedback({
        type: 'success',
        text: isBN
          ? `${json.savedCount} জন শিক্ষার্থীর বিষয়ভিত্তিক নম্বর সংরক্ষণ${syncToFinal ? ' এবং মূল ফলাফলে যুক্ত' : ''} হয়েছে!`
          : `Saved ${json.savedCount} subject mark breakdown${syncToFinal ? ' & synced to official semester results' : ''}!`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Error saving subject breakdown.' });
    } finally {
      setSaving(false);
    }
  };

  // ==================== DERIVED TABULATION & MERIT LIST ====================
  const cohortResults = useMemo(
    () =>
      (results || []).filter(
        r => matchesDepartment(r.department, selectedDept) && matchesSemester(r.semester, selectedSemester)
      ),
    [results, selectedDept, selectedSemester]
  );

  const tabulationData = useMemo(() => {
    const subColMap = new Map<string, { code: string; name: string }>();
    cohortResults.forEach(r => {
      (r.subjectResults || []).forEach(s => {
        const code = String(s.subjectCode || '').trim().toUpperCase();
        if (code && !subColMap.has(code)) {
          subColMap.set(code, { code, name: s.subjectName || code });
        }
      });
    });
    const subjectCols = Array.from(subColMap.values()).sort((a, b) => a.code.localeCompare(b.code));

    const rawRows = cohortResults.map(r => {
      const marksByCode: Record<string, { marks: number; grade: string; gp: number }> = {};
      let totalMarks = 0;
      let failCount = 0;
      (r.subjectResults || []).forEach(s => {
        const code = String(s.subjectCode || '').trim().toUpperCase();
        marksByCode[code] = { marks: Number(s.marksObtained) || 0, grade: s.grade, gp: Number(s.gradePoint) || 0 };
        totalMarks += Number(s.marksObtained) || 0;
        if (s.grade === 'F' || Number(s.gradePoint) <= 0) failCount++;
      });
      return {
        id: r.id,
        roll: r.rollNumber,
        name: r.studentName,
        dept: r.department,
        marksByCode,
        totalMarks,
        gpa: Number(r.gpa || 0),
        failCount,
        status: failCount === 0 && (r.subjectResults || []).length > 0 ? 'PASSED' : failCount > 0 ? `REF (${failCount})` : 'PENDING',
        record: r,
      };
    });

    const ranked = [...rawRows].sort((a, b) => {
      const passA = a.failCount === 0 ? 1 : 0;
      const passB = b.failCount === 0 ? 1 : 0;
      if (passA !== passB) return passB - passA;
      if (b.gpa !== a.gpa) return b.gpa - a.gpa;
      return b.totalMarks - a.totalMarks;
    });

    return {
      subjectCols,
      rows: ranked.map((r, idx) => ({ ...r, rank: idx + 1 })),
    };
  }, [cohortResults]);

  const meritStats = useMemo(() => {
    const rows = tabulationData.rows;
    const passed = rows.filter(r => r.failCount === 0 && r.record.subjectResults.length > 0).length;
    const highestGpa = rows.length ? Math.max(...rows.map(r => r.gpa)) : 0;
    const avgGpa = rows.length ? rows.reduce((s, r) => s + r.gpa, 0) / rows.length : 0;
    return {
      total: rows.length,
      passed,
      passRate: rows.length ? ((passed / rows.length) * 100).toFixed(1) : '0.0',
      highestGpa: highestGpa.toFixed(2),
      avgGpa: avgGpa.toFixed(2),
    };
  }, [tabulationData.rows]);

  // Selected Grade Sheet Record
  const selectedGradeRow = useMemo(() => {
    if (!tabulationData.rows.length) return null;
    if (gradeRoll) {
      const found = tabulationData.rows.find(
        r => normalizeDigits(r.roll).toLowerCase() === normalizeDigits(gradeRoll).toLowerCase()
      );
      if (found) return found;
    }
    return tabulationData.rows[0];
  }, [tabulationData.rows, gradeRoll]);

  // Grouped assessment batches for Publish Control tab
  const assessmentBatches = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        examType: ExamAssessmentType;
        title: string;
        subjectCode: string;
        subjectName: string;
        semester: string;
        department: string;
        date: string;
        maxMarks: number;
        ids: string[];
        count: number;
        publishedCount: number;
      }
    >();
    assessments.forEach(a => {
      const key = `${a.examType}|${a.semester}|${a.subjectCode}|${a.title}`;
      const existing = groups.get(key);
      if (existing) {
        existing.ids.push(a.id);
        existing.count += 1;
        if (a.isPublished) existing.publishedCount += 1;
      } else {
        groups.set(key, {
          key,
          examType: a.examType,
          title: a.title,
          subjectCode: a.subjectCode,
          subjectName: a.subjectName,
          semester: a.semester,
          department: a.department,
          date: a.date,
          maxMarks: a.maxMarks,
          ids: [a.id],
          count: 1,
          publishedCount: a.isPublished ? 1 : 0,
        });
      }
    });
    return Array.from(groups.values());
  }, [assessments]);

  const handleToggleBatchPublish = async (ids: string[], nextPublished: boolean) => {
    try {
      const resp = await fetch('/api/assessments/batch-publish', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ids, isPublished: nextPublished }),
      });
      if (!resp.ok) throw new Error('Failed to update status');
      await fetchAssessments();
      setFeedback({
        type: 'success',
        text: nextPublished
          ? isBN
            ? 'ফলাফল সফলভাবে অনলাইনে প্রকাশ করা হয়েছে!'
            : 'Assessment results published online!'
          : isBN
          ? 'ফলাফল ড্রাফটে সরানো হয়েছে।'
          : 'Moved assessment batch to Draft.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Error updating status' });
    }
  };

  const handleDeleteBatch = async (ids: string[]) => {
    try {
      await Promise.all(ids.map(id => fetch(`/api/assessments/${id}`, { method: 'DELETE', credentials: 'include' })));
      await fetchAssessments();
      setFeedback({
        type: 'success',
        text: isBN ? 'ব্যাচটি মুছে ফেলা হয়েছে।' : 'Assessment batch deleted.',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Failed to delete batch.' });
    }
  };

  // Filtered Midterm / CT / Quiz viewer list
  const visibleAssessments = useMemo(() => {
    const q = asmSearch.trim().toLowerCase();
    return assessments
      .filter(a => {
        if (!isStaff && !a.isPublished) return false;
        if (isStaff) {
          if (!matchesDepartment(a.department, selectedDept)) return false;
          if (!matchesSemester(a.semester, selectedSemester)) return false;
        }
        if (asmTypeFilter !== 'ALL' && a.examType !== asmTypeFilter) return false;
        if (q) {
          const blob = `${a.rollNumber} ${a.studentName} ${a.subjectCode} ${a.subjectName} ${a.title}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [assessments, isStaff, selectedDept, selectedSemester, asmTypeFilter, asmSearch]);

  const visibleAsmStats = useMemo(() => {
    if (visibleAssessments.length === 0) {
      return { count: 0, avgPct: '0.0', bestPct: '0.0', passed: 0 };
    }
    let sumPct = 0;
    let bestPct = 0;
    let passed = 0;
    visibleAssessments.forEach(a => {
      const max = Math.max(1, Number(a.maxMarks) || 100);
      const pct = (Number(a.marksObtained) / max) * 100;
      sumPct += pct;
      if (pct > bestPct) bestPct = pct;
      if (a.grade !== 'F') passed += 1;
    });
    return {
      count: visibleAssessments.length,
      avgPct: (sumPct / visibleAssessments.length).toFixed(1),
      bestPct: bestPct.toFixed(1),
      passed,
    };
  }, [visibleAssessments]);

  const handleExportAssessmentsCsv = () => {
    const headers = ['Exam Type', 'Title', 'Roll', 'Student Name', 'Subject Code', 'Subject Name', 'Semester', 'Marks', 'Max', 'Percent', 'Grade', 'GP', 'Date', 'Status'];
    const rows = visibleAssessments.map(a => {
      const pct = ((Number(a.marksObtained) / Math.max(1, Number(a.maxMarks) || 100)) * 100).toFixed(1);
      return [
        a.examType,
        a.title,
        a.rollNumber,
        a.studentName,
        a.subjectCode,
        a.subjectName,
        a.semester,
        a.marksObtained,
        a.maxMarks,
        `${pct}%`,
        a.grade,
        Number(a.gradePoint || 0).toFixed(2),
        a.date,
        a.isPublished ? 'Published' : 'Draft',
      ];
    });
    exportCsvFile(`Assessments_${selectedSemester.replace(/\s+/g, '')}.csv`, headers, rows);
  };

  const navItems: Array<{ id: ExamHubTab; label: string; icon: React.ElementType; color: string }> = [
    ...(isStaff
      ? [
          { id: 'MIDTERM' as const, label: isBN ? 'মিডটার্ম পরীক্ষা' : 'Midterm Exam', icon: ClipboardCheck, color: 'teal' },
          { id: 'CT_QUIZ' as const, label: isBN ? 'ক্লাস টেস্ট ও কুইজ' : 'Class Test & Quiz', icon: Sparkles, color: 'indigo' },
          { id: 'SUBJECT_MARKS' as const, label: isBN ? 'বিষয়ভিত্তিক নম্বর' : 'Subject Marks Entry', icon: BookOpen, color: 'purple' },
        ]
      : []),
    { id: 'MY_ASSESSMENTS', label: isBN ? 'মিডটার্ম, সিটি ও কুইজ রেজাল্ট' : 'Midterm, CT & Quiz Results', icon: ClipboardCheck, color: 'teal' },
    { id: 'GRADE_SHEET', label: isBN ? 'গ্রেডশিট তৈরি' : 'Grade Sheet', icon: FileText, color: 'emerald' },
    { id: 'TABULATION', label: isBN ? 'টেবুলেশন শিট' : 'Tabulation Sheet', icon: FileSpreadsheet, color: 'blue' },
    { id: 'MERIT_LIST', label: isBN ? 'মেরিট লিস্ট' : 'Merit List', icon: Trophy, color: 'amber' },
    ...(isStaff
      ? [{ id: 'PUBLISH' as const, label: isBN ? 'ফলাফল প্রকাশ' : 'Result Publish', icon: Send, color: 'rose' }]
      : []),
    { id: 'ONLINE_CHECK', label: isBN ? 'অনলাইন রেজাল্ট' : 'Online Result Check', icon: Globe, color: 'cyan' },
  ];

  const handleExportTabulationCsv = () => {
    const headers = ['Merit', 'Roll', 'Student Name', ...tabulationData.subjectCols.map(c => `${c.code} (${c.name})`), 'Total Marks', 'SGPA', 'Status'];
    const rows = tabulationData.rows.map(r => [
      r.rank,
      r.roll,
      r.name,
      ...tabulationData.subjectCols.map(c => {
        const d = r.marksByCode[c.code];
        return d ? `${d.marks} (${d.grade})` : '-';
      }),
      r.totalMarks.toFixed(0),
      r.gpa.toFixed(2),
      r.status,
    ]);
    exportCsvFile(`Tabulation_${selectedSemester.replace(/\s+/g, '')}.csv`, headers, rows);
  };

  const handleExportMeritCsv = () => {
    const headers = ['Rank', 'Roll', 'Student Name', 'Department', 'Total Marks', 'SGPA', 'Status'];
    const rows = tabulationData.rows.map(r => [r.rank, r.roll, r.name, r.dept, r.totalMarks.toFixed(0), r.gpa.toFixed(2), r.status]);
    exportCsvFile(`MeritList_${selectedSemester.replace(/\s+/g, '')}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Signature Unique Banner (SGPI × BTEB Probidhan-2022) */}
      <div className="relative overflow-hidden rounded-3xl border border-teal-500/25 bg-gradient-to-br from-slate-950 via-teal-950/75 to-indigo-950/90 p-6 sm:p-7 text-white shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/15 px-3.5 py-1 text-[11px] font-bold text-teal-200">
              <Building2 className="h-3.5 w-3.5 text-teal-300" />
              <span>{instituteName} • BTEB Probidhan-2022</span>
            </div>
            <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight">
              {isBN ? 'স্মার্ট পরীক্ষা ও ফলাফল ম্যানেজমেন্ট হাব' : 'Smart Examination & Result Suite'}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300/85 max-w-2xl">
              {isBN
                ? 'মিডটার্ম, ক্লাস টেস্ট, কুইজ, বিষয়ভিত্তিক নম্বর, গ্রেডশিট, টেবুলেশন শিট, মেরিট লিস্ট ও অনলাইন রেজাল্ট চেকিং — BTEB গ্রেডিং অনুযায়ী আধুনিক ডিজাইনে।'
                : 'Midterm exams, Class Tests & Quizzes, Subject-wise component grading, official Grade Sheets, Tabulation Sheets, Merit Lists, Publish Control & Online Result Checking.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 text-center">
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
              <div className="text-lg font-extrabold text-teal-300">{meritStats.total}</div>
              <div className="text-[10px] text-slate-300/80">{isBN ? 'ফলাফলভুক্ত' : 'Students'}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
              <div className="text-lg font-extrabold text-emerald-300">{meritStats.passRate}%</div>
              <div className="text-[10px] text-slate-300/80">{isBN ? 'পাসের হার' : 'Pass Rate'}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
              <div className="text-lg font-extrabold text-amber-300">{meritStats.highestGpa}</div>
              <div className="text-[10px] text-slate-300/80">{isBN ? 'সর্বোচ্চ GPA' : 'Top SGPA'}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
              <div className="text-lg font-extrabold text-indigo-300">{assessmentBatches.length}</div>
              <div className="text-[10px] text-slate-300/80">{isBN ? 'মূল্যায়ন ব্যাচ' : 'Exam Batches'}</div>
            </div>
          </div>
        </div>

        {/* 8-Module Navigation Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950 shadow-lg'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20 border border-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cohort Filter Bar (for all except Online Check, Publish & Student's own Assessments) */}
      {activeTab !== 'ONLINE_CHECK' && activeTab !== 'PUBLISH' && !(activeTab === 'MY_ASSESSMENTS' && !isStaff) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'টেকনোলজি / বিভাগ' : 'Technology / Department'}
            </label>
            <select
              value={selectedDept}
              onChange={e => setSelectedDept(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {deptOptions.map(d => (
                <option key={d.id} value={d.name}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {isBN ? 'সেমিস্টার' : 'Semester'}
            </label>
            <select
              value={selectedSemester}
              onChange={e => setSelectedSemester(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {SEMESTER_OPTIONS.map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          {(activeTab === 'MIDTERM' || activeTab === 'CT_QUIZ' || activeTab === 'SUBJECT_MARKS') && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {isBN ? 'BTEB বিষয় নির্বাচন করুন' : 'BTEB Subject (Probidhan-2022)'}
              </label>
              <select
                value={selectedSubjectCode}
                onChange={e => setSelectedSubjectCode(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {subjectOptions.map(s => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {activeTab === 'GRADE_SHEET' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {isBN ? 'শিক্ষার্থী নির্বাচন করুন' : 'Select Student'}
              </label>
              <select
                value={selectedGradeRow?.roll || ''}
                onChange={e => setGradeRoll(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {tabulationData.rows.length === 0 ? (
                  <option value="">{isBN ? 'কোনো ফলাফল পাওয়া যায়নি' : 'No published results'}</option>
                ) : (
                  tabulationData.rows.map(r => (
                    <option key={r.id} value={r.roll}>
                      {r.roll} — {r.name} (GPA {r.gpa.toFixed(2)})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-400/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[11px] underline cursor-pointer">
            {isBN ? 'বন্ধ' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* ==================== TAB 1 & 2: MIDTERM / CLASS TEST & QUIZ ==================== */}
      {(activeTab === 'MIDTERM' || activeTab === 'CT_QUIZ') && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                {activeTab === 'MIDTERM' ? (
                  <ClipboardCheck className="h-5 w-5 text-teal-600" />
                ) : (
                  <Sparkles className="h-5 w-5 text-indigo-600" />
                )}
                {activeTab === 'MIDTERM'
                  ? isBN
                    ? 'মিডটার্ম পরীক্ষার নম্বর এন্ট্রি'
                    : 'Midterm Exam Marks Entry'
                  : isBN
                  ? 'ক্লাস টেস্ট ও কুইজ নম্বর এন্ট্রি'
                  : 'Class Test & Quiz Marks Entry'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeSubject.code} — {activeSubject.name} • {cohortStudents.length} {isBN ? 'জন শিক্ষার্থী' : 'students'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {assessments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('MY_ASSESSMENTS')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>
                    {isBN ? `সংরক্ষিত ফলাফল দেখুন (${assessments.length})` : `View Saved Results (${assessments.length})`}
                  </span>
                </button>
              )}
              {activeTab === 'CT_QUIZ' && (
                <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800 w-fit">
                  <button
                    type="button"
                    onClick={() => setCtQuizType('CLASS_TEST')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      ctQuizType === 'CLASS_TEST' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isBN ? 'ক্লাস টেস্ট (CT)' : 'Class Test (CT)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCtQuizType('QUIZ')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      ctQuizType === 'QUIZ' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isBN ? 'কুইজ (Quiz)' : 'Quiz'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {isBN ? 'পরীক্ষার শিরোনাম' : 'Exam / Test Title'}
              </label>
              <input
                type="text"
                value={examTitle}
                onChange={e => setExamTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {isBN ? 'পূর্ণমান (Max)' : 'Max Marks'}
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={maxMarks}
                onChange={e => setMaxMarks(Number(e.target.value) || 20)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {isBN ? 'তারিখ' : 'Exam Date'}
              </label>
              <input
                type="date"
                value={examDate}
                onChange={e => setExamDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-left">Roll</th>
                  <th className="px-4 py-3 text-left">{isBN ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                  <th className="px-4 py-3 text-center w-36">{isBN ? `প্রাপ্ত নম্বর (/${maxMarks})` : `Marks (/${maxMarks})`}</th>
                  <th className="px-4 py-3 text-center">{isBN ? 'শতাংশ' : 'Percent'}</th>
                  <th className="px-4 py-3 text-center">{isBN ? 'BTEB গ্রেড' : 'BTEB Grade'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cohortStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      {isBN ? 'এই বিভাগ ও সেমিস্টারে কোনো শিক্ষার্থী পাওয়া যায়নি।' : 'No students found for this department & semester.'}
                    </td>
                  </tr>
                ) : (
                  cohortStudents.map(st => {
                    const val = simpleMarks[st.id] ?? '';
                    const num = Number(val);
                    const hasVal = val !== '' && !Number.isNaN(num);
                    const pct = hasVal && maxMarks > 0 ? Math.min(100, Math.max(0, (num / maxMarks) * 100)) : 0;
                    const g = hasVal ? calculateGradeFromMarks(pct) : null;
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                          {st.rollNumber}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{st.name}</td>
                        <td className="px-4 py-2.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={maxMarks}
                            step="0.5"
                            value={val}
                            onChange={e => setSimpleMarks(prev => ({ ...prev, [st.id]: e.target.value }))}
                            placeholder={`0-${maxMarks}`}
                            className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-bold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-center font-semibold text-slate-600 dark:text-slate-300">
                          {hasVal ? `${pct.toFixed(0)}%` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {g ? (
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                                g.grade === 'F'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {g.grade} ({g.gradePoint.toFixed(2)})
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={e => setPublishImmediately(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              {isBN ? 'সংরক্ষণের সাথে সাথে অনলাইনে প্রকাশ করুন' : 'Publish online immediately'}
            </label>

            <button
              type="button"
              disabled={saving || cohortStudents.length === 0}
              onClick={() => handleSaveSimpleMarks(activeTab === 'MIDTERM' ? 'MIDTERM' : ctQuizType)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-500 hover:to-indigo-500 disabled:opacity-60 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg cursor-pointer transition"
            >
              <Save className="h-4 w-4" />
              {saving
                ? isBN
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBN
                ? 'নম্বর সংরক্ষণ করুন'
                : 'Save Marks'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: SUBJECT-WISE COMPONENT MARKS ENTRY ==================== */}
      {activeTab === 'SUBJECT_MARKS' && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="h-5 w-5 text-purple-600" />
              {isBN ? 'বিষয়ভিত্তিক পূর্ণাঙ্গ নম্বর এন্ট্রি (BTEB Breakdown)' : 'Subject-wise Marks Entry (Mid + CT + Quiz + Final + Practical)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBN
                ? `${activeSubject.code} — ${activeSubject.name} • মিডটার্ম, সিটি ও কুইজ নম্বর স্বয়ংক্রিয়ভাবে পূরণ হয়েছে। মোট নম্বর ১০০ ধরে গ্রেড ও GPA হিসাব হবে।`
                : `${activeSubject.code} — ${activeSubject.name} • Auto-fills from saved Midterm/CT/Quiz. Total auto-calculates BTEB Grade & GPA out of 100.`}
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-3 text-left">Roll</th>
                  <th className="px-3 py-3 text-left">{isBN ? 'শিক্ষার্থীর নাম' : 'Student'}</th>
                  <th className="px-2 py-3 text-center">Mid</th>
                  <th className="px-2 py-3 text-center">CT</th>
                  <th className="px-2 py-3 text-center">Quiz</th>
                  <th className="px-2 py-3 text-center">Final</th>
                  <th className="px-2 py-3 text-center">Prac</th>
                  <th className="px-3 py-3 text-center">Total</th>
                  <th className="px-3 py-3 text-center">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cohortStudents.map(st => {
                  const c = componentMarks[st.id] || { mid: '', ct: '', quiz: '', final: '', practical: '' };
                  const hasAny = c.mid !== '' || c.ct !== '' || c.quiz !== '' || c.final !== '' || c.practical !== '';
                  const total = Math.min(
                    100,
                    (Number(c.mid) || 0) + (Number(c.ct) || 0) + (Number(c.quiz) || 0) + (Number(c.final) || 0) + (Number(c.practical) || 0)
                  );
                  const g = hasAny ? calculateGradeFromMarks(total) : null;
                  const updateField = (field: keyof typeof c, value: string) => {
                    setComponentMarks(prev => ({ ...prev, [st.id]: { ...c, [field]: value } }));
                  };
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono font-bold text-slate-700 dark:text-slate-300">{st.rollNumber}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{st.name}</td>
                      {(['mid', 'ct', 'quiz', 'final', 'practical'] as const).map(f => (
                        <td key={f} className="px-1.5 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={c[f]}
                            onChange={e => updateField(f, e.target.value)}
                            className="w-14 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-center font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </td>
                      ))}
                      <td className="px-3 py-2 text-center font-extrabold text-teal-600 dark:text-teal-400">
                        {hasAny ? total.toFixed(0) : '—'}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {g ? (
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                              g.grade === 'F'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {g.grade}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveSubjectBreakdown(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {isBN ? 'ড্রাফট / ব্রেকডাউন সেভ' : 'Save Breakdown'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveSubjectBreakdown(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-teal-600 hover:from-purple-500 hover:to-teal-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {isBN ? 'সেভ ও মূল রেজাল্টে প্রকাশ করুন' : 'Save & Publish to Semester Results'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: UNIQUE GRADE SHEET GENERATION ==================== */}
      {activeTab === 'GRADE_SHEET' && (
        <div className="space-y-4">
          {!selectedGradeRow ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <FileText className="h-9 w-9 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {isBN ? 'এই বিভাগ ও সেমিস্টারে কোনো ফলাফল পাওয়া যায়নি।' : 'No published results found to generate a Grade Sheet.'}
              </p>
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-teal-500/40 bg-white p-6 shadow-xl dark:bg-slate-900">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-dashed border-teal-500/30 pb-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-600 dark:text-teal-400">
                    <GraduationCap className="h-4 w-4" />
                    {instituteName} • BTEB Probidhan-2022
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                    {selectedGradeRow.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Roll: <strong className="font-mono text-slate-800 dark:text-slate-200">{selectedGradeRow.roll}</strong> • {selectedGradeRow.dept} • {selectedSemester}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-2xl bg-gradient-to-br from-teal-600 to-indigo-700 px-5 py-2.5 text-center text-white shadow-lg">
                    <div className="text-[9px] uppercase font-bold opacity-80">SGPA</div>
                    <div className="text-2xl font-extrabold leading-none">{selectedGradeRow.gpa.toFixed(2)}</div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const html = buildUniqueGradeSheetHtml({
                          instituteName,
                          studentName: selectedGradeRow.name,
                          rollNumber: selectedGradeRow.roll,
                          department: selectedGradeRow.dept,
                          semester: selectedSemester,
                          gpa: selectedGradeRow.gpa,
                          meritRank: selectedGradeRow.rank,
                          cohortSize: tabulationData.rows.length,
                          publishedDate: selectedGradeRow.record.publishedDate,
                          subjects: selectedGradeRow.record.subjectResults || [],
                          assessments,
                        });
                        printHtmlViaIframe(html);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {isBN ? 'প্রিন্ট করুন' : 'Print Grade Sheet'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const html = buildUniqueGradeSheetHtml({
                          instituteName,
                          studentName: selectedGradeRow.name,
                          rollNumber: selectedGradeRow.roll,
                          department: selectedGradeRow.dept,
                          semester: selectedSemester,
                          gpa: selectedGradeRow.gpa,
                          meritRank: selectedGradeRow.rank,
                          cohortSize: tabulationData.rows.length,
                          publishedDate: selectedGradeRow.record.publishedDate,
                          subjects: selectedGradeRow.record.subjectResults || [],
                          assessments,
                        });
                        downloadHtmlFile(`GradeSheet_${selectedGradeRow.roll}.html`, html);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isBN ? 'ডাউনলোড' : 'Download'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="lg:col-span-2 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left rounded-l-xl">Code</th>
                        <th className="px-3 py-2.5 text-left">Subject</th>
                        <th className="px-2 py-2.5 text-center">Cr</th>
                        <th className="px-2 py-2.5 text-center">Marks</th>
                        <th className="px-2 py-2.5 text-center">Grade</th>
                        <th className="px-3 py-2.5 text-center rounded-r-xl">GP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(selectedGradeRow.record.subjectResults || []).map(s => (
                        <tr key={s.subjectCode}>
                          <td className="px-3 py-2 font-mono font-bold">{s.subjectCode}</td>
                          <td className="px-3 py-2 font-medium">{s.subjectName}</td>
                          <td className="px-2 py-2 text-center">{s.credits}</td>
                          <td className="px-2 py-2 text-center font-bold">{s.marksObtained}</td>
                          <td className="px-2 py-2 text-center font-extrabold">{s.grade}</td>
                          <td className="px-3 py-2 text-center font-bold">{Number(s.gradePoint).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <h4 className="text-xs font-extrabold text-slate-800 dark:text-white mb-2 flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-amber-500" />
                    BTEB Grading Scale (Probidhan-2022)
                  </h4>
                  <div className="grid grid-cols-3 gap-1 text-[10.5px]">
                    <div className="font-bold text-slate-500">Marks</div>
                    <div className="font-bold text-slate-500 text-center">Grade</div>
                    <div className="font-bold text-slate-500 text-right">Point</div>
                    {BTEB_GRADING_SCALE.map(g => (
                      <React.Fragment key={g.grade}>
                        <div>{g.range}</div>
                        <div className="text-center font-extrabold text-slate-800 dark:text-white">{g.grade}</div>
                        <div className="text-right font-mono">{g.point}</div>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: TABULATION SHEET ==================== */}
      {activeTab === 'TABULATION' && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                {isBN ? 'অফিসিয়াল টেবুলেশন শিট (ব্রডশিট)' : 'Institutional Tabulation Sheet'}
              </h2>
              <p className="text-xs text-slate-500">
                {selectedDept} • {selectedSemester} • {tabulationData.rows.length} {isBN ? 'জন শিক্ষার্থী' : 'students'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={tabulationData.rows.length === 0}
                onClick={handleExportTabulationCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                CSV / Excel
              </button>
              <button
                type="button"
                disabled={tabulationData.rows.length === 0}
                onClick={() =>
                  printTabulationSheet({
                    instituteName,
                    department: selectedDept,
                    semester: selectedSemester,
                    subjectCols: tabulationData.subjectCols,
                    rows: tabulationData.rows,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                {isBN ? 'ল্যান্ডস্কেপ প্রিন্ট' : 'Print Tabulation'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="px-2.5 py-2.5 text-center">#</th>
                  <th className="px-3 py-2.5 text-left">Roll</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">{isBN ? 'নাম' : 'Student Name'}</th>
                  {tabulationData.subjectCols.map(c => (
                    <th key={c.code} className="px-2.5 py-2 text-center">
                      <div className="font-mono">{c.code}</div>
                      <div className="font-normal text-[9px] opacity-75 truncate max-w-[90px]">{c.name}</div>
                    </th>
                  ))}
                  <th className="px-2.5 py-2.5 text-center">Total</th>
                  <th className="px-2.5 py-2.5 text-center">SGPA</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tabulationData.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6 + tabulationData.subjectCols.length} className="px-4 py-8 text-center text-slate-400">
                      {isBN ? 'টেবুলেশন শিট তৈরি করার জন্য এখনো কোনো প্রকাশিত ফলাফল নেই।' : 'No published results yet for this department & semester.'}
                    </td>
                  </tr>
                ) : (
                  tabulationData.rows.map(r => (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-2.5 py-2 text-center font-extrabold">{r.rank}</td>
                      <td className="px-3 py-2 font-mono font-bold">{r.roll}</td>
                      <td className="px-3 py-2 font-semibold whitespace-nowrap">{r.name}</td>
                      {tabulationData.subjectCols.map(c => {
                        const d = r.marksByCode[c.code];
                        return (
                          <td key={c.code} className="px-2 py-2 text-center">
                            {d ? (
                              <div>
                                <span className={`font-bold ${d.grade === 'F' ? 'text-rose-600' : ''}`}>{d.marks}</span>
                                <span className="block text-[9px] text-slate-400">
                                  {d.grade} ({d.gp.toFixed(2)})
                                </span>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        );
                      })}
                      <td className="px-2.5 py-2 text-center font-bold">{r.totalMarks.toFixed(0)}</td>
                      <td className="px-2.5 py-2 text-center font-extrabold text-teal-600 dark:text-teal-400">
                        {r.gpa.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            r.failCount === 0
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: MERIT LIST (Gold/Silver/Bronze Podium) ==================== */}
      {activeTab === 'MERIT_LIST' && (
        <div className="space-y-5">
          {tabulationData.rows.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {tabulationData.rows.slice(0, 3).map((r, i) => {
                const styles = [
                  'from-amber-500/20 via-yellow-500/10 to-white dark:to-slate-900 border-amber-400/60',
                  'from-slate-400/20 via-slate-300/10 to-white dark:to-slate-900 border-slate-400/60',
                  'from-orange-500/20 via-amber-700/10 to-white dark:to-slate-900 border-orange-400/60',
                ][i];
                const medal = ['🥇 1st Merit', '🥈 2nd Merit', '🥉 3rd Merit'][i];
                return (
                  <div
                    key={r.id}
                    className={`rounded-3xl border bg-gradient-to-br p-5 shadow-md ${styles}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">{medal}</span>
                      <Trophy className="h-5 w-5 text-amber-500" />
                    </div>
                    <h3 className="mt-2 text-base font-extrabold text-slate-900 dark:text-white">{r.name}</h3>
                    <p className="text-xs text-slate-500 font-mono">Roll: {r.roll}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 dark:border-slate-700/70 pt-3">
                      <div>
                        <span className="text-[10px] text-slate-500 block">SGPA</span>
                        <span className="text-xl font-extrabold text-teal-600 dark:text-teal-400">{r.gpa.toFixed(2)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Total</span>
                        <span className="text-base font-extrabold text-slate-900 dark:text-white">{r.totalMarks.toFixed(0)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ListOrdered className="h-5 w-5 text-amber-500" />
                {isBN ? 'পূর্ণাঙ্গ মেরিট লিস্ট' : 'Complete Merit Ranking List'}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tabulationData.rows.length === 0}
                  onClick={handleExportMeritCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={tabulationData.rows.length === 0}
                  onClick={() =>
                    printMeritList({
                      instituteName,
                      department: selectedDept,
                      semester: selectedSemester,
                      title: 'Official Merit List',
                      rows: tabulationData.rows,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {isBN ? 'প্রিন্ট মেরিট লিস্ট' : 'Print Merit List'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70">
                  <tr>
                    <th className="px-3 py-2.5 text-center rounded-l-xl">Rank</th>
                    <th className="px-3 py-2.5 text-left">Roll</th>
                    <th className="px-3 py-2.5 text-left">Student Name</th>
                    <th className="px-3 py-2.5 text-center">Total Marks</th>
                    <th className="px-3 py-2.5 text-center">SGPA</th>
                    <th className="px-3 py-2.5 text-center rounded-r-xl">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tabulationData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        {isBN ? 'কোনো মেরিট লিস্ট ডেটা পাওয়া যায়নি।' : 'No published results available to rank yet.'}
                      </td>
                    </tr>
                  ) : (
                    tabulationData.rows.map(r => (
                      <tr key={r.id}>
                        <td className="px-3 py-2.5 text-center font-extrabold">#{r.rank}</td>
                        <td className="px-3 py-2.5 font-mono font-bold">{r.roll}</td>
                        <td className="px-3 py-2.5 font-semibold">{r.name}</td>
                        <td className="px-3 py-2.5 text-center font-bold">{r.totalMarks.toFixed(0)}</td>
                        <td className="px-3 py-2.5 text-center font-extrabold text-teal-600 dark:text-teal-400">{r.gpa.toFixed(2)}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              r.failCount === 0
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 7: RESULT PUBLISH CONTROL ==================== */}
      {activeTab === 'PUBLISH' && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Send className="h-5 w-5 text-rose-600" />
                {isBN
                  ? `মিডটার্ম / সিটি / কুইজ ফলাফল প্রকাশ কন্ট্রোল (${assessmentBatches.length})`
                  : `Saved Assessment Batches — Publish Control (${assessmentBatches.length})`}
              </h2>
              {loadingAsm && <span className="text-xs text-slate-400">Syncing...</span>}
            </div>

            {assessmentBatches.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                {isBN
                  ? 'এখনো কোনো মিডটার্ম, ক্লাস টেস্ট বা কুইজ ব্যাচ সংরক্ষণ করা হয়নি।'
                  : 'No Midterm, Class Test, or Quiz batches saved yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {assessmentBatches.map(b => {
                  const allPub = b.publishedCount === b.count;
                  return (
                    <div
                      key={b.key}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300">
                              {b.examType.replace('_', ' ')}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                allPub
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {allPub ? (isBN ? 'প্রকাশিত' : 'PUBLISHED') : isBN ? 'ড্রাফট' : 'DRAFT'}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">{b.title}</h3>
                          <p className="text-[11px] text-slate-500">
                            {b.subjectCode} — {b.subjectName} • {b.semester} • {b.count} students • Max {b.maxMarks}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteBatch(b.ids)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title={isBN ? 'মুছে ফেলুন' : 'Delete batch'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <span className="text-[11px] text-slate-400">{b.date}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleBatchPublish(b.ids, !allPub)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                            allPub
                              ? 'bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200'
                              : 'bg-emerald-600 text-white hover:bg-emerald-500'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {allPub ? (isBN ? 'ড্রাফটে নিন' : 'Unpublish') : isBN ? 'প্রকাশ করুন' : 'Publish Online'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {legacyPublishPanel}
        </div>
      )}

      {/* ==================== MIDTERM, CLASS TEST & QUIZ RESULTS VIEWER ==================== */}
      {activeTab === 'MY_ASSESSMENTS' && (
        <div className="space-y-4">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-teal-600" />
                  {isStaff
                    ? isBN
                      ? 'মিডটার্ম, ক্লাস টেস্ট ও কুইজ ফলাফল তালিকা'
                      : 'Saved Midterm, Class Test & Quiz Results'
                    : isBN
                    ? `আমার মিডটার্ম, ক্লাস টেস্ট ও কুইজ ফলাফল (${currentStudent?.rollNumber || 'N/A'})`
                    : `My Midterm, Class Test & Quiz Results (Roll: ${currentStudent?.rollNumber || 'N/A'})`}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isStaff
                    ? isBN
                      ? `${selectedDept} • ${selectedSemester} — সংরক্ষিত সব মিডটার্ম, ক্লাস টেস্ট ও কুইজ নম্বর`
                      : `${selectedDept} • ${selectedSemester} — All saved Midterm, Class Test & Quiz records`
                    : isBN
                    ? 'শিক্ষক ফলাফল প্রকাশ করার সাথে সাথেই আপনার সব মিডটার্ম, সিটি ও কুইজ নম্বর এখানে স্বয়ংক্রিয়ভাবে দেখাবে।'
                    : 'All published Midterm, Class Test, and Quiz marks appear here automatically without entering your roll number.'}
                </p>
              </div>

              {isStaff && visibleAssessments.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportAssessmentsCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer w-fit"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isBN ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
                </button>
              )}
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="text-[10px] font-bold uppercase text-slate-500">{isBN ? 'মোট রেকর্ড' : 'Total Results'}</div>
                <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">{visibleAsmStats.count}</div>
              </div>
              <div className="rounded-2xl border border-teal-200/70 bg-teal-50/60 p-3 dark:border-teal-900/50 dark:bg-teal-950/30">
                <div className="text-[10px] font-bold uppercase text-teal-700 dark:text-teal-300">{isBN ? 'গড় নম্বর (%)' : 'Average %'}</div>
                <div className="mt-1 text-xl font-extrabold text-teal-700 dark:text-teal-300">{visibleAsmStats.avgPct}%</div>
              </div>
              <div className="rounded-2xl border border-amber-200/70 bg-amber-50/60 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
                <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">{isBN ? 'সর্বোচ্চ (%)' : 'Highest %'}</div>
                <div className="mt-1 text-xl font-extrabold text-amber-700 dark:text-amber-300">{visibleAsmStats.bestPct}%</div>
              </div>
              <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">{isBN ? 'উত্তীর্ণ' : 'Passed'}</div>
                <div className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{visibleAsmStats.passed}</div>
              </div>
            </div>

            {/* Filter Pills + Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'ALL', label: isBN ? 'সবগুলো' : 'All' },
                  { id: 'MIDTERM', label: isBN ? 'মিডটার্ম' : 'Midterm Exam' },
                  { id: 'CLASS_TEST', label: isBN ? 'ক্লাস টেস্ট (CT)' : 'Class Test (CT)' },
                  { id: 'QUIZ', label: isBN ? 'কুইজ' : 'Quiz' },
                ] as const).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAsmTypeFilter(opt.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      asmTypeFilter === opt.id
                        ? 'bg-teal-600 text-white shadow'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={asmSearch}
                onChange={e => setAsmSearch(e.target.value)}
                placeholder={
                  isStaff
                    ? isBN
                      ? 'রোল, নাম বা বিষয় খুঁজুন...'
                      : 'Search roll, student, subject...'
                    : isBN
                    ? 'বিষয় বা পরীক্ষার নাম খুঁজুন...'
                    : 'Search subject or exam title...'
                }
                className="w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {loadingAsm ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {isBN ? 'ফলাফল লোড হচ্ছে...' : 'Loading assessment results...'}
              </div>
            ) : visibleAssessments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500 dark:border-slate-700 space-y-1.5">
                <ClipboardCheck className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  {isBN
                    ? 'এখনো কোনো মিডটার্ম, ক্লাস টেস্ট বা কুইজ ফলাফল প্রকাশিত হয়নি'
                    : 'No Midterm, Class Test, or Quiz results found yet'}
                </div>
                <p>
                  {isStaff
                    ? isBN
                      ? 'উপরের "মিডটার্ম পরীক্ষা" বা "ক্লাস টেস্ট ও কুইজ" ট্যাব থেকে নম্বর এন্ট্রি করে সংরক্ষণ ও প্রকাশ করুন।'
                      : 'Enter and publish marks from the "Midterm Exam" or "Class Test & Quiz" tabs above to see them here.'
                    : isBN
                    ? 'আপনার শিক্ষক "Exam & Result Suite" থেকে নম্বর প্রকাশ করলে সেগুলো সাথে সাথেই এখানে দেখাবে।'
                    : 'Once your teacher publishes marks from Exam & Result Suite, they will appear here automatically.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3">{isBN ? 'ধরন' : 'Type'}</th>
                      <th className="p-3">{isBN ? 'পরীক্ষা ও বিষয়' : 'Exam & Subject'}</th>
                      {isStaff && <th className="p-3">{isBN ? 'শিক্ষার্থী ও রোল' : 'Student & Roll'}</th>}
                      <th className="p-3 text-center">{isBN ? 'নম্বর' : 'Marks'}</th>
                      <th className="p-3 text-center">{isBN ? 'গ্রেড / GP' : 'Grade / GP'}</th>
                      <th className="p-3 text-center">{isBN ? 'তারিখ' : 'Date'}</th>
                      <th className="p-3 text-center">{isBN ? 'অবস্থা' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleAssessments.map(a => {
                      const pct = ((Number(a.marksObtained) / Math.max(1, Number(a.maxMarks) || 100)) * 100).toFixed(0);
                      const typeBadge =
                        a.examType === 'MIDTERM'
                          ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                          : a.examType === 'CLASS_TEST'
                          ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'bg-purple-500/15 text-purple-700 dark:text-purple-300';
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                          <td className="p-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${typeBadge}`}>
                              {a.examType.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-slate-900 dark:text-white">{a.title}</div>
                            <div className="text-[11px] text-slate-500">
                              <span className="font-mono font-semibold">{a.subjectCode}</span> — {a.subjectName}
                            </div>
                          </td>
                          {isStaff && (
                            <td className="p-3">
                              <div className="font-bold text-slate-900 dark:text-white">{a.studentName}</div>
                              <div className="font-mono text-[11px] text-slate-500">Roll: {a.rollNumber}</div>
                            </td>
                          )}
                          <td className="p-3 text-center font-mono">
                            <span className="font-extrabold text-slate-900 dark:text-white">
                              {a.marksObtained} / {a.maxMarks}
                            </span>
                            <div className="text-[10px] text-slate-500">{pct}%</div>
                          </td>
                          <td className="p-3 text-center">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                                a.grade === 'F'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {a.grade} ({Number(a.gradePoint || 0).toFixed(2)})
                            </span>
                          </td>
                          <td className="p-3 text-center font-mono text-[11px] text-slate-500">{a.date}</td>
                          <td className="p-3 text-center">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                a.isPublished
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {a.isPublished ? (isBN ? 'প্রকাশিত' : 'Published') : isBN ? 'ড্রাফট' : 'Draft'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 8: ONLINE RESULT CHECKING ==================== */}
      {activeTab === 'ONLINE_CHECK' && <OnlineResultPortal embedded />}
    </div>
  );
};
