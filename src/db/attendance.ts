import crypto from 'node:crypto';
import type { Filter, Document } from 'mongodb';
import { getMongoDb } from './mongo.ts';

export const ATTENDANCE_COLLECTION = 'attendance_records';
export const VALID_ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE'] as const;
export type AttendanceStatus = (typeof VALID_ATTENDANCE_STATUSES)[number];

const STATUS_SET = new Set<string>(VALID_ATTENDANCE_STATUSES);
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

const SEMESTER_LABELS = [
  '1st Semester',
  '2nd Semester',
  '3rd Semester',
  '4th Semester',
  '5th Semester',
  '6th Semester',
  '7th Semester',
  '8th Semester',
] as const;

export interface AttendanceRecordDoc {
  id: string;
  attendanceKey: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  subjectCode: string;
  subjectKey: string;
  subjectName: string;
  department: string;
  departmentCode: string;
  semester: string;
  semesterNumber: number | null;
  section: string;
  shift?: string;
  allocationId?: string;
  date: string;
  status: AttendanceStatus;
  markedByTeacherId: string;
  markedByTeacherName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceFilterParams {
  department?: string;
  semester?: string;
  subjectCode?: string;
  subjectName?: string;
  subjectKey?: string;
  section?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  teacherId?: string;
  allocationId?: string;
}

export interface AttendanceDateSummary {
  date: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  percentage: number;
  markedByTeacherName: string;
  updatedAt: string;
}

export interface AttendanceActor {
  uid?: string;
  name?: string;
  role?: string;
}

export class AttendanceValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'AttendanceValidationError';
    this.status = status;
  }
}

