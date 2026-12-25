import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  SEMESTER_OPTIONS,
  extractSemesterNumber,
  matchesSemester,
  matchesStudent,
} from '../../utils/academicUtils';
import {
  BTEB_CURRICULUM_2022,
  BTEB_TECH_CATALOG,
  BtebCourseEntry,
  BtebTechKey,
  resolveBtebTechKey,
} from '../../utils/btebCurriculum';
import { printDocumentWindow } from '../../utils/exportUtils';
import { escapeHtml } from '../../utils/reportPrintUtils';
import {
  Calculator,
  Printer,
  Minus,
  Plus,
  ArrowDown,
  Info,
  Sparkles,
  CalendarDays,
  AlertCircle,
  CheckCircle2,
  Phone,
  Building2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';

interface FormFillupFeeChartProps {
  mode: 'STUDENT' | 'STAFF';
  onUseAmount?: (semester: string, amount: number) => void;
}

// ==================== EXACT OFFICIAL RATES FROM UPLOADED DIPLOMA BTEB PDF ====================
// Memo: 57.17.0000.301.31.002.26.421 | Date: 21 December 2026 | Exam Starts: 21 January 2027
const NOTICE = {
  memoBN: '৫৭.১৭.০০০০.৩০১.৩১.০০২.২৬.৪২১',
  memoEN: '57.17.0000.301.31.002.26.421',
  dateBN: '২১ ডিসেম্বর, ২০২৬',
  dateEN: '21 Dec 2026',
  formWindowBN: '২২/১২/২৬ – ০৪/০১/২৭',
  formWindowEN: '22/12/26 – 04/01/27',
  lateWindowBN: '০৫/০১/২৭ – ০৬/০১/২৭',
  lateWindowEN: '05/01/27 – 06/01/27',
  admitWindowBN: '১৮ ও ১৯ জানুয়ারি, ২০২৭',
  admitWindowEN: '18 & 19 Jan 2027',
  examStartBN: '২১ জানুয়ারি, ২০২৭',
  examStartEN: '21 Jan 2027',
};

const FEE = {
  examBase: 700,
  centerBase: 600,
  marksheetPerSem: 80,
  qMgmtPrint: 40, // কেন্দ্র পাবে (তাত্ত্বিক পরীক্ষা না থাকলে প্রযোজ্য নয়)
  admitPrint: 10, // প্রতিষ্ঠান পাবে
  qMgmtAndAdmit: 50, // 40 + 10
  practicalPerSubject: 40,
  refTheoryPerSubject: 125,
  refCenterPerSem: 250,

  // 8th Semester exclusive
  transcript2022: 200, // সমন্বিত একাডেমিক ট্রান্সক্রিপ্ট ফি (শুধু ২০২২ প্রবিধান ৮ম ঢ/ণ)
  certificate8th: 120, // সনদ ফি
  industrialAttachmentFee: 600, // প্রতিবেদন বই 150 + বোর্ড 70 + প্রতিষ্ঠান 380
  industrialCenterFee: 500, // প্রতিষ্ঠান 200 + ব্যবহারিক কেন্দ্র 300

  // Late fine (০৫-০৬ জানুয়ারি ২০২৭)
  lateFineStudent: 300,
};

// All 6 Diploma-in-Engineering departments in this institute (ordered CST, ET, ENT, TCT, CIVIL, MECH)
const TECH_KEYS: BtebTechKey[] = ['CST', 'ET', 'ENT', 'TCT', 'CIVIL', 'MECH'];

// 2022 Regulation active notice status (Page 1)
const REGULAR_SEMESTERS_2022 = new Set([1, 3, 4, 6, 8]);

type RegulationType = 'REG_2022' | 'REG_2016';
type CalcModeType = 'REGULAR_PLUS_REF' | 'EIGHTH_IRREGULAR' | 'CGPA_IMPROVEMENT';
type MatrixScenario = 'BASE_NO_PRAC' | 'REG' | 'REF_1' | 'REF_2' | 'REF_3';

interface BreakdownLine {
  label: string;
  amount: number;
  tone?: 'default' | 'rose' | 'amber' | 'violet' | 'emerald' | 'sky';
}

const formatTk = (amount: number): string =>
  `৳${Math.max(0, Math.round(Number(amount) || 0)).toLocaleString('en-US')}`;

function getDeptPracticalSubjects(techKey: BtebTechKey, semesterNum: number): BtebCourseEntry[] {
  const courses = BTEB_CURRICULUM_2022[techKey]?.[semesterNum] || [];
  return courses.filter((c) => c.practicalHours > 0);
}

function getDeptTheorySubjects(techKey: BtebTechKey, semesterNum: number): BtebCourseEntry[] {
  const courses = BTEB_CURRICULUM_2022[techKey]?.[semesterNum] || [];
  return courses.filter((c) => c.theoryHours > 0);
}

function getDefaultPracticalCountFor(
  techKey: BtebTechKey,
  semesterNum: number,
  calcMode: CalcModeType,
  hasRef: boolean
): number {
  if (calcMode === 'CGPA_IMPROVEMENT') return 0;
  // On 8th Sem Regular (ঢ / ধ) & Irregular without extra pending practicals:
  // Clause ঢ/ধ covers Industrial Attachment in ৳600 + ৳500 (no separate ৳40 practical row)
  if (semesterNum === 8 && (calcMode === 'REGULAR_PLUS_REF' ? !hasRef : true)) {
    return 0;
  }
  if (semesterNum === 8 && hasRef) {
    return 0; // Referred practical count depends on student's specific failed subjects
  }
  return getDeptPracticalSubjects(techKey, semesterNum).length;
}

function calculateDiplomaFee(params: {
  regulation: RegulationType;
  calcMode: CalcModeType;
  semesterNum: number;
  refSubjects: number;
  refSemesters: number;
  practicalSubjects: number;
  includeAttachment: boolean;
  hasTheoryExam: boolean;
  includeLateFine: boolean;
  isBN: boolean;
}): { lines: BreakdownLine[]; total: number; clause: string } {
  const {
    regulation,
    calcMode,
    semesterNum,
    refSubjects,
    refSemesters,
    practicalSubjects,
    includeAttachment,
    hasTheoryExam,
    includeLateFine,
    isBN,
  } = params;

  const lines: BreakdownLine[] = [];
  let clause = '';

  const docFee = hasTheoryExam ? FEE.qMgmtAndAdmit : FEE.admitPrint;
  const docLabel = hasTheoryExam
    ? isBN
      ? 'প্রশ্নপত্র ব্যবস্থাপনা ও প্রবেশপত্র ফি (৳40 + ৳10)'
      : 'Question Mgmt & Admit Print Fee (৳40 + ৳10)'
    : isBN
    ? 'প্রবেশপত্র প্রিন্ট ফি (তাত্ত্বিক পরীক্ষা নেই তাই ৳40 বাদ)'
    : 'Admit Print Fee Only (No theory exam)';

  const is8th = semesterNum === 8;
  const hasRef = refSubjects > 0;
  const prevSems = hasRef ? Math.max(1, refSemesters) : 0;

  if (calcMode === 'CGPA_IMPROVEMENT') {
    // Clause ভ (Page 8): 2022 Reg 8th Sem passed CGPA improvement
    clause = isBN ? 'ধারা ভ (CGPA মানোন্নয়ন)' : 'Clause ভ (CGPA Improvement)';
    const subCnt = Math.max(1, refSubjects);
    const semCnt = Math.max(1, refSemesters);
    const rawExam = subCnt * FEE.refTheoryPerSubject;
    const examAmt = Math.max(FEE.examBase, rawExam);
    const rawCenter = semCnt * FEE.refCenterPerSem;
    const centerAmt = Math.max(FEE.centerBase, rawCenter);

    lines.push({
      label: isBN
        ? `পরীক্ষার ফি — বোর্ড (${subCnt} × ৳125 = ৳${rawExam}, সর্বনিম্ন ৳700)`
        : `Exam Fee — Board (${subCnt} × ৳125 = ৳${rawExam}, min ৳700)`,
      amount: examAmt,
      tone: 'rose',
    });
    lines.push({
      label: isBN
        ? `কেন্দ্র ফি (${semCnt} × ৳250 = ৳${rawCenter}, সর্বনিম্ন ৳600)`
        : `Center Fee (${semCnt} × ৳250 = ৳${rawCenter}, min ৳600)`,
      amount: centerAmt,
    });
    lines.push({ label: docLabel, amount: docFee });
  } else if (calcMode === 'EIGHTH_IRREGULAR' && is8th) {
    // Clause ত (2022 Reg, Page 6) & Clause প (2016 Reg, Page 7)
    clause =
      regulation === 'REG_2022'
        ? isBN
          ? 'ধারা ত (৮ম অনিয়মিত)'
          : 'Clause ত (8th Irreg.)'
        : isBN
        ? 'ধারা প (২০১৬, ৮ম অনিয়মিত)'
        : 'Clause প (2016, 8th Irreg.)';
    const subCnt = Math.max(1, refSubjects);
    const semCnt = Math.max(1, refSemesters);
    const rawExam = subCnt * FEE.refTheoryPerSubject;
    const examAmt = Math.max(FEE.examBase, rawExam);
    const rawCenter = semCnt * FEE.refCenterPerSem;
    const prevCenterAmt = Math.max(FEE.centerBase, rawCenter);

    lines.push({
      label: isBN
        ? `পরীক্ষার ফি — বোর্ড (${subCnt} × ৳125 = ৳${rawExam}, সর্বনিম্ন ৳700)`
        : `Exam Fee — Board (${subCnt} × ৳125 = ৳${rawExam}, min ৳700)`,
      amount: examAmt,
      tone: 'rose',
    });
    lines.push({
      label: isBN
        ? `নম্বরপত্র ফি — বোর্ড (${semCnt} পর্ব × ৳80)`
        : `Marksheet Fee — Board (${semCnt} sem × ৳80)`,
      amount: semCnt * FEE.marksheetPerSem,
    });
    if (includeAttachment) {
      lines.push({
        label: isBN
          ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট ফি (বই ৳150 + বোর্ড ৳70 + প্রতিষ্ঠান ৳380)'
          : 'Industrial Attachment Fee (৳150 + ৳70 + ৳380)',
        amount: FEE.industrialAttachmentFee,
        tone: 'violet',
      });
    }
    lines.push({
      label: isBN
        ? `কেন্দ্র ফি (${semCnt} × ৳250 = ৳${rawCenter}, সর্বনিম্ন ৳600)`
        : `Prev. Sem Center Fee (${semCnt} × ৳250 = ৳${rawCenter}, min ৳600)`,
      amount: prevCenterAmt,
    });
    if (includeAttachment) {
      lines.push({
        label: isBN
          ? '৮ম পর্বের ইন্ডাস্ট্রিয়াল এটাচমেন্ট কেন্দ্র ফি (৳200 + ৳300)'
          : '8th Sem Industrial Attachment Center Fee (৳200 + ৳300)',
        amount: FEE.industrialCenterFee,
        tone: 'violet',
      });
    }
    if (practicalSubjects > 0) {
      lines.push({
        label: isBN
          ? `ব্যবহারিক পরীক্ষার ফি (${practicalSubjects} × ৳40)`
          : `Practical Exam Fee (${practicalSubjects} × ৳40)`,
        amount: practicalSubjects * FEE.practicalPerSubject,
        tone: 'sky',
      });
    }
    lines.push({ label: docLabel, amount: docFee });
  } else if (is8th) {
    // 8th Sem Regular (with or without referred)
    if (regulation === 'REG_2022') {
      if (!hasRef) {
        // Clause ঢ (Page 6): 6 rows ONLY -> ৳2,200 (NO ৳50 Q.Mgmt, NO separate ৳40 practical!)
        clause = isBN ? 'ধারা ঢ (২০২২, ৮ম নিয়মিত)' : 'Clause ঢ (2022, 8th Reg.)';
        lines.push({ label: isBN ? 'পরীক্ষার ফি — বোর্ড' : 'Exam Fee — Board', amount: FEE.examBase });
        lines.push({ label: isBN ? 'নম্বরপত্র ফি — বোর্ড (১ পর্ব)' : 'Marksheet Fee — Board (1 sem)', amount: FEE.marksheetPerSem });
        lines.push({ label: isBN ? 'সমন্বিত একাডেমিক ট্রান্সক্রিপ্ট ফি — বোর্ড' : 'Combined Academic Transcript Fee', amount: FEE.transcript2022, tone: 'violet' });
        lines.push({ label: isBN ? 'সনদ ফি — বোর্ড' : 'Certificate Fee — Board', amount: FEE.certificate8th, tone: 'violet' });
        lines.push({ label: isBN ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট ফি (বই ৳150 + বোর্ড ৳70 + প্রতি. ৳380)' : 'Industrial Attachment Fee (৳150 + ৳70 + ৳380)', amount: FEE.industrialAttachmentFee, tone: 'violet' });
        lines.push({ label: isBN ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট পরীক্ষার কেন্দ্র ফি (৳200 + ৳300)' : 'Industrial Attachment Center Fee (৳200 + ৳300)', amount: FEE.industrialCenterFee, tone: 'violet' });
      } else {
        // Clause ণ (Page 6): 8 rows -> ৳2,705 (+1P, 1 Ref)
        clause = isBN ? 'ধারা ণ (২০২২, ৮ম নিয়মিত + রেফার্ড)' : 'Clause ণ (2022, 8th + Ref)';
        const totalSems = 1 + prevSems;
        lines.push({ label: isBN ? 'পরীক্ষার ফি — বোর্ড (৮ম পর্ব)' : 'Exam Fee — Board (8th Sem)', amount: FEE.examBase });
        lines.push({ label: isBN ? `১ম–৭ম পর্বের অকৃতকার্য বিষয় (${refSubjects} × ৳125)` : `1st–7th Failed Subjects (${refSubjects} × ৳125)`, amount: refSubjects * FEE.refTheoryPerSubject, tone: 'rose' });
        lines.push({ label: isBN ? `নম্বরপত্র ফি — বোর্ড (${totalSems} পর্ব × ৳80)` : `Marksheet Fee — Board (${totalSems} sem × ৳80)`, amount: totalSems * FEE.marksheetPerSem });
        lines.push({ label: isBN ? 'সমন্বিত একাডেমিক ট্রান্সক্রিপ্ট ফি — বোর্ড' : 'Combined Academic Transcript Fee', amount: FEE.transcript2022, tone: 'violet' });
        lines.push({ label: isBN ? 'সনদ ফি — বোর্ড' : 'Certificate Fee — Board', amount: FEE.certificate8th, tone: 'violet' });
        lines.push({ label: isBN ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট ফি (বই ৳150 + বোর্ড ৳70 + প্রতি. ৳380)' : 'Industrial Attachment Fee (৳150 + ৳70 + ৳380)', amount: FEE.industrialAttachmentFee, tone: 'violet' });
        lines.push({ label: isBN ? '৮ম পর্বের এটাচমেন্ট কেন্দ্র ফি (৳200 + ৳300)' : '8th Sem Attachment Center Fee (৳200 + ৳300)', amount: FEE.industrialCenterFee, tone: 'violet' });
        lines.push({ label: isBN ? `১ম–৭ম অকৃতকার্য পর্বের কেন্দ্র ফি (${prevSems} × ৳250)` : `1st–7th Failed Sem Center Fee (${prevSems} × ৳250)`, amount: prevSems * FEE.refCenterPerSem, tone: 'rose' });
        if (practicalSubjects > 0) {
          lines.push({
            label: isBN
              ? `ব্যবহারিক ফি (৮ম ব্যতীত: ${practicalSubjects} × ৳40)`
              : `Practical Fee (excl. 8th: ${practicalSubjects} × ৳40)`,
            amount: practicalSubjects * FEE.practicalPerSubject,
            tone: 'sky',
          });
        }
        lines.push({ label: docLabel, amount: docFee });
      }
    } else {
      // 2016 Regulation 8th Sem (ধ / ন, Page 7) — NO ৳200 Transcript fee!
      if (!hasRef) {
        // Clause ধ: 5 rows -> ৳2,000
        clause = isBN ? 'ধারা ধ (২০১৬, ৮ম নিয়মিত)' : 'Clause ধ (2016, 8th Reg.)';
        lines.push({ label: isBN ? 'পরীক্ষার ফি — বোর্ড' : 'Exam Fee — Board', amount: FEE.examBase });
        lines.push({ label: isBN ? 'নম্বরপত্র ফি — বোর্ড (১ পর্ব)' : 'Marksheet Fee — Board (1 sem)', amount: FEE.marksheetPerSem });
        lines.push({ label: isBN ? 'সনদ ফি — বোর্ড' : 'Certificate Fee — Board', amount: FEE.certificate8th, tone: 'violet' });
        lines.push({ label: isBN ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট ফি (বই ৳150 + বোর্ড ৳70 + প্রতি. ৳380)' : 'Industrial Attachment Fee (৳150 + ৳70 + ৳380)', amount: FEE.industrialAttachmentFee, tone: 'violet' });
        lines.push({ label: isBN ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট পরীক্ষার কেন্দ্র ফি (৳200 + ৳300)' : 'Industrial Attachment Center Fee (৳200 + ৳300)', amount: FEE.industrialCenterFee, tone: 'violet' });
      } else {
        // Clause ন: 7 rows -> ৳2,505 (+1P, 1 Ref)
        clause = isBN ? 'ধারা ন (২০১৬, ৮ম নিয়মিত + রেফার্ড)' : 'Clause ন (2016, 8th + Ref)';
        const totalSems = 1 + prevSems;
        lines.push({ label: isBN ? 'পরীক্ষার ফি — বোর্ড (৮ম পর্ব)' : 'Exam Fee — Board (8th Sem)', amount: FEE.examBase });
        lines.push({ label: isBN ? `৪র্থ–৭ম পর্বের অকৃতকার্য বিষয় (${refSubjects} × ৳125)` : `4th–7th Failed Subjects (${refSubjects} × ৳125)`, amount: refSubjects * FEE.refTheoryPerSubject, tone: 'rose' });
        lines.push({ label: isBN ? `নম্বরপত্র ফি — বোর্ড (${totalSems} পর্ব × ৳80)` : `Marksheet Fee — Board (${totalSems} sem × ৳80)`, amount: totalSems * FEE.marksheetPerSem });
        lines.push({ label: isBN ? 'সনদ ফি — বোর্ড' : 'Certificate Fee — Board', amount: FEE.certificate8th, tone: 'violet' });
        lines.push({ label: isBN ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট ফি (বই ৳150 + বোর্ড ৳70 + প্রতি. ৳380)' : 'Industrial Attachment Fee (৳150 + ৳70 + ৳380)', amount: FEE.industrialAttachmentFee, tone: 'violet' });
        lines.push({ label: isBN ? '৮ম পর্বের এটাচমেন্ট কেন্দ্র ফি (৳200 + ৳300)' : '8th Sem Attachment Center Fee (৳200 + ৳300)', amount: FEE.industrialCenterFee, tone: 'violet' });
        lines.push({ label: isBN ? `৪র্থ–৭ম অকৃতকার্য পর্বের কেন্দ্র ফি (${prevSems} × ৳250)` : `4th–7th Failed Sem Center Fee (${prevSems} × ৳250)`, amount: prevSems * FEE.refCenterPerSem, tone: 'rose' });
        if (practicalSubjects > 0) {
          lines.push({
            label: isBN ? `ব্যবহারিক ফি (${practicalSubjects} × ৳40)` : `Practical Fee (${practicalSubjects} × ৳40)`,
            amount: practicalSubjects * FEE.practicalPerSubject,
            tone: 'sky',
          });
        }
        lines.push({ label: docLabel, amount: docFee });
      }
    }
  } else {
    // 1st–7th Sem (2022 Reg: ক–ড) or 6th Sem (2016 Reg: থ/দ)
    const clausesBN: Record<number, string> = {
      1: 'ধারা ক',
      2: hasRef ? 'ধারা গ' : 'ধারা খ',
      3: hasRef ? 'ধারা ঙ' : 'ধারা ঘ',
      4: hasRef ? 'ধারা ছ' : 'ধারা চ',
      5: hasRef ? 'ধারা ঝ' : 'ধারা জ',
      6: regulation === 'REG_2016' ? (hasRef ? 'ধারা দ (২০১৬)' : 'ধারা থ (২০১৬)') : hasRef ? 'ধারা ট' : 'ধারা ঞ',
      7: hasRef ? 'ধারা ড' : 'ধারা ঠ',
    };
    clause = isBN ? clausesBN[semesterNum] || `পর্ব ${semesterNum}` : `Sem ${semesterNum}`;
    const totalSems = 1 + prevSems;

    lines.push({
      label: isBN ? `পরীক্ষার ফি — বোর্ড (${semesterNum}তম পর্ব)` : `Exam Fee — Board (Sem ${semesterNum})`,
      amount: FEE.examBase,
    });
    if (hasRef && semesterNum > 1) {
      lines.push({
        label: isBN
          ? `পূর্ববর্তী অকৃতকার্য বিষয় (${refSubjects} × ৳125)`
          : `Prev. Failed Subjects (${refSubjects} × ৳125)`,
        amount: refSubjects * FEE.refTheoryPerSubject,
        tone: 'rose',
      });
    }
    lines.push({
      label: isBN
        ? `নম্বরপত্র ফি — বোর্ড (${totalSems} পর্ব × ৳80)`
        : `Marksheet Fee — Board (${totalSems} sem × ৳80)`,
      amount: totalSems * FEE.marksheetPerSem,
    });
    lines.push({
      label: isBN ? 'কেন্দ্র ফি (চলতি পর্ব)' : 'Center Fee (Current Sem)',
      amount: FEE.centerBase,
    });
    if (hasRef && semesterNum > 1) {
      lines.push({
        label: isBN
          ? `পূর্ববর্তী অকৃতকার্য পর্বের কেন্দ্র ফি (${prevSems} × ৳250)`
          : `Prev. Failed Sem Center Fee (${prevSems} × ৳250)`,
        amount: prevSems * FEE.refCenterPerSem,
        tone: 'rose',
      });
    }
    if (practicalSubjects > 0) {
      lines.push({
        label: isBN
          ? `ব্যবহারিক পরীক্ষার ফি (${practicalSubjects}টি বিষয় × ৳40 — কেন্দ্র পাবে)`
          : `Practical Exam Fee (${practicalSubjects} sub × ৳40 — Center)`,
        amount: practicalSubjects * FEE.practicalPerSubject,
        tone: 'sky',
      });
    }
    lines.push({ label: docLabel, amount: docFee });
  }

  if (includeLateFine) {
    lines.push({
      label: isBN
        ? `বিলম্ব ফি (${NOTICE.lateWindowBN})`
        : `Late Fine (${NOTICE.lateWindowEN})`,
      amount: FEE.lateFineStudent,
      tone: 'amber',
    });
  }

  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  return { lines, total, clause };
}

export const FormFillupFeeChart: React.FC<FormFillupFeeChartProps> = ({
  mode,
  onUseAmount,
}) => {
  const { currentStudent, results, language } = useApp();
  const isBN = language === 'BN';

  const studentTechKey: BtebTechKey =
    mode === 'STUDENT' && currentStudent?.department
      ? resolveBtebTechKey(currentStudent.department)
      : 'CST';

  const [selectedTech, setSelectedTech] = useState<BtebTechKey>(studentTechKey);
  const [regulation, setRegulation] = useState<RegulationType>('REG_2022');
  const [calcMode, setCalcMode] = useState<CalcModeType>('REGULAR_PLUS_REF');
  const [selectedSem, setSelectedSem] = useState<string>(
    mode === 'STUDENT' && currentStudent?.semester
      ? currentStudent.semester
      : '6th Semester'
  );
  const [refSubjectsOverride, setRefSubjectsOverride] = useState<number | null>(null);
  const [refSemestersOverride, setRefSemestersOverride] = useState<number | null>(null);
  // null => auto-load exact practical subject count from selected department's BTEB 2022 syllabus
  const [practicalOverride, setPracticalOverride] = useState<number | null>(null);
  const [includeAttachment, setIncludeAttachment] = useState<boolean>(false);
  const [hasTheoryExam, setHasTheoryExam] = useState<boolean>(true);
  const [includeLateFine, setIncludeLateFine] = useState<boolean>(false);
  const [matrixScenario, setMatrixScenario] = useState<MatrixScenario>('REG');
  const [showPracticalList, setShowPracticalList] = useState<boolean>(false);

  useEffect(() => {
    if (mode === 'STUDENT' && currentStudent?.department) {
      setSelectedTech(resolveBtebTechKey(currentStudent.department));
    }
  }, [mode, currentStudent?.department]);

  useEffect(() => {
    if (mode === 'STUDENT' && currentStudent?.semester) {
      setSelectedSem(currentStudent.semester);
    }
  }, [mode, currentStudent?.semester]);

  useEffect(() => {
    if (regulation === 'REG_2016') {
      const n = extractSemesterNumber(selectedSem);
      if (n !== 6 && n !== 8) setSelectedSem('6th Semester');
      if (calcMode === 'CGPA_IMPROVEMENT') setCalcMode('REGULAR_PLUS_REF');
    }
  }, [regulation, selectedSem, calcMode]);

  useEffect(() => {
    const n = extractSemesterNumber(selectedSem);
    if (n !== 8 && calcMode === 'EIGHTH_IRREGULAR') {
      setCalcMode('REGULAR_PLUS_REF');
    }
    if (n === 1 && refSubjectsOverride !== null && refSubjectsOverride > 0 && calcMode === 'REGULAR_PLUS_REF') {
      setRefSubjectsOverride(0);
    }
  }, [selectedSem, calcMode, refSubjectsOverride]);

  const semesterNum = extractSemesterNumber(selectedSem) || 1;
  const is8th = semesterNum === 8;
  const techMeta = BTEB_TECH_CATALOG[selectedTech];

  // Auto-detect failed subjects and distinct failed semesters from published results (for matching dept)
  const autoReferred = useMemo(() => {
    if (mode !== 'STUDENT' || !currentStudent) return { subjects: 0, semesters: 0 };
    if (selectedTech !== studentTechKey) return { subjects: 0, semesters: 0 };
    const myRes = (results || []).filter((r) => matchesStudent(r, currentStudent));
    let subjects = 0;
    const semSet = new Set<string>();
    for (const semRes of myRes) {
      let hasFail = false;
      for (const sub of semRes.subjectResults || []) {
        const g = String(sub.grade || '').trim().toUpperCase();
        if (g === 'F' || g === 'REFERRED' || g === 'FAIL' || Number(sub.gradePoint) === 0) {
          subjects += 1;
          hasFail = true;
        }
      }
      if (hasFail && semRes.semester) semSet.add(semRes.semester);
    }
    return { subjects, semesters: semSet.size };
  }, [mode, currentStudent, results, selectedTech, studentTechKey]);

  const needsRef = calcMode === 'EIGHTH_IRREGULAR' || calcMode === 'CGPA_IMPROVEMENT';
  const allowRefInCurrent = semesterNum > 1 || needsRef;

  const activeRefSubjects = !allowRefInCurrent
    ? 0
    : refSubjectsOverride !== null
    ? Math.max(needsRef ? 1 : 0, refSubjectsOverride)
    : needsRef && autoReferred.subjects === 0
    ? 1
    : autoReferred.subjects;

  const maxPrevSems = Math.max(1, needsRef ? 7 : semesterNum - 1 || 1);
  const rawPrevSems =
    refSemestersOverride !== null
      ? refSemestersOverride
      : autoReferred.semesters || 1;
  const effectiveRefSemesters =
    activeRefSubjects > 0 || needsRef
      ? Math.min(maxPrevSems, Math.max(1, rawPrevSems))
      : 0;

  // Department-specific practical subjects from BTEB_CURRICULUM_2022
  const syllabusPracticalSubjects = useMemo(
    () => getDeptPracticalSubjects(selectedTech, semesterNum),
    [selectedTech, semesterNum]
  );
  const syllabusTheorySubjects = useMemo(
    () => getDeptTheorySubjects(selectedTech, semesterNum),
    [selectedTech, semesterNum]
  );
  const defaultPracticalCount = useMemo(
    () =>
      getDefaultPracticalCountFor(
        selectedTech,
        semesterNum,
        calcMode,
        activeRefSubjects > 0
      ),
    [selectedTech, semesterNum, calcMode, activeRefSubjects]
  );
  const activePracticalSubjects =
    practicalOverride !== null ? practicalOverride : defaultPracticalCount;

  const calcResult = useMemo(
    () =>
      calculateDiplomaFee({
        regulation,
        calcMode,
        semesterNum,
        refSubjects: activeRefSubjects,
        refSemesters: effectiveRefSemesters,
        practicalSubjects: activePracticalSubjects,
        includeAttachment,
        hasTheoryExam,
        includeLateFine,
        isBN,
      }),
    [
      regulation,
      calcMode,
      semesterNum,
      activeRefSubjects,
      effectiveRefSemesters,
      activePracticalSubjects,
      includeAttachment,
      hasTheoryExam,
      includeLateFine,
      isBN,
    ]
  );

  // Quick compare chips (uses active department's practical count)
  const quickChips = useMemo(() => {
    const counts = !allowRefInCurrent ? [0] : needsRef ? [1, 2, 3, 6] : [0, 1, 2, 3];
    return counts.map((cnt) => {
      const sems = cnt === 0 ? 0 : Math.max(1, effectiveRefSemesters || 1);
      const prac =
        practicalOverride !== null
          ? practicalOverride
          : getDefaultPracticalCountFor(selectedTech, semesterNum, calcMode, cnt > 0);
      const { total } = calculateDiplomaFee({
        regulation,
        calcMode,
        semesterNum,
        refSubjects: cnt,
        refSemesters: sems,
        practicalSubjects: prac,
        includeAttachment,
        hasTheoryExam,
        includeLateFine,
        isBN,
      });
      return { count: cnt, total };
    });
  }, [
    allowRefInCurrent,
    needsRef,
    effectiveRefSemesters,
    practicalOverride,
    selectedTech,
    regulation,
    calcMode,
    semesterNum,
    includeAttachment,
    hasTheoryExam,
    includeLateFine,
    isBN,
  ]);

  // All-Department Matrix helper
  const getMatrixCell = (tech: BtebTechKey, semNum: number) => {
    const pracCount =
      matrixScenario === 'BASE_NO_PRAC'
        ? 0
        : semNum === 8
        ? 0
        : getDeptPracticalSubjects(tech, semNum).length;

    const refSub =
      matrixScenario === 'REF_1'
        ? 1
        : matrixScenario === 'REF_2'
        ? 2
        : matrixScenario === 'REF_3'
        ? 3
        : 0;

    if (semNum === 1 && refSub > 0) {
      return { total: null, pracCount };
    }

    const { total } = calculateDiplomaFee({
      regulation: 'REG_2022',
      calcMode: 'REGULAR_PLUS_REF',
      semesterNum: semNum,
      refSubjects: refSub,
      refSemesters: refSub > 0 ? 1 : 0,
      practicalSubjects: pracCount,
      includeAttachment: true,
      hasTheoryExam: true,
      includeLateFine,
      isBN: false,
    });
    return { total, pracCount };
  };

  const handleSelectDeptAndSem = (tech: BtebTechKey, sem: string) => {
    setSelectedTech(tech);
    setRegulation('REG_2022');
    setCalcMode('REGULAR_PLUS_REF');
    setSelectedSem(sem);
    setPracticalOverride(null); // snap to that department's exact syllabus practical count
  };

  const handlePrintChart = () => {
    const matrixHeaders = TECH_KEYS.map(
      (k) => `<th>${k} (${BTEB_TECH_CATALOG[k].btebCode})</th>`
    ).join('');

    const matrixRows = SEMESTER_OPTIONS.map((sem, idx) => {
      const num = idx + 1;
      const cells = TECH_KEYS.map((tech) => {
        const prac = num === 8 ? 0 : getDeptPracticalSubjects(tech, num).length;
        const total = calculateDiplomaFee({
          regulation: 'REG_2022',
          calcMode: 'REGULAR_PLUS_REF',
          semesterNum: num,
          refSubjects: 0,
          refSemesters: 0,
          practicalSubjects: prac,
          includeAttachment: true,
          hasTheoryExam: true,
          includeLateFine: false,
          isBN: false,
        }).total;
        return `<td class="value-col"><strong>${escapeHtml(formatTk(total))}</strong>${
          num === 8 ? '' : `<br/><span style="font-size:9px;color:#64748b;">(${prac}P)</span>`
        }</td>`;
      }).join('');
      return `<tr><td class="label-col"><strong>${escapeHtml(sem)}</strong></td>${cells}</tr>`;
    }).join('');

    const deptRowsHtml = SEMESTER_OPTIONS.map((sem, idx) => {
      const num = idx + 1;
      const isFinal = num === 8;
      const prac = isFinal ? 0 : getDeptPracticalSubjects(selectedTech, num).length;
      const reg = calculateDiplomaFee({
        regulation: 'REG_2022',
        calcMode: 'REGULAR_PLUS_REF',
        semesterNum: num,
        refSubjects: 0,
        refSemesters: 0,
        practicalSubjects: prac,
        includeAttachment: true,
        hasTheoryExam: true,
        includeLateFine: false,
        isBN: false,
      }).total;
      const r1 = calculateDiplomaFee({
        regulation: 'REG_2022',
        calcMode: 'REGULAR_PLUS_REF',
        semesterNum: num,
        refSubjects: 1,
        refSemesters: 1,
        practicalSubjects: prac,
        includeAttachment: true,
        hasTheoryExam: true,
        includeLateFine: false,
        isBN: false,
      }).total;
      return `
        <tr>
          <td class="label-col"><strong>${escapeHtml(sem)}</strong> (${REGULAR_SEMESTERS_2022.has(num) ? 'Regular' : 'Irregular'})</td>
          <td class="value-col">৳700</td>
          <td class="value-col">৳80</td>
          <td class="value-col">${isFinal ? '৳500' : '৳600'}</td>
          <td class="value-col">${isFinal ? '৳0*' : '৳50'}</td>
          <td class="value-col">${isFinal ? '—' : `${prac}×40 = ৳${prac * 40}`}</td>
          <td class="value-col">${isFinal ? '৳920' : '—'}</td>
          <td class="value-col"><strong>${escapeHtml(formatTk(reg))}</strong></td>
          <td class="value-col">${num === 1 ? '—' : escapeHtml(formatTk(r1))}</td>
          <td class="value-col">${num === 1 ? '—' : escapeHtml(formatTk(r1 + 125))}</td>
          <td class="value-col">${num === 1 ? '—' : escapeHtml(formatTk(r1 + 250))}</td>
        </tr>`;
    }).join('');

    const html = `
      <div class="header-bar">
        <div class="header-left">
          <h1>BTEB Diploma-in-Engineering 2026 — Department-wise Form Fill-up Chart</h1>
          <p>Memo: ${escapeHtml(NOTICE.memoEN)} • Date: ${escapeHtml(NOTICE.dateEN)} • Exam Starts: ${escapeHtml(NOTICE.examStartEN)}</p>
        </div>
        <div class="header-badge">DIPLOMA 2026</div>
      </div>

      <div class="card-section">
        <div class="card-header"><span>All Departments — Regular Total (Base + Dept. Practical × ৳40)</span><span>Form: ${escapeHtml(NOTICE.formWindowEN)}</span></div>
        <table class="details-table">
          <tr><th>Semester</th>${matrixHeaders}</tr>
          ${matrixRows}
        </table>
      </div>

      <div class="card-section" style="margin-top:12px;">
        <div class="card-header"><span>${escapeHtml(techMeta.shortCode)} — ${escapeHtml(techMeta.name)} (Code ${escapeHtml(techMeta.btebCode)})</span><span>2022 Regulation</span></div>
        <table class="details-table">
          <tr>
            <th>Semester</th><th>Exam</th><th>Marksheet</th><th>Center</th><th>Q. Mgmt</th><th>Practical</th><th>8th Extra</th><th>Regular</th><th>+1P, 1 Ref</th><th>+1P, 2 Ref</th><th>+1P, 3 Ref</th>
          </tr>
          ${deptRowsHtml}
        </table>
      </div>

      <div class="card-section" style="margin-top:12px;">
        <div class="card-header"><span>2016 Regulation & Special Clauses (Base Excl. Practical)</span><span>Late Fine (05–06 Jan): +৳300</span></div>
        <table class="details-table">
          <tr><th>Category / Clause</th><th>Calculation</th><th>Total</th></tr>
          <tr><td class="label-col">2016 Reg — 6th Sem (Clause Tha)</td><td class="value-col">700 + 80 + 600 + 50 (+ prac×40)</td><td class="value-col"><strong>৳1,430+</strong></td></tr>
          <tr><td class="label-col">2016 Reg — 8th Sem Reg (Clause Dha)</td><td class="value-col">700 + 80 + 120 + 600 + 500</td><td class="value-col"><strong>৳2,000</strong></td></tr>
          <tr><td class="label-col">2016 Reg — 8th +1P, 1 Ref (Clause Na)</td><td class="value-col">825 + 160 + 120 + 600 + 750 + 50</td><td class="value-col"><strong>৳2,505</strong></td></tr>
          <tr><td class="label-col">2022 Reg — 8th Irreg. (Clause Ta, no attach.)</td><td class="value-col">700(min) + 80 + 600(min) + 50</td><td class="value-col"><strong>৳1,430+</strong></td></tr>
          <tr><td class="label-col">2016 Makeup (Clause Pha, Inst. Eval.)</td><td class="value-col">300 + 250 + 50 (+ prac×40)</td><td class="value-col"><strong>৳600+</strong></td></tr>
          <tr><td class="label-col">Allied 2nd Sem Makeup (Clause Ba)</td><td class="value-col">700 + 80 + 120 + 600 + 50</td><td class="value-col"><strong>৳1,550+</strong></td></tr>
          <tr><td class="label-col">CGPA Improvement (Clause Bha)</td><td class="value-col">700(min) + 600(min) + 50</td><td class="value-col"><strong>৳1,350+</strong></td></tr>
        </table>
      </div>

      <div class="footer-stamp">
        <div class="security-block">
          *Base fee is identical across all Diploma-in-Engineering technologies (1st–7th: ৳1,430 • 8th Reg: ৳2,200). Totals differ solely by each department's practical subject count × ৳40.<br/>
          *Helpline: Form Fill-up 01332119016 • Login 01330947864 • Re-admit 01332119015 • General 01790284771
        </div>
        <div class="signature-block"><div class="sig-line">Accounts / Registrar Office</div></div>
      </div>`;
    printDocumentWindow(`BTEB_Diploma_2026_${selectedTech}_Fee_Chart`, html);
  };

  const semesterSelectOptions =
    regulation === 'REG_2016' ? ['6th Semester', '8th Semester'] : SEMESTER_OPTIONS;

  const matrixScenarioOptions: Array<{ id: MatrixScenario; labelBN: string; labelEN: string }> = [
    { id: 'REG', labelBN: 'নিয়মিত (ব্যবহারিকসহ)', labelEN: 'Regular (+Prac)' },
    { id: 'BASE_NO_PRAC', labelBN: 'মূল ফি (ব্যব. ছাড়া)', labelEN: 'Base (No Prac)' },
    { id: 'REF_1', labelBN: '+১ পর্ব, ১ রেফ', labelEN: '+1P, 1 Ref' },
    { id: 'REF_2', labelBN: '+১ পর্ব, ২ রেফ', labelEN: '+1P, 2 Ref' },
    { id: 'REF_3', labelBN: '+১ পর্ব, ৩ রেফ', labelEN: '+1P, 3 Ref' },
  ];

  return (
    <div className="space-y-5">
      {/* Official Diploma Branch Notice Header */}
      <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-indigo-950/95 to-emerald-950/75 p-5 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-indigo-500/20 blur-3xl" />

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-0.5 text-[11px] font-bold text-emerald-300">
              <Sparkles className="h-3 w-3" />
              <span>
                {isBN
                  ? `ডিপ্লোমা শাখা • স্মারক: ${NOTICE.memoBN} • ${NOTICE.dateBN}`
                  : `Diploma Branch • Memo: ${NOTICE.memoEN} • ${NOTICE.dateEN}`}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight sm:text-xl">
              {isBN
                ? 'সকল ডিপার্টমেন্ট ও পর্বভিত্তিক ফরম ফিলাপ ফি চার্ট (২০২৬)'
                : 'Department-wise & Semester-wise Form Fill-up Fee Chart (2026)'}
            </h2>
            <p className="max-w-3xl text-xs text-slate-300">
              {isBN
                ? 'CST, ET, ENT, TCT, CIVIL ও MECH — প্রতিটি ডিপার্টমেন্টের মূল বোর্ড ফি একই (১ম–৭ম: ৳1,430, ৮ম নিয়মিত: ৳2,200); কেবল প্রতিটি পর্বের প্রকৃত ব্যবহারিক বিষয়ের সংখ্যা × ৳40 যোগ হয়ে মোট ফি নির্ধারিত হয়।'
                : 'Base BTEB fee is identical across CST, ET, ENT, TCT, CIVIL & MECH (1st–7th: ৳1,430; 8th Regular: ৳2,200). Totals differ by each department’s exact syllabus practical subjects × ৳40.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handlePrintChart}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-[11px] font-bold text-white hover:bg-white/20 transition cursor-pointer shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{isBN ? 'ডিপার্টমেন্ট চার্ট প্রিন্ট' : 'Print Dept. Chart'}</span>
          </button>
        </div>

        {/* ছক-১ Exact Dates */}
        <div className="relative mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 text-xs">
          <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
              <CalendarDays className="h-3 w-3" />
              <span>{isBN ? 'ফরম ফিলাপ (বিলম্ব ছাড়া)' : 'Form Fill-up (Regular)'}</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-extrabold text-white">
              {isBN ? NOTICE.formWindowBN : NOTICE.formWindowEN}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-300">
              <AlertCircle className="h-3 w-3" />
              <span>{isBN ? 'বিলম্ব ফিসহ (+৳300)' : 'With Late Fine (+৳300)'}</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-extrabold text-white">
              {isBN ? NOTICE.lateWindowBN : NOTICE.lateWindowEN}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-sky-300">
              <CheckCircle2 className="h-3 w-3" />
              <span>{isBN ? 'প্রবেশপত্র ডাউনলোড' : 'Admit Download'}</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-extrabold text-white">
              {isBN ? NOTICE.admitWindowBN : NOTICE.admitWindowEN}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-violet-300">
              <CalendarDays className="h-3 w-3" />
              <span>{isBN ? 'পরীক্ষা শুরু' : 'Exam Starts'}</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-extrabold text-white">
              {isBN ? NOTICE.examStartBN : NOTICE.examStartEN}
            </div>
          </div>
        </div>
      </div>

      {/* NEW: All-Department × Semester Master Matrix (CST, ET, ENT, TCT, CIVIL, MECH) */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isBN
                  ? 'সব ডিপার্টমেন্ট একনজরে (CST, ET, ENT, TCT, CIVIL, MECH)'
                  : 'All Departments at a Glance (CST, ET, ENT, TCT, CIVIL, MECH)'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBN
                  ? 'যেকোনো ডিপার্টমেন্ট ও পর্বের ঘরে ক্লিক করলে নিচের ক্যালকুলেটরে সেই বিষয়ের সম্পূর্ণ হিসাব লোড হবে'
                  : 'Click any department & semester cell to load its exact breakdown & practical subjects below'}
              </p>
            </div>
          </div>

          {/* Scenario Toggle */}
          <div className="flex flex-wrap gap-1.5">
            {matrixScenarioOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMatrixScenario(opt.id)}
                className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  matrixScenario === opt.id
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {isBN ? opt.labelBN : opt.labelEN}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-bold">{isBN ? 'পর্ব (ধারা)' : 'Semester'}</th>
                {TECH_KEYS.map((key) => {
                  const meta = BTEB_TECH_CATALOG[key];
                  const isMyDept = mode === 'STUDENT' && studentTechKey === key;
                  const isActiveDept = selectedTech === key;
                  return (
                    <th
                      key={key}
                      onClick={() => {
                        setSelectedTech(key);
                        setPracticalOverride(null);
                      }}
                      className={`px-3 py-3 text-right font-extrabold cursor-pointer transition ${
                        isActiveDept
                          ? 'bg-indigo-100/70 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex flex-col items-end">
                        <span className="inline-flex items-center gap-1">
                          {meta.shortCode}
                          {isMyDept && (
                            <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] font-bold text-emerald-600 dark:text-emerald-300">
                              {isBN ? 'আপনি' : 'You'}
                            </span>
                          )}
                        </span>
                        <span className="text-[9px] font-semibold text-slate-400">
                          {isBN ? `কোড ${meta.btebCode}` : `Code ${meta.btebCode}`}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {SEMESTER_OPTIONS.map((sem, idx) => {
                const num = idx + 1;
                const isRegNotice = REGULAR_SEMESTERS_2022.has(num);
                const isMySem =
                  mode === 'STUDENT' && matchesSemester(sem, currentStudent?.semester || '');

                return (
                  <tr
                    key={sem}
                    className={
                      isMySem
                        ? 'bg-emerald-50/30 dark:bg-emerald-950/15'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{sem}</span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                            isRegNotice
                              ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                              : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {isRegNotice ? (isBN ? 'নিয়মিত' : 'Reg') : isBN ? 'অনিয়মিত' : 'Irreg'}
                        </span>
                      </div>
                    </td>
                    {TECH_KEYS.map((key) => {
                      const { total, pracCount } = getMatrixCell(key, num);
                      const isActiveCell =
                        selectedTech === key && matchesSemester(sem, selectedSem);
                      const isMyCell = mode === 'STUDENT' && studentTechKey === key && isMySem;

                      return (
                        <td
                          key={`${key}-${num}`}
                          onClick={() => total !== null && handleSelectDeptAndSem(key, sem)}
                          className={`px-3 py-2.5 text-right transition ${
                            total === null
                              ? 'text-slate-300 dark:text-slate-700'
                              : 'cursor-pointer'
                          } ${
                            isActiveCell
                              ? 'bg-indigo-600 text-white shadow-inner'
                              : isMyCell
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                              : selectedTech === key
                              ? 'bg-indigo-50/60 text-slate-900 hover:bg-indigo-100/70 dark:bg-indigo-950/30 dark:text-white dark:hover:bg-indigo-950/60'
                              : 'text-slate-800 hover:bg-indigo-50/60 dark:text-slate-200 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          {total === null ? (
                            <span className="font-mono text-xs">—</span>
                          ) : (
                            <div className="flex flex-col items-end leading-tight">
                              <span className="font-mono text-xs font-extrabold">
                                {formatTk(total)}
                              </span>
                              <span
                                className={`text-[9px] font-semibold ${
                                  isActiveCell
                                    ? 'text-indigo-100'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {num === 8
                                  ? isBN
                                    ? 'এটাচমেন্ট'
                                    : 'Attach.'
                                  : matrixScenario === 'BASE_NO_PRAC'
                                  ? isBN
                                    ? 'মূল ফি'
                                    : 'Base'
                                  : isBN
                                  ? `${pracCount} ব্যব. (+৳${pracCount * 40})`
                                  : `${pracCount}P (+৳${pracCount * 40})`}
                              </span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Exact Official Interactive Calculator */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
        {/* Department Pills Bar */}
        <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
            {isBN ? 'ডিপার্টমেন্ট:' : 'Department:'}
          </span>
          {TECH_KEYS.map((key) => {
            const meta = BTEB_TECH_CATALOG[key];
            const isSelected = selectedTech === key;
            const isMyDept = mode === 'STUDENT' && studentTechKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedTech(key);
                  setPracticalOverride(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span>{meta.shortCode}</span>
                <span
                  className={`font-mono text-[10px] ${
                    isSelected ? 'text-emerald-100' : 'text-slate-400'
                  }`}
                >
                  {meta.btebCode}
                </span>
                {isMyDept && (
                  <span
                    className={`rounded px-1 text-[9px] font-bold ${
                      isSelected
                        ? 'bg-white/25 text-white'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    }`}
                  >
                    {isBN ? 'আপনি' : 'You'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-3 border-b border-slate-100 pb-4 xl:flex-row xl:items-center xl:justify-between dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                <span>
                  {isBN
                    ? `${techMeta.shortCode} — ${selectedSem} হিসাব`
                    : `${techMeta.shortCode} — ${selectedSem} Calculation`}
                </span>
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                  {calcResult.clause}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBN
                  ? `${techMeta.nameBn} (কোড: ${techMeta.btebCode}) • সিলেবাসের ব্যবহারিক বিষয় অটো-যুক্ত হয়েছে`
                  : `${techMeta.name} (Code: ${techMeta.btebCode}) • Auto-loaded exact syllabus practical subjects`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Regulation Switch */}
            <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setRegulation('REG_2022');
                  setPracticalOverride(null);
                }}
                className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                  regulation === 'REG_2022'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isBN ? '২০২২ প্রবিধান' : '2022 Reg'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegulation('REG_2016');
                  setPracticalOverride(null);
                }}
                className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                  regulation === 'REG_2016'
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isBN ? '২০১৬ (৬ষ্ঠ/৮ম)' : '2016 (6th/8th)'}
              </button>
            </div>

            {/* Semester Dropdown */}
            <select
              value={selectedSem}
              onChange={(e) => {
                setSelectedSem(e.target.value);
                setPracticalOverride(null);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {semesterSelectOptions.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                  {mode === 'STUDENT' && matchesSemester(sem, currentStudent?.semester || '')
                    ? isBN
                      ? ' (আপনার পর্ব)'
                      : ' (Your Sem)'
                    : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Special Mode Pills for 8th Sem / CGPA Improvement */}
        {is8th && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCalcMode('REGULAR_PLUS_REF');
                setPracticalOverride(null);
              }}
              className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                calcMode === 'REGULAR_PLUS_REF'
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isBN ? '৮ম নিয়মিত (+ রেফার্ড)' : '8th Regular (+ Ref)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCalcMode('EIGHTH_IRREGULAR');
                setPracticalOverride(null);
              }}
              className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                calcMode === 'EIGHTH_IRREGULAR'
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {regulation === 'REG_2022'
                ? isBN
                  ? '৮ম অনিয়মিত (ধারা ত)'
                  : '8th Irreg. (Clause ত)'
                : isBN
                ? '৮ম অনিয়মিত (ধারা প)'
                : '8th Irreg. (Clause প)'}
            </button>
            {regulation === 'REG_2022' && (
              <button
                type="button"
                onClick={() => {
                  setCalcMode('CGPA_IMPROVEMENT');
                  setPracticalOverride(null);
                }}
                className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  calcMode === 'CGPA_IMPROVEMENT'
                    ? 'border-amber-500 bg-amber-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {isBN ? 'CGPA মানোন্নয়ন (ধারা ভ)' : 'CGPA Improvement (ভ)'}
              </button>
            )}
          </div>
        )}

        {/* Quick Compare Strip */}
        <div
          className={`mt-4 grid gap-2.5 ${
            quickChips.length === 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          {quickChips.map(({ count, total }) => {
            const isActive = activeRefSubjects === count;
            return (
              <button
                key={count}
                type="button"
                onClick={() => {
                  setRefSubjectsOverride(count);
                  if (count > 0 && (refSemestersOverride === null || refSemestersOverride === 0)) {
                    setRefSemestersOverride(Math.max(1, autoReferred.semesters || 1));
                  }
                }}
                className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                  isActive
                    ? needsRef
                      ? 'border-rose-500 bg-rose-50 shadow-sm dark:border-rose-400 dark:bg-rose-950/50'
                      : 'border-emerald-500 bg-emerald-50 shadow-sm dark:border-emerald-400 dark:bg-emerald-950/40'
                    : 'border-slate-200 bg-slate-50/70 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-800/50'
                }`}
              >
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {count === 0
                    ? isBN
                      ? 'নিয়মিত (0 রেফার্ড)'
                      : 'Regular (0 Ref)'
                    : isBN
                    ? `${count}টি বিষয় (${Math.max(1, effectiveRefSemesters || 1)} পর্ব)`
                    : `${count} Sub (${Math.max(1, effectiveRefSemesters || 1)} prev. sem)`}
                </div>
                <div
                  className={`mt-0.5 font-mono text-base font-extrabold ${
                    isActive
                      ? needsRef
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatTk(total)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Inputs + Exact Receipt Sum */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left: Interactive Controls */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            {allowRefInCurrent ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {calcMode === 'CGPA_IMPROVEMENT'
                        ? isBN
                          ? 'মানোন্নয়ন বিষয়ের সংখ্যা'
                          : 'Improvement Subjects'
                        : isBN
                        ? 'অকৃতকার্য তাত্ত্বিক বিষয় (রেফার্ড)'
                        : 'Referred Subjects'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {needsRef
                        ? isBN
                          ? 'বিষয় × ৳125 (সর্বনিম্ন ৳700)'
                          : 'Subject × ৳125 (min ৳700)'
                        : isBN
                        ? 'প্রতি বিষয় ৳125'
                        : '৳125 per subject'}
                      {mode === 'STUDENT' && autoReferred.subjects > 0 && (
                        <span className="ml-1.5 inline-flex rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                          {isBN
                            ? `রেজাল্টে ${autoReferred.subjects}টি`
                            : `${autoReferred.subjects} in results`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRefSubjectsOverride(Math.max(needsRef ? 1 : 0, activeRefSubjects - 1))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                      aria-label="Decrease referred subjects"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                      {activeRefSubjects}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRefSubjectsOverride(activeRefSubjects + 1);
                        if (refSemestersOverride === null || refSemestersOverride === 0) {
                          setRefSemestersOverride(Math.max(1, autoReferred.semesters || 1));
                        }
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                      aria-label="Increase referred subjects"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {(activeRefSubjects > 0 || needsRef) && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {isBN ? 'কয়টি পূর্ববর্তী পর্বের বিষয়?' : 'Distinct Previous Semesters'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {needsRef
                          ? isBN
                            ? 'পর্ব × ৳250 (সর্বনিম্ন ৳600) + নম্বরপত্র ৳80/পর্ব'
                            : 'Sem × ৳250 (min ৳600) + ৳80 marksheet/sem'
                          : isBN
                          ? 'প্রতি পর্বে কেন্দ্র ৳250 + নম্বরপত্র ৳80 = ৳330'
                          : '৳250 center + ৳80 marksheet = ৳330/sem'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRefSemestersOverride(Math.max(1, effectiveRefSemesters - 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                        aria-label="Decrease previous semesters"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                        {effectiveRefSemesters}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRefSemestersOverride(Math.min(maxPrevSems, effectiveRefSemesters + 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                        aria-label="Increase previous semesters"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-300">
                {isBN
                  ? `১ম পর্বে পূর্ববর্তী কোনো রেফার্ড থাকে না। ${techMeta.shortCode} এর ব্যবহারিক (${syllabusPracticalSubjects.length}টি × ৳40 = ৳${syllabusPracticalSubjects.length * 40}) অটো-যুক্ত হয়েছে।`
                  : `1st Semester has no prior referred subjects. ${techMeta.shortCode}'s ${syllabusPracticalSubjects.length} practical subjects (৳${syllabusPracticalSubjects.length * 40}) are auto-included.`}
              </div>
            )}

            {/* Practical Subjects (auto-loaded from selected dept syllabus!) */}
            {!(is8th && activeRefSubjects === 0 && calcMode === 'REGULAR_PLUS_REF') &&
              calcMode !== 'CGPA_IMPROVEMENT' && (
                <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                        <span>{isBN ? 'ব্যবহারিক বিষয়ের সংখ্যা' : 'Practical Subjects'}</span>
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-300">
                          {techMeta.shortCode}: {syllabusPracticalSubjects.length}
                        </span>
                        {practicalOverride !== null && practicalOverride !== defaultPracticalCount && (
                          <button
                            type="button"
                            onClick={() => setPracticalOverride(null)}
                            className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200 cursor-pointer"
                            title="Reset to syllabus count"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            <span>{isBN ? 'রিসেট' : 'Reset'}</span>
                          </button>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isBN
                          ? `প্রতি ব্যবহারিক বিষয় ৳40 (${activePracticalSubjects} × ৳40 = ৳${activePracticalSubjects * 40})`
                          : `৳40 each (${activePracticalSubjects} × ৳40 = ৳${activePracticalSubjects * 40})`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPracticalOverride(Math.max(0, activePracticalSubjects - 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                        aria-label="Decrease practical subjects"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-sm font-extrabold text-sky-700 dark:text-sky-300">
                        {activePracticalSubjects}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPracticalOverride(activePracticalSubjects + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                        aria-label="Increase practical subjects"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Toggleable Syllabus Practical Subjects List */}
                  {syllabusPracticalSubjects.length > 0 && !is8th && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowPracticalList((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 hover:text-sky-500 dark:text-sky-400 cursor-pointer"
                      >
                        {showPracticalList ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isBN
                            ? `${techMeta.shortCode} ${selectedSem}-এর ${syllabusPracticalSubjects.length}টি ব্যবহারিক ও ${syllabusTheorySubjects.length}টি তাত্ত্বিক বিষয় দেখুন`
                            : `View ${techMeta.shortCode} ${selectedSem} (${syllabusPracticalSubjects.length} Practical, ${syllabusTheorySubjects.length} Theory)`}
                        </span>
                      </button>

                      {showPracticalList && (
                        <div className="mt-2 grid grid-cols-1 gap-1.5 rounded-xl border border-sky-200/80 bg-sky-50/50 p-2.5 text-[11px] dark:border-sky-500/20 dark:bg-sky-950/30">
                          {syllabusPracticalSubjects.map((sub) => (
                            <div
                              key={sub.code}
                              className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                            >
                              <span className="truncate">
                                <span className="font-mono font-bold text-sky-700 dark:text-sky-300">
                                  {sub.code}
                                </span>{' '}
                                {isBN ? sub.nameBn : sub.name}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] font-bold text-slate-500">
                                {sub.theoryHours}T-{sub.practicalHours}P • +৳40
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* Checkboxes */}
            <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
              {calcMode === 'EIGHTH_IRREGULAR' && (
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-violet-700 dark:text-violet-300">
                    <input
                      type="checkbox"
                      checked={includeAttachment}
                      onChange={(e) => setIncludeAttachment(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-violet-600"
                    />
                    {isBN
                      ? 'ইন্ডাস্ট্রিয়াল এটাচমেন্ট বাকি আছে (ফি ৳600 + কেন্দ্র ৳500)'
                      : 'Include Industrial Attachment (৳600 + ৳500)'}
                  </span>
                  <span className="font-mono font-bold text-violet-600 dark:text-violet-300">
                    +৳1,100
                  </span>
                </label>
              )}

              {!(is8th && activeRefSubjects === 0 && calcMode === 'REGULAR_PLUS_REF') && (
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={hasTheoryExam}
                      onChange={(e) => setHasTheoryExam(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    {isBN
                      ? 'তাত্ত্বিক পরীক্ষা আছে (না থাকলে শুধু ৳10)'
                      : 'Has Theory Exam (uncheck → ৳10 only)'}
                  </span>
                  <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                    {hasTheoryExam ? '৳50' : '৳10'}
                  </span>
                </label>
              )}

              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
                  <input
                    type="checkbox"
                    checked={includeLateFine}
                    onChange={(e) => setIncludeLateFine(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-amber-500"
                  />
                  {isBN
                    ? `বিলম্ব ফি যোগ করুন (${NOTICE.lateWindowBN})`
                    : `Include Late Fine (${NOTICE.lateWindowEN})`}
                </span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-300">
                  +৳300
                </span>
              </label>
            </div>
          </div>

          {/* Right: Official Summed Receipt */}
          <div className="flex flex-col justify-between rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/20">
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/20 dark:text-emerald-300">
                <span>
                  {techMeta.shortCode} ({techMeta.btebCode}) • {selectedSem}
                </span>
                <span>{regulation === 'REG_2022' ? 'Probidhan-2022' : 'Probidhan-2016'}</span>
              </div>
              {calcResult.lines.map((line, i) => (
                <div
                  key={`${line.label}-${i}`}
                  className={`flex items-start justify-between gap-3 ${
                    line.tone === 'rose'
                      ? 'text-rose-600 dark:text-rose-400'
                      : line.tone === 'amber'
                      ? 'text-amber-600 dark:text-amber-400'
                      : line.tone === 'violet'
                      ? 'text-violet-700 dark:text-violet-300'
                      : line.tone === 'sky'
                      ? 'text-sky-700 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>
                    {i > 0 ? '+ ' : ''}
                    {line.label}
                  </span>
                  <span className="font-mono font-bold shrink-0">{formatTk(line.amount)}</span>
                </div>
              ))}

              <div className="flex items-center justify-between border-t border-emerald-300/60 pt-3 dark:border-emerald-500/30">
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  = {isBN ? 'সর্বমোট প্রদেয় ফি' : 'Exact Total Payable'}
                </span>
                <span className="font-mono text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {formatTk(calcResult.total)}
                </span>
              </div>
            </div>

            {mode === 'STUDENT' && onUseAmount && (
              <button
                type="button"
                onClick={() => onUseAmount(selectedSem, calcResult.total)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 transition cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                <span>
                  {isBN
                    ? `স্লিপ ফর্মে বসান (${formatTk(calcResult.total)})`
                    : `Use ${formatTk(calcResult.total)} in Submit Form`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Selected Department Complete 1st - 8th Semester Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isBN
                ? `${techMeta.shortCode} (${techMeta.nameBn}) — ১ম থেকে ৮ম পর্বের বিস্তারিত ফি চার্ট`
                : `${techMeta.shortCode} — ${techMeta.name} (1st – 8th Semester Detailed Chart)`}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isBN
                ? 'এই ডিপার্টমেন্টের প্রতিটি পর্বের প্রকৃত ব্যবহারিক বিষয় × ৳40 সহ মোট যোগফল দেখানো হয়েছে • সারিতে ক্লিক করে বিস্তারিত দেখুন'
                : 'Includes this department’s exact syllabus practical subjects × ৳40 • Tap any row to load into calculator'}
            </p>
          </div>
          <span className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 font-mono text-[10px] font-bold text-sky-600 dark:text-sky-300">
            {isBN
              ? `কোড ${techMeta.btebCode} • ব্যবহারিক ৳40/বিষয়`
              : `Code ${techMeta.btebCode} • Practical ৳40/sub`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-bold">{isBN ? 'পর্ব (ধারা)' : 'Semester'}</th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? 'পরীক্ষার ফি' : 'Exam'}</th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? 'নম্বরপত্র' : 'Marksheet'}</th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? 'কেন্দ্র' : 'Center'}</th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? 'প্রশ্ন ব্যব.' : 'Q. Mgmt'}</th>
                <th className="px-2.5 py-3 font-bold text-right text-sky-600 dark:text-sky-400">
                  {isBN ? 'ব্যবহারিক (×40)' : 'Practical'}
                </th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? '৮ম অতিরিক্ত' : '8th Extra'}</th>
                <th className="px-3 py-3 font-bold text-right text-amber-600 dark:text-amber-400">
                  {isBN ? 'নিয়মিত মোট' : 'Regular'}
                </th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? '+১ পর্ব, ১ রেফ' : '+1P, 1 Ref'}</th>
                <th className="px-2.5 py-3 font-bold text-right">{isBN ? '+১ পর্ব, ২ রেফ' : '+1P, 2 Ref'}</th>
                <th className="px-4 py-3 font-bold text-right">{isBN ? '+১ পর্ব, ৩ রেফ' : '+1P, 3 Ref'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {SEMESTER_OPTIONS.map((sem, idx) => {
                const num = idx + 1;
                const isFinal = num === 8;
                const isRegNotice = REGULAR_SEMESTERS_2022.has(num);
                const pracCount = isFinal ? 0 : getDeptPracticalSubjects(selectedTech, num).length;
                const isMine =
                  mode === 'STUDENT' &&
                  studentTechKey === selectedTech &&
                  matchesSemester(sem, currentStudent?.semester || '');
                const isSelected =
                  regulation === 'REG_2022' &&
                  calcMode === 'REGULAR_PLUS_REF' &&
                  matchesSemester(sem, selectedSem);

                const regTotal = calculateDiplomaFee({
                  regulation: 'REG_2022',
                  calcMode: 'REGULAR_PLUS_REF',
                  semesterNum: num,
                  refSubjects: 0,
                  refSemesters: 0,
                  practicalSubjects: pracCount,
                  includeAttachment: true,
                  hasTheoryExam: true,
                  includeLateFine,
                  isBN: false,
                }).total;

                const r1 = calculateDiplomaFee({
                  regulation: 'REG_2022',
                  calcMode: 'REGULAR_PLUS_REF',
                  semesterNum: num,
                  refSubjects: 1,
                  refSemesters: 1,
                  practicalSubjects: pracCount,
                  includeAttachment: true,
                  hasTheoryExam: true,
                  includeLateFine,
                  isBN: false,
                }).total;

                return (
                  <tr
                    key={sem}
                    onClick={() => handleSelectDeptAndSem(selectedTech, sem)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/50'
                        : isMine
                        ? 'bg-emerald-50/40 hover:bg-indigo-50/50 dark:bg-emerald-950/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{sem}</span>
                        {isMine && (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                            {isBN ? 'আপনার' : 'You'}
                          </span>
                        )}
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isRegNotice
                              ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                              : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {isRegNotice ? (isBN ? 'নিয়মিত' : 'Reg') : isBN ? 'অনিয়মিত' : 'Irreg'}
                        </span>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono text-slate-600 dark:text-slate-300">৳700</td>
                    <td className="px-2.5 py-3 text-right font-mono text-slate-600 dark:text-slate-300">৳80</td>
                    <td className="px-2.5 py-3 text-right font-mono text-slate-600 dark:text-slate-300">
                      {isFinal ? '৳500' : '৳600'}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono text-slate-600 dark:text-slate-300">
                      {isFinal ? '৳0*' : '৳50'}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                      {isFinal ? '—' : `${pracCount}P = ৳${pracCount * 40}`}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono text-violet-600 dark:text-violet-300">
                      {isFinal ? '৳920' : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-extrabold text-amber-600 dark:text-amber-400">
                      {formatTk(regTotal)}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {num === 1 ? '—' : formatTk(r1)}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {num === 1 ? '—' : formatTk(r1 + 125)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {num === 1 ? '—' : formatTk(r1 + 250)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2016 Regulation & Special Clauses Summary Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 2016 Regulation (থ, দ, ধ, ন, প) */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white mb-2.5">
            {isBN
              ? '২০১৬ প্রবিধান — ৬ষ্ঠ ও ৮ম পর্ব (ধারা থ, দ, ধ, ন, প)'
              : '2016 Regulation — 6th & 8th Sem (Clauses থ, দ, ধ, ন, প)'}
          </h4>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
              <span className="text-slate-600 dark:text-slate-300">
                {isBN ? '৬ষ্ঠ নিয়মিত (থ): 700+80+600+50 (+ব্যব.)' : '6th Reg. (থ): Base + Prac.'}
              </span>
              <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">৳1,430+</span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
              <span className="text-slate-600 dark:text-slate-300">
                {isBN ? '৬ষ্ঠ +১ পর্ব, ১ রেফ (দ): +125+80+250' : '6th +1P, 1 Ref (দ)'}
              </span>
              <span className="font-mono font-extrabold text-slate-800 dark:text-slate-200">৳1,885+</span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
              <span className="text-slate-600 dark:text-slate-300">
                {isBN ? '৮ম নিয়মিত (ধ): 700+80+120+600+500' : '8th Reg. (ধ): 700+80+120+600+500'}
              </span>
              <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">৳2,000</span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
              <span className="text-slate-600 dark:text-slate-300">
                {isBN ? '৮ম +১ পর্ব, ১ রেফ (ন): 825+160+120+600+750+50' : '8th +1P, 1 Ref (ন)'}
              </span>
              <span className="font-mono font-extrabold text-slate-800 dark:text-slate-200">৳2,505</span>
            </div>
          </div>
        </div>

        {/* Special Clauses (ফ, ব, ভ) & 8th Extra */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white mb-2.5">
            {isBN
              ? 'বিশেষ ধারা (ফ, ব, ভ) ও ৮ম পর্বের অতিরিক্ত খাত (৳920)'
              : 'Special Clauses (ফ, ব, ভ) & 8th Sem Extra (৳920)'}
          </h4>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between rounded-xl bg-violet-50/70 px-3 py-2 dark:bg-violet-950/30">
              <span className="text-slate-700 dark:text-slate-300">
                {isBN
                  ? '২০২২ ৮ম অতিরিক্ত: ট্রান্সক্রিপ্ট 200 + সনদ 120 + এটাচ. 600'
                  : '2022 8th Extra: Transcript 200 + Cert. 120 + Attach. 600'}
              </span>
              <span className="font-mono font-extrabold text-violet-700 dark:text-violet-300">৳920</span>
            </div>
            <div className="flex justify-between rounded-xl bg-emerald-50/70 px-3 py-2 dark:bg-emerald-950/30">
              <span className="text-slate-700 dark:text-slate-300">
                {isBN
                  ? '২০১৬ মেকআপ (ফ): বোর্ড 300 + কেন্দ্র 250 + নম্বরপত্র 50'
                  : '2016 Makeup (ফ): 300 + 250 + 50 (+prac 40)'}
              </span>
              <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-300">৳600+</span>
            </div>
            <div className="flex justify-between rounded-xl bg-sky-50/70 px-3 py-2 dark:bg-sky-950/30">
              <span className="text-slate-700 dark:text-slate-300">
                {isBN
                  ? 'Allied ২য় পর্ব মেকআপ (ব): 700+80+120+600+50'
                  : 'Allied 2nd Sem Makeup (ব): Base'}
              </span>
              <span className="font-mono font-extrabold text-sky-700 dark:text-sky-300">৳1,550+</span>
            </div>
            <div className="flex justify-between rounded-xl bg-amber-50/70 px-3 py-2 dark:bg-amber-950/30">
              <span className="text-slate-700 dark:text-slate-300">
                {isBN
                  ? 'CGPA মানোন্নয়ন (ভ): সর্বনিম্ন 700 + 600 + 50'
                  : 'CGPA Improvement (ভ): min 700 + 600 + 50'}
              </span>
              <span className="font-mono font-extrabold text-amber-700 dark:text-amber-300">৳1,350+</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Notes & Official Helplines */}
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <p>
            {isBN
              ? '* ২০২২ প্রবিধান ৮ম পর্ব নিয়মিত (ঢ) তে প্রশ্নপত্র ব্যবস্থাপনা ফি ৳50 ও আলাদা ব্যবহারিক ৳40 নেই; তবে রেফার্ড থাকলে (ণ) ৳50 এবং পূর্ববর্তী প্রতি পর্বের জন্য ৳250 কেন্দ্র + ৳80 নম্বরপত্র + ৳125/বিষয় যোগ হয়। কোনো প্রতিষ্ঠানে শারীরিক শিক্ষা বা প্রজেক্ট বিষয়ের ব্যবহারিক হিসাব ভিন্ন হলে উপরের (-) বা (+) বাটনে সহজে পরিবর্তন করতে পারবেন।'
              : '* 2022 8th Sem Regular (ঢ) omits the ৳50 Q. Mgmt & separate ৳40 practical fee; with referred subjects (ণ), ৳50 + ৳250/prev. sem + ৳80/sem + ৳125/sub apply. Adjust practical count via (−)/(+) if your institute excludes any lab/project subject.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
            <Phone className="h-3 w-3 text-indigo-500" />
            {isBN ? 'বোর্ড হেল্পলাইন:' : 'BTEB Helpline:'}
          </span>
          <span className="font-mono">{isBN ? 'ফরম ফিলাপ:' : 'Form Fill-up:'} 01332119016</span>
          <span className="font-mono">{isBN ? 'লগ-ইন:' : 'Login:'} 01330947864</span>
          <span className="font-mono">{isBN ? 'পুনঃভর্তি:' : 'Re-admit:'} 01332119015</span>
          <span className="font-mono">{isBN ? 'অন্যান্য:' : 'General:'} 01790284771</span>
        </div>
      </div>
    </div>
  );
};
