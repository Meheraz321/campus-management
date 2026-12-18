import { Department, ResultRecord, StudentProfile, AttendanceRecord } from '../types';

export const SEMESTER_OPTIONS = [
  '1st Semester',
  '2nd Semester',
  '3rd Semester',
  '4th Semester',
  '5th Semester',
  '6th Semester',
  '7th Semester',
  '8th Semester',
] as const;

export const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Saturday',
  'Friday',
] as const;

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeDigits(val: unknown): string {
  return String(val ?? '').replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

export function extractSemesterNumber(semester?: string | null): number | null {
  if (!semester) return null;
  const clean = normalizeDigits(semester).trim().toLowerCase();
  if (!clean || clean.includes('all') || clean.includes('সকল')) return null;

  const digitMatch = clean.match(/(\d)/);
  if (digitMatch) {
    const n = parseInt(digitMatch[1], 10);
    if (n >= 1 && n <= 8) return n;
  }

  const wordMap: Array<[RegExp, number]> = [
    [/first|1st|প্রথম/, 1],
    [/second|2nd|দ্বিতীয়|দ্বিতীয়/, 2],
    [/third|3rd|তৃতীয়|তৃতীয়/, 3],
    [/fourth|4th|চতুর্থ/, 4],
    [/fifth|5th|পঞ্চম/, 5],
    [/sixth|6th|ষষ্ঠ/, 6],
    [/seventh|7th|সপ্তম/, 7],
    [/eighth|8th|অষ্টম/, 8],
  ];
  for (const [re, num] of wordMap) {
    if (re.test(clean)) return num;
  }
  return null;
}

export function normalizeSemesterLabel(semester?: string | null): string {
  const num = extractSemesterNumber(semester);
  if (!num) return String(semester || '').trim();
  return SEMESTER_OPTIONS[num - 1] || `${num}th Semester`;
}

export function matchesSemester(itemSemester?: string | null, targetSemester?: string | null): boolean {
  if (!targetSemester) return true;
  const targetClean = normalizeDigits(targetSemester).trim().toLowerCase();
  if (!targetClean || targetClean === 'all' || targetClean.includes('সকল')) return true;

  const itemClean = normalizeDigits(itemSemester || '').trim().toLowerCase();
  if (!itemClean || itemClean === 'all' || itemClean.includes('সকল')) return true;

  const a = extractSemesterNumber(itemSemester);
  const b = extractSemesterNumber(targetSemester);
  if (a !== null && b !== null) return a === b;

  return itemClean === targetClean;
}

const DEPT_ALIASES: Record<string, string[]> = {
  CST: ['cst', 'cse', 'computer', 'কম্পিউটার', 'cs'],
  ET: ['et', 'eee', 'electrical', 'ইলেকট্রিক্যাল', 'ইলেকট্রিকাল'],
  ENT: ['ent', 'electronics', 'ইলেকট্রনিক্স', 'ইলেকট্রনিকস', 'ete'],
  TCT: ['tct', 'telecom', 'telecommunication', 'টেলিকমিউনিকেশন'],
  CIVIL: ['civil', 'ce', 'সিভিল'],
  MECH: ['mech', 'mechanical', 'মেকানিক্যাল'],
  NON_TECH: ['non-tech', 'nontech', 'non tech', 'নন-টেক', 'নন টেক'],
  ADMIN: ['admin', 'administration', 'প্রশাসন'],
};

export function extractDepartmentKey(dept?: string | null): string {
  const clean = String(dept || '').trim().toLowerCase();
  if (!clean) return '';
  for (const [key, aliases] of Object.entries(DEPT_ALIASES)) {
    if (
      aliases.some((alias) => {
        if (clean === alias) return true;
        if (alias.length <= 3) {
          return new RegExp(`(^|[^a-z])${alias}([^a-z]|$)`, 'i').test(clean);
        }
        return clean.includes(alias);
      })
    ) {
      return key;
    }
  }
  return clean;
}

export function matchesDepartment(itemDept?: string | null, targetDept?: string | null): boolean {
  if (!targetDept) return true;
  const tClean = targetDept.trim().toLowerCase();
  if (!tClean || tClean === 'all' || tClean.includes('সকল')) return true;

  const iClean = String(itemDept || '').trim().toLowerCase();
  if (!iClean || iClean === 'all' || iClean.includes('সকল')) return true;

  const a = extractDepartmentKey(itemDept);
  const b = extractDepartmentKey(targetDept);
  if (a && b) return a === b;

  return iClean.includes(tClean) || tClean.includes(iClean);
}

export function matchesStudent(
  record: { studentId?: string | null; userId?: string | null; rollNumber?: string | null; email?: string | null },
  student: Pick<StudentProfile, 'id' | 'userId' | 'rollNumber' | 'email'>
): boolean {
  if (!record || !student) return false;
  if (record.studentId && student.id && record.studentId === student.id) return true;
  if (record.studentId && student.userId && record.studentId === student.userId) return true;
  if (record.userId && student.userId && record.userId === student.userId) return true;

  const recRoll = normalizeDigits(record.rollNumber || '').trim().toLowerCase();
  const stuRoll = normalizeDigits(student.rollNumber || '').trim().toLowerCase();
  if (recRoll && stuRoll && recRoll === stuRoll) return true;

  const recEmail = String(record.email || '').trim().toLowerCase();
  const stuEmail = String(student.email || '').trim().toLowerCase();
  if (recEmail && stuEmail && recEmail === stuEmail) return true;

  return false;
}

export function calculateGradeFromMarks(marks: number): { grade: string; gradePoint: number } {
  const score = Math.max(0, Math.min(100, Number(marks) || 0));
  if (score >= 80) return { grade: 'A+', gradePoint: 4.0 };
  if (score >= 75) return { grade: 'A', gradePoint: 3.75 };
  if (score >= 70) return { grade: 'A-', gradePoint: 3.5 };
  if (score >= 65) return { grade: 'B+', gradePoint: 3.25 };
  if (score >= 60) return { grade: 'B', gradePoint: 3.0 };
  if (score >= 55) return { grade: 'B-', gradePoint: 2.75 };
  if (score >= 50) return { grade: 'C+', gradePoint: 2.5 };
  if (score >= 45) return { grade: 'C', gradePoint: 2.25 };
  if (score >= 40) return { grade: 'D', gradePoint: 2.0 };
  return { grade: 'F', gradePoint: 0.0 };
}

export function computeSemesterGpa(
  subjectResults: Array<{ credits?: number; gradePoint?: number; marksObtained?: number }>
): number {
  if (!Array.isArray(subjectResults) || subjectResults.length === 0) return 0;
  let totalWeight = 0;
  let totalCredits = 0;
  for (const sub of subjectResults) {
    const credits = Number(sub.credits) > 0 ? Number(sub.credits) : 3;
    const gp =
      typeof sub.gradePoint === 'number' && !Number.isNaN(sub.gradePoint)
        ? sub.gradePoint
        : calculateGradeFromMarks(Number(sub.marksObtained) || 0).gradePoint;
    if (gp <= 0) {
      // If any subject failed (F), weighted GPA is still computed or flagged, keep standard average for display
    }
    totalWeight += credits * gp;
    totalCredits += credits;
  }
  if (totalCredits === 0) return 0;
  return Number((totalWeight / totalCredits).toFixed(2));
}

export function computeCumulativeCgpa(studentResults: ResultRecord[]): number {
  const valid = (studentResults || []).filter((r) => Number(r.gpa) > 0);
  if (valid.length === 0) return 0;
  const total = valid.reduce((sum, r) => sum + Number(r.gpa || 0), 0);
  return Number((total / valid.length).toFixed(2));
}

export function computeAttendancePercentage(records: AttendanceRecord[]): number {
  if (!Array.isArray(records) || records.length === 0) return 0;
  const attended = records.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
  return Number(((attended / records.length) * 100).toFixed(1));
}

export function getTodayWeekdayName(): string {
  const idx = new Date().getDay();
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return names[idx] || 'Sunday';
}

export function sortDepartmentsWithFallback(depts: Department[]): Department[] {
  return (depts || []).filter((d) => d.code !== 'ADMIN');
}

export interface ParsedBtebGazetteEntry {
  rollNumber: string;
  gpa: number;
  status: 'PASSED' | 'REFERRED' | 'WITHHELD';
  referredSubjects: string[];
  rawText: string;
}

/**
 * Parses official BTEB Diploma Engineering Result Gazette PDF/text formats:
 * - Passed single GPA:   841985 (3.65)
 * - Passed multi-sem:    841985 { gpa4: 3.65, gpa5: 3.72 }
 * - Referred subjects:   841985 ( 65911(T), 65912(T,P) ) or 841985 { ref_sub: ... }
 * - CSV / tabular rows:  841985, 3.65, PASSED
 */
export function parseBtebGazetteText(rawText: string): ParsedBtebGazetteEntry[] {
  const normalized = normalizeDigits(rawText || '');
  const entriesMap = new Map<string, ParsedBtebGazetteEntry>();

  // 1. Match roll ( content ) or roll { content }
  const blockRegex = /\b(\d{5,8})\s*(?:\(([^()]*)\)|\{([^{}]*)\})/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(normalized)) !== null) {
    const rollNumber = match[1].trim();
    const inner = (match[2] ?? match[3] ?? '').trim();
    if (!inner) continue;

    // Check if inner contains explicit GPA float e.g. "3.65" or "gpa5: 3.72"
    const gpaMatches = [...inner.matchAll(/(?:gpa\d*\s*:\s*)?([0-4]\.\d{1,2})\b/gi)];
    const hasSubjectRef = /\d{4,6}\s*\([TP,\s]+\)/i.test(inner) || /ref/i.test(inner);

    if (gpaMatches.length > 0 && !hasSubjectRef) {
      const latestGpa = parseFloat(gpaMatches[gpaMatches.length - 1][1]);
      entriesMap.set(rollNumber, {
        rollNumber,
        gpa: Number.isFinite(latestGpa) ? Number(latestGpa.toFixed(2)) : 0,
        status: latestGpa > 0 ? 'PASSED' : 'REFERRED',
        referredSubjects: [],
        rawText: match[0],
      });
    } else if (/withheld|w\/h/i.test(inner)) {
      entriesMap.set(rollNumber, {
        rollNumber,
        gpa: 0,
        status: 'WITHHELD',
        referredSubjects: [],
        rawText: match[0],
      });
    } else {
      const referredSubjects = inner
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      entriesMap.set(rollNumber, {
        rollNumber,
        gpa: 0,
        status: 'REFERRED',
        referredSubjects,
        rawText: match[0],
      });
    }
  }

  // 2. Also parse CSV / whitespace lines like "841985, 3.65" or "841985 3.65"
  const lines = normalized.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const csvMatch = trimmed.match(/^(\d{5,8})[\s,;|\t]+([0-4](?:\.\d{1,2})?)\b(.*)$/);
    if (csvMatch && !entriesMap.has(csvMatch[1])) {
      const rollNumber = csvMatch[1].trim();
      const gpa = parseFloat(csvMatch[2]);
      const rest = csvMatch[3]?.trim() || '';
      entriesMap.set(rollNumber, {
        rollNumber,
        gpa: Number.isFinite(gpa) ? Number(gpa.toFixed(2)) : 0,
        status: gpa > 0 ? 'PASSED' : 'REFERRED',
        referredSubjects: rest && gpa === 0 ? rest.split(/[,;]+/).map((s) => s.trim()).filter(Boolean) : [],
        rawText: trimmed,
      });
    }
  }

  return Array.from(entriesMap.values());
}