export function normalizeDigits(str: string): string {
  return String(str || '').replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

function safeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function safeSlug(val: string, maxLen = 36): string {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function safeIdPart(val: string, maxLen = 40): string {
  const cleaned = String(val || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_');
  if (cleaned.length <= maxLen && cleaned.length > 0) return cleaned;
  const hash = crypto.createHash('sha256').update(String(val || '')).digest('hex').slice(0, 12);
  return `${cleaned.slice(0, Math.max(0, maxLen - 13))}_${hash}`;
}

export function isValidIsoDate(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!ISO_DATE_REGEX.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function normalizeDeptCode(raw: string): string {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (/\bELECTRONICS\b/.test(s) || /^ENT\b/.test(s) || s.includes('668')) return 'ENT';
  if (/\bELECTRICAL\b/.test(s) || /^ET\b/.test(s) || /^EE\b/.test(s) || s.includes('667')) return 'ET';
  if (/\bCOMPUTER\b/.test(s) || /\bCST\b/.test(s) || /\bCMT\b/.test(s) || s.includes('666') || s.includes('285')) return 'CST';
  if (/\bTELECOM|\bTELECOMMUNICATION/.test(s) || /^TCT\b/.test(s) || s.includes('694')) return 'TCT';
  if (/\bCIVIL\b/.test(s) || /^CT\b/.test(s) || s.includes('664')) return 'CIVIL';
  if (/\bMECHANICAL\b/.test(s) || /^MECH\b/.test(s) || /^MT\b/.test(s) || s.includes('670')) return 'MECH';
  if (/\bPOWER\b/.test(s) || /^PT\b/.test(s)) return 'PT';
  if (/\bARCH/.test(s)) return 'ARCH';
  if (/\bFOOD\b/.test(s)) return 'FT';
  if (/\bAIDT\b/.test(s)) return 'AIDT';
  if (/\bRAC\b/.test(s)) return 'RAC';
  const token = s.split(/[\s—\-/()]+/).find(Boolean) || s;
  return token.replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export function parseSemesterNumber(raw: string): number | null {
  const s = normalizeDigits(String(raw || '')).trim().toLowerCase();
  if (!s || s === 'all' || s === 'all semesters') return null;
  const match = s.match(/([1-8])/);
  if (!match) return null;
  const num = Number(match[1]);
  return num >= 1 && num <= 8 ? num : null;
}

export function formatSemesterLabel(num: number): string {
  return SEMESTER_LABELS[num - 1] || `${num} Semester`;
}

export function buildSubjectKey(subjectCode?: string, subjectName?: string): string {
  const cleanCode = normalizeDigits(String(subjectCode || ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-');
  if (cleanCode && cleanCode !== 'GENERAL' && cleanCode !== 'NONE' && cleanCode !== 'N/A') {
    return cleanCode;
  }
  const cleanName = String(subjectName || '').trim();
  if (!cleanName) return 'GENERAL';
  const slug = safeSlug(cleanName, 28);
  const hasNonAscii = /[^\x00-\x7F]/.test(cleanName);
  if (!slug || hasNonAscii) {
    const hash = crypto
      .createHash('sha256')
      .update(cleanName.toLowerCase().replace(/\s+/g, ' '))
      .digest('hex')
      .slice(0, 10)
      .toUpperCase();
    return slug ? `SUB_${slug}_${hash}` : `SUB_${hash}`;
  }
  return `SUB_${slug}`;
}

export function buildAttendanceKey(params: {
  studentId: string;
  departmentCode: string;
  semesterNumber: number | null;
  subjectKey: string;
  date: string;
}): string {
  const semToken = params.semesterNumber ? `S${params.semesterNumber}` : 'S0';
  return [
    String(params.studentId || '').trim().toLowerCase(),
    String(params.departmentCode || 'GEN').trim().toUpperCase(),
    semToken,
    String(params.subjectKey || 'GENERAL').trim().toUpperCase(),
    String(params.date || '').trim(),
  ].join('|');
}

export function buildAttendanceId(params: {
  studentId: string;
  departmentCode: string;
  semesterNumber: number | null;
  subjectKey: string;
  date: string;
}): string {
  const semToken = params.semesterNumber ? `S${params.semesterNumber}` : 'S0';
  return `att_${safeIdPart(params.studentId, 28)}_${safeIdPart(params.departmentCode || 'GEN', 10)}_${semToken}_${safeIdPart(params.subjectKey, 24)}_${params.date}`;
}

function stripMongoId<T extends Record<string, any>>(doc: T): T {
  const { _id, ...rest } = doc as any;
  return rest as T;
}

export function validateAndNormalizeAttendanceBatch(
  rawBody: unknown,
  actor?: AttendanceActor
): AttendanceRecordDoc[] {
  const rawList: unknown[] = Array.isArray(rawBody)
    ? rawBody
    : rawBody && typeof rawBody === 'object' && Array.isArray((rawBody as any).records)
      ? (rawBody as any).records
      : rawBody && typeof rawBody === 'object'
        ? [rawBody]
        : [];

  if (rawList.length === 0) {
    throw new AttendanceValidationError('Attendance records list cannot be empty.', 400);
  }
  if (rawList.length > 500) {
    throw new AttendanceValidationError('Cannot save more than 500 attendance records in one request.', 400);
  }

  const now = new Date().toISOString();
  const deduped = new Map<string, AttendanceRecordDoc>();
  const isTeacherRole = String(actor?.role || '').toUpperCase() === 'TEACHER';

  for (let i = 0; i < rawList.length; i++) {
    const row = rawList[i];
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new AttendanceValidationError(`Attendance entry at index ${i} must be an object.`, 400);
    }
    const r = row as Record<string, unknown>;

    const studentId = safeString(r.studentId, 120);
    if (!studentId) {
      throw new AttendanceValidationError(`Row ${i + 1}: studentId is required.`, 400);
    }

    const rawDate = safeString(r.date, 20);
    if (!isValidIsoDate(rawDate)) {
      throw new AttendanceValidationError(
        `Row ${i + 1}: valid date in YYYY-MM-DD format is required.`,
        400
      );
    }

    const statusUpper = safeString(r.status, 16).toUpperCase();
    if (!STATUS_SET.has(statusUpper)) {
      throw new AttendanceValidationError(
        `Row ${i + 1}: status must be PRESENT, ABSENT, or LATE.`,
        400
      );
    }

    const department = safeString(r.department, 160) || safeString(r.departmentCode, 32);
    const departmentCode = normalizeDeptCode(safeString(r.departmentCode, 32) || department);
    if (!departmentCode) {
      throw new AttendanceValidationError(
        `Row ${i + 1}: department is required.`,
        400
      );
    }

    const rawSemester = safeString(r.semester, 40);
    const semesterNumber = parseSemesterNumber(rawSemester);
    if (!semesterNumber) {
      throw new AttendanceValidationError(
        `Row ${i + 1}: valid semester (1st to 8th) is required.`,
        400
      );
    }
    const semester = formatSemesterLabel(semesterNumber);

    const rawSubCode = normalizeDigits(safeString(r.subjectCode, 40)).toUpperCase().replace(/\s+/g, '-');
    const subjectName = safeString(r.subjectName, 160);
    if (!rawSubCode && !subjectName) {
      throw new AttendanceValidationError(
        `Row ${i + 1}: subject code or subject/class name is required.`,
        400
      );
    }
    const subjectCode = rawSubCode === 'GENERAL' && subjectName ? '' : rawSubCode;
    const subjectKey = buildSubjectKey(subjectCode, subjectName);

    const section = (safeString(r.section, 16) || 'ALL').toUpperCase();
    const shift = safeString(r.shift, 32);
    const allocationId = safeString(r.allocationId, 120);
    const studentName = safeString(r.studentName, 160);
    const rollNumber = normalizeDigits(safeString(r.rollNumber, 40));

    // Server-side attribution: teachers cannot spoof another teacher ID
    const requestedTeacherId = safeString(r.markedByTeacherId, 120);
    const requestedTeacherName = safeString(r.markedByTeacherName, 160);
    const markedByTeacherId = isTeacherRole
      ? actor?.uid || requestedTeacherId
      : requestedTeacherId || actor?.uid || '';
    const markedByTeacherName = isTeacherRole
      ? actor?.name || requestedTeacherName
      : requestedTeacherName || actor?.name || '';

    const attendanceKey = buildAttendanceKey({
      studentId,
      departmentCode,
      semesterNumber,
      subjectKey,
      date: rawDate,
    });
    const id = buildAttendanceId({
      studentId,
      departmentCode,
      semesterNumber,
      subjectKey,
      date: rawDate,
    });

    deduped.set(attendanceKey, {
      id,
      attendanceKey,
      studentId,
      studentName,
      rollNumber,
      subjectCode,
      subjectKey,
      subjectName: subjectName || subjectCode || subjectKey,
      department: department || departmentCode,
      departmentCode,
      semester,
      semesterNumber,
      section,
      ...(shift ? { shift } : {}),
      ...(allocationId ? { allocationId } : {}),
      date: rawDate,
      status: statusUpper as AttendanceStatus,
      markedByTeacherId,
      markedByTeacherName,
      createdAt: now,
      updatedAt: now,
    });
  }

  return Array.from(deduped.values());
}

export async function upsertAttendanceInMongo(
  records: AttendanceRecordDoc[]
): Promise<{
  records: AttendanceRecordDoc[];
  createdCount: number;
  updatedCount: number;
} | null> {
  const mongo = await getMongoDb();
  if (!mongo) return null;

  const col = mongo.collection<AttendanceRecordDoc>(ATTENDANCE_COLLECTION);
  const saved: AttendanceRecordDoc[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  const now = new Date().toISOString();

  for (const rec of records) {
    // 1. Look up existing record by canonical attendanceKey, deterministic id, OR legacy key
    const orFilters: Filter<AttendanceRecordDoc>[] = [
      { attendanceKey: rec.attendanceKey },
      { id: rec.id },
    ];
    if (rec.subjectCode) {
      orFilters.push({
        studentId: rec.studentId,
        date: rec.date,
        subjectCode: rec.subjectCode,
        $or: [
          { departmentCode: rec.departmentCode },
          { departmentCode: '' },
          { departmentCode: { $exists: false } },
        ],
      } as Filter<AttendanceRecordDoc>);
    }

    const existing = await col.findOne({ $or: orFilters });

    if (existing) {
      const targetId = existing.id || rec.id;
      const updatePayload = {
        ...rec,
        id: targetId,
        createdAt: existing.createdAt || rec.createdAt || now,
        updatedAt: now,
      };
      await col.updateOne({ _id: existing._id }, { $set: updatePayload });
      saved.push(stripMongoId(updatePayload));
      updatedCount += 1;
    } else {
      const insertPayload: AttendanceRecordDoc = {
        ...rec,
        createdAt: now,
        updatedAt: now,
      };
      const result = await col.updateOne(
        { attendanceKey: insertPayload.attendanceKey },
        { $set: insertPayload },
        { upsert: true }
      );
      saved.push(stripMongoId(insertPayload));
      if (result.upsertedCount > 0) {
        createdCount += 1;
      } else {
        updatedCount += 1;
      }
    }
  }

  return { records: saved, createdCount, updatedCount };
}

function recordMatchesFilters(rec: Document, filters: AttendanceFilterParams): boolean {
  const deptCodeFilter =
    filters.department && filters.department.toUpperCase() !== 'ALL'
      ? normalizeDeptCode(filters.department)
      : '';
  const semNumFilter =
    filters.semester && filters.semester.toUpperCase() !== 'ALL'
      ? parseSemesterNumber(filters.semester)
      : null;
  const subKeyFilter = filters.subjectKey
    ? filters.subjectKey.trim().toUpperCase()
    : filters.subjectCode || filters.subjectName
      ? buildSubjectKey(filters.subjectCode, filters.subjectName)
      : '';
  const sectionFilter =
    filters.section && filters.section.toUpperCase() !== 'ALL'
      ? filters.section.trim().toUpperCase()
      : '';

  if (deptCodeFilter) {
    const recDept = normalizeDeptCode(String(rec.departmentCode || rec.department || ''));
    if (recDept && recDept !== deptCodeFilter) return false;
  }
  if (semNumFilter) {
    const recSem =
      typeof rec.semesterNumber === 'number'
        ? rec.semesterNumber
        : parseSemesterNumber(String(rec.semester || ''));
    if (recSem && recSem !== semNumFilter) return false;
  }
  if (subKeyFilter && subKeyFilter !== 'GENERAL') {
    const recSubKey =
      typeof rec.subjectKey === 'string' && rec.subjectKey.trim()
        ? rec.subjectKey.trim().toUpperCase()
        : buildSubjectKey(String(rec.subjectCode || ''), String(rec.subjectName || ''));
    const recSubCode = String(rec.subjectCode || '').trim().toUpperCase();
    if (recSubKey !== subKeyFilter && recSubCode !== subKeyFilter) return false;
  }
  if (sectionFilter) {
    const recSec = String(rec.section || 'ALL').trim().toUpperCase();
    if (recSec !== 'ALL' && recSec !== sectionFilter) return false;
  }
  if (filters.date && String(rec.date || '').trim() !== filters.date.trim()) return false;
  if (filters.fromDate && String(rec.date || '').trim() < filters.fromDate.trim()) return false;
  if (filters.toDate && String(rec.date || '').trim() > filters.toDate.trim()) return false;
  if (filters.teacherId && String(rec.markedByTeacherId || '').trim() !== filters.teacherId.trim()) {
    return false;
  }
  if (filters.allocationId && rec.allocationId && String(rec.allocationId).trim() !== filters.allocationId.trim()) {
    return false;
  }
  return true;
}

export function filterAttendanceRecords(list: any[], filters: AttendanceFilterParams): any[] {
  const filtered = list.filter((rec) => recordMatchesFilters(rec, filters));
  return filtered.sort((a, b) => {
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return normalizeDigits(String(a.rollNumber || '')).localeCompare(
      normalizeDigits(String(b.rollNumber || '')),
      undefined,
      { numeric: true }
    );
  });
}

export async function queryAttendanceFromMongo(
  filters: AttendanceFilterParams
): Promise<any[] | null> {
  const mongo = await getMongoDb();
  if (!mongo) return null;

  const mongoFilter: Filter<Document> = {};
  if (filters.date && isValidIsoDate(filters.date)) {
    mongoFilter.date = filters.date.trim();
  } else if (filters.fromDate || filters.toDate) {
    const dateRange: Record<string, string> = {};
    if (filters.fromDate && isValidIsoDate(filters.fromDate)) dateRange.$gte = filters.fromDate.trim();
    if (filters.toDate && isValidIsoDate(filters.toDate)) dateRange.$lte = filters.toDate.trim();
    if (Object.keys(dateRange).length > 0) {
      mongoFilter.date = dateRange;
    }
  }
  if (filters.teacherId) {
    mongoFilter.markedByTeacherId = String(filters.teacherId).trim();
  }

  const docs = await mongo
    .collection(ATTENDANCE_COLLECTION)
    .find(mongoFilter)
    .toArray();
  return filterAttendanceRecords(docs.map(stripMongoId), filters);
}

export function summarizeAttendanceByDate(records: any[]): AttendanceDateSummary[] {
  const map = new Map<string, AttendanceDateSummary>();
  for (const rec of records) {
    const date = String(rec.date || '').trim();
    if (!date) continue;
    const entry = map.get(date) || {
      date,
      present: 0,
      absent: 0,
      late: 0,
      total: 0,
      percentage: 0,
      markedByTeacherName: '',
      updatedAt: '',
    };
    entry.total += 1;
    const status = String(rec.status || 'PRESENT').toUpperCase();
    if (status === 'PRESENT') entry.present += 1;
    else if (status === 'LATE') entry.late += 1;
    else entry.absent += 1;
    entry.percentage =
      entry.total > 0 ? Number((((entry.present + entry.late) / entry.total) * 100).toFixed(1)) : 0;
    if (rec.markedByTeacherName && !entry.markedByTeacherName) {
      entry.markedByTeacherName = String(rec.markedByTeacherName);
    }
    const ts = String(rec.updatedAt || rec.createdAt || '');
    if (ts && ts > entry.updatedAt) {
      entry.updatedAt = ts;
    }
    map.set(date, entry);
  }
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}
