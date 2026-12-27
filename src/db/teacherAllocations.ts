import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { getMongoDb } from './mongo.ts';

export const TEACHER_ALLOCATIONS_COLLECTION = 'teacher_class_assignments';

export const ALLOCATION_CLASS_TYPES = ['THEORY', 'PRACTICAL', 'BOTH'] as const;
export type AllocationClassType = (typeof ALLOCATION_CLASS_TYPES)[number];

export const SEMESTER_LABELS = [
  '1st Semester',
  '2nd Semester',
  '3rd Semester',
  '4th Semester',
  '5th Semester',
  '6th Semester',
  '7th Semester',
  '8th Semester',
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

const SAFE_SUBJECT_CODE_REGEX = /^[A-Za-z0-9._/\-\s]+$/;
const SAFE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface TeacherClassAllocationDoc {
  id: string;
  allocationKey: string;
  teacherId: string;
  teacherName: string;
  teacherEmail?: string;
  department: string;
  departmentCode: string;
  semester: string;
  semesterNumber: number;
  subjectCode: string;
  subjectName: string;
  subjectNameBn?: string;
  section: string;
  group?: string;
  shift: string;
  classType: AllocationClassType;
  session?: string;
  confirmedBy?: string;
  confirmedRole?: string;
  isConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AllocationFilterParams {
  department?: string;
  semester?: string;
  teacherId?: string;
  subjectCode?: string;
  shift?: string;
  section?: string;
  group?: string;
  classType?: string;
  isConfirmed?: string;
  search?: string;
}

export class AllocationValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'AllocationValidationError';
    this.status = status;
  }
}

export class DuplicateAllocationError extends Error {
  status = 409;
  existing?: TeacherClassAllocationDoc;
  constructor(message: string, existing?: TeacherClassAllocationDoc) {
    super(message);
    this.name = 'DuplicateAllocationError';
    this.existing = existing;
  }
}

declare global {
  var _memoryTeacherAllocations: TeacherClassAllocationDoc[] | undefined;
}

function getMemoryStore(): TeacherClassAllocationDoc[] {
  if (!global._memoryTeacherAllocations) {
    global._memoryTeacherAllocations = [];
  }
  return global._memoryTeacherAllocations;
}

function normalizeDigits(str: string): string {
  return String(str || '').replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

function safeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function safeSlug(val: string, maxLen = 40): string {
  return (
    String(val || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLen) || 'X'
  );
}

export function normalizeDepartmentCode(dept?: string | null): string {
  const clean = String(dept || '').trim().toLowerCase();
  if (!clean) return 'GENERAL';
  if (/(^|[^a-z])cst([^a-z]|$)|computer|কম্পিউটার|cse/.test(clean)) return 'CST';
  if (/(^|[^a-z])et([^a-z]|$)|electrical|ইলেকট্রিক্যাল|ইলেকট্রিকাল|eee/.test(clean)) return 'ET';
  if (/(^|[^a-z])ent([^a-z]|$)|electronics|ইলেকট্রনিক্স|ইলেকট্রনিকস|ete/.test(clean)) return 'ENT';
  if (/(^|[^a-z])tct([^a-z]|$)|telecom|telecommunication|টেলিকমিউনিকেশন/.test(clean)) return 'TCT';
  if (/civil|সিভিল/.test(clean)) return 'CIVIL';
  if (/mech|mechanical|মেকানিক্যাল/.test(clean)) return 'MECH';
  if (/power|পাওয়ার|পাওয়ার/.test(clean)) return 'PT';
  if (/arch|architecture|আর্কিটেকচার/.test(clean)) return 'ARCH';
  if (/non[- ]?tech|নন[- ]?টেক/.test(clean)) return 'NON_TECH';
  return (
    String(dept || 'GENERAL')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .slice(0, 24) || 'GENERAL'
  );
}

/**
 * Strictly parses semester input (1st..8th in English or Bengali numerals).
 * Returns null if invalid or outside 1..8.
 */
export function parseValidSemester(input?: unknown): { label: string; number: number } | null {
  if (input === null || input === undefined) return null;
  const raw =
    typeof input === 'number' && Number.isInteger(input)
      ? String(input)
      : typeof input === 'string'
        ? normalizeDigits(input).trim()
        : '';
  if (!raw) return null;

  const numbers = raw.match(/\d+/g);
  if (!numbers || numbers.length !== 1) return null;
  const num = Number.parseInt(numbers[0], 10);
  if (!Number.isInteger(num) || num < 1 || num > 8) return null;

  return {
    number: num,
    label: SEMESTER_LABELS[num - 1],
  };
}

export function normalizeShift(input?: unknown): string {
  const raw = safeString(input, 32);
  if (!raw) return 'ALL';
  const lower = raw.toLowerCase();
  if (lower === 'all' || lower === 'any') return 'ALL';
  if (lower === '1' || lower === '1st' || lower.includes('1st shift') || lower.includes('first')) {
    return '1st Shift';
  }
  if (lower === '2' || lower === '2nd' || lower.includes('2nd shift') || lower.includes('second')) {
    return '2nd Shift';
  }
  if (lower === 'morning') return 'Morning';
  if (lower === 'day') return 'Day';
  return raw;
}

export function normalizeSectionGroup(sectionInput?: unknown, groupInput?: unknown): {
  section: string;
  group?: string;
} {
  const rawGroup = safeString(groupInput, 20);
  const rawSection = safeString(sectionInput, 20);
  const chosen = rawGroup || rawSection;
  if (!chosen) {
    return { section: 'ALL' };
  }
  const normalized = chosen.toUpperCase().replace(/\s+/g, ' ');
  return {
    section: normalized,
    group: rawGroup ? normalized : undefined,
  };
}

export function normalizeSubjectCode(input?: unknown): string {
  if (input === null || input === undefined) return '';
  if (typeof input !== 'string') {
    throw new AllocationValidationError('Subject code must be a string.');
  }
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.length > 32 || !SAFE_SUBJECT_CODE_REGEX.test(trimmed)) {
    throw new AllocationValidationError('Subject code contains invalid characters or exceeds 32 characters.');
  }
  return trimmed.toUpperCase().replace(/\s+/g, '-');
}

export function computeAllocationKey(parts: {
  teacherId: string;
  departmentCode: string;
  semesterNumber: number;
  subjectCode: string;
  subjectName: string;
  section: string;
  shift: string;
}): string {
  const subjectToken = parts.subjectCode
    ? `CODE:${parts.subjectCode.trim().toUpperCase()}`
    : `NAME:${parts.subjectName.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  const rawKey = [
    parts.teacherId.trim().toLowerCase(),
    parts.departmentCode.trim().toUpperCase(),
    `S${parts.semesterNumber}`,
    subjectToken,
    parts.section.trim().toUpperCase(),
    parts.shift.trim().toUpperCase(),
  ].join('|');

  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex').slice(0, 32);
}

function buildAllocationId(parts: {
  teacherId: string;
  departmentCode: string;
  semesterNumber: number;
  subjectCode: string;
  subjectName: string;
  section: string;
  shift: string;
  allocationKey: string;
}): string {
  const subSlug = safeSlug(parts.subjectCode || parts.subjectName, 18);
  const hashSuffix = parts.allocationKey.slice(0, 8).toUpperCase();
  return `tca_${safeSlug(parts.departmentCode, 12)}_S${parts.semesterNumber}_${safeSlug(parts.teacherId, 16)}_${subSlug}_${safeSlug(parts.section, 6)}_${safeSlug(parts.shift, 8)}_${hashSuffix}`;
}

export function buildValidatedAllocation(
  body: Record<string, any>,
  authUser: { uid?: string; name?: string; email?: string; role?: string } | undefined,
  existing?: TeacherClassAllocationDoc
): TeacherClassAllocationDoc {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AllocationValidationError('Request body must be a valid JSON object.');
  }

  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);

  const teacherId = has('teacherId')
    ? safeString(body.teacherId, 80)
    : existing?.teacherId || safeString(authUser?.uid, 80);

  const teacherName = has('teacherName')
    ? safeString(body.teacherName, 120)
    : existing?.teacherName || safeString(authUser?.name, 120);

  const rawEmail = has('teacherEmail')
    ? safeString(body.teacherEmail, 160).toLowerCase()
    : existing?.teacherEmail || '';
  if (rawEmail && !SAFE_EMAIL_REGEX.test(rawEmail)) {
    throw new AllocationValidationError('Teacher email address is invalid.');
  }

  const department = has('department')
    ? safeString(body.department, 120)
    : existing?.department || safeString(body.departmentCode, 40);

  const departmentCodeInput = has('departmentCode')
    ? safeString(body.departmentCode, 40)
    : has('department')
      ? department
      : existing?.departmentCode || department;

  const semesterInput = has('semester')
    ? body.semester
    : existing?.semester;
  const parsedSemester = parseValidSemester(semesterInput);

  const subjectNameInput = has('subjectName')
    ? body.subjectName
    : has('className')
      ? body.className
      : existing?.subjectName;
  const subjectName = safeString(subjectNameInput, 160);

  const subjectCode = has('subjectCode')
    ? normalizeSubjectCode(body.subjectCode)
    : existing?.subjectCode || '';

  const subjectNameBn = has('subjectNameBn')
    ? safeString(body.subjectNameBn, 160) || undefined
    : existing?.subjectNameBn;

  const shift = has('shift')
    ? normalizeShift(body.shift)
    : existing?.shift || 'ALL';

  const { section, group } = has('group')
    ? normalizeSectionGroup(undefined, body.group)
    : has('section')
      ? {
          section: normalizeSectionGroup(body.section, undefined).section,
          group: undefined,
        }
      : {
          section: existing?.section || 'ALL',
          group: existing?.group,
        };

  let classType: AllocationClassType = existing?.classType || 'BOTH';
  if (has('classType')) {
    const rawType = safeString(body.classType, 16).toUpperCase();
    if (!rawType) {
      classType = 'BOTH';
    } else if ((ALLOCATION_CLASS_TYPES as readonly string[]).includes(rawType)) {
      classType = rawType as AllocationClassType;
    } else {
      throw new AllocationValidationError('classType must be one of THEORY, PRACTICAL, or BOTH.');
    }
  }

  const session = has('session')
    ? safeString(body.session, 24) || undefined
    : existing?.session;

  const isConfirmed = has('isConfirmed')
    ? Boolean(body.isConfirmed)
    : existing?.isConfirmed ?? true;

  if (!teacherId || !teacherName) {
    throw new AllocationValidationError('Teacher ID and Teacher Name are required.');
  }
  if (!department) {
    throw new AllocationValidationError('Department (e.g. CST, ET, ENT, TCT) is required.');
  }
  if (!parsedSemester) {
    throw new AllocationValidationError('Semester is required and must be between 1st and 8th.');
  }
  if (!subjectName) {
    throw new AllocationValidationError('Subject / Class name is required.');
  }

  const departmentCode = normalizeDepartmentCode(departmentCodeInput || department);
  const allocationKey = computeAllocationKey({
    teacherId,
    departmentCode,
    semesterNumber: parsedSemester.number,
    subjectCode,
    subjectName,
    section,
    shift,
  });

  const now = new Date().toISOString();
  const id =
    existing?.id ||
    buildAllocationId({
      teacherId,
      departmentCode,
      semesterNumber: parsedSemester.number,
      subjectCode,
      subjectName,
      section,
      shift,
      allocationKey,
    });

  return {
    id,
    allocationKey,
    teacherId,
    teacherName,
    teacherEmail: rawEmail || undefined,
    department,
    departmentCode,
    semester: parsedSemester.label,
    semesterNumber: parsedSemester.number,
    subjectCode,
    subjectName,
    subjectNameBn,
    section,
    group,
    shift,
    classType,
    session,
    confirmedBy: safeString(authUser?.name, 120) || existing?.confirmedBy || teacherName,
    confirmedRole: safeString(authUser?.role, 24).toUpperCase() || existing?.confirmedRole || 'TEACHER',
    isConfirmed,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

function stripMongoId<T extends Record<string, any>>(doc: T): Omit<T, '_id'> {
  const { _id: _ignored, ...rest } = doc as any;
  return rest;
}

function deriveAllocationKeyForLegacy(doc: any): string {
  if (typeof doc.allocationKey === 'string' && doc.allocationKey) return doc.allocationKey;
  const parsedSem = parseValidSemester(doc.semester);
  return computeAllocationKey({
    teacherId: String(doc.teacherId || ''),
    departmentCode: normalizeDepartmentCode(doc.departmentCode || doc.department),
    semesterNumber: parsedSem?.number || 1,
    subjectCode: String(doc.subjectCode || '').trim().toUpperCase(),
    subjectName: String(doc.subjectName || ''),
    section: String(doc.section || 'ALL').trim().toUpperCase(),
    shift: normalizeShift(doc.shift),
  });
}

function normalizeDocForResponse(doc: any): TeacherClassAllocationDoc {
  const parsedSem = parseValidSemester(doc.semester);
  return {
    ...stripMongoId(doc),
    allocationKey: deriveAllocationKeyForLegacy(doc),
    semesterNumber:
      typeof doc.semesterNumber === 'number' ? doc.semesterNumber : parsedSem?.number || 1,
    subjectCode: typeof doc.subjectCode === 'string' ? doc.subjectCode : '',
    section: typeof doc.section === 'string' && doc.section ? doc.section : 'ALL',
    shift: typeof doc.shift === 'string' && doc.shift ? doc.shift : 'ALL',
    classType:
      doc.classType === 'THEORY' || doc.classType === 'PRACTICAL' ? doc.classType : 'BOTH',
    isConfirmed: Boolean(doc.isConfirmed),
    createdAt: doc.createdAt || doc.updatedAt || new Date().toISOString(),
    updatedAt: doc.updatedAt || new Date().toISOString(),
  } as TeacherClassAllocationDoc;
}

export async function ensureTeacherAllocationIndexes(db: Db): Promise<void> {
  const col = db.collection(TEACHER_ALLOCATIONS_COLLECTION);
  await Promise.all([
    col.createIndex({ id: 1 }, { unique: true }),
    col.createIndex({ allocationKey: 1 }, { unique: true, sparse: true }),
    col.createIndex({ departmentCode: 1, semester: 1 }),
    col.createIndex({ teacherId: 1 }),
    col.createIndex({ departmentCode: 1, semesterNumber: 1, shift: 1, section: 1 }),
  ]);
}

export async function listTeacherAllocations(
  filters: AllocationFilterParams = {}
): Promise<TeacherClassAllocationDoc[]> {
  const deptCodeFilter =
    filters.department && filters.department.trim().toUpperCase() !== 'ALL'
      ? normalizeDepartmentCode(filters.department)
      : '';

  let semNumFilter: number | null = null;
  if (filters.semester && filters.semester.trim().toUpperCase() !== 'ALL') {
    const parsed = parseValidSemester(filters.semester);
    if (!parsed) {
      throw new AllocationValidationError('Semester filter must be between 1st and 8th.');
    }
    semNumFilter = parsed.number;
  }

  const teacherFilter = safeString(filters.teacherId, 80);
  const subjectCodeFilter = filters.subjectCode ? normalizeSubjectCode(filters.subjectCode) : '';
  const shiftFilter =
    filters.shift && filters.shift.trim().toUpperCase() !== 'ALL'
      ? normalizeShift(filters.shift)
      : '';
  const sectionFilter = safeString(filters.group || filters.section, 20).toUpperCase();
  const classTypeFilter = safeString(filters.classType, 16).toUpperCase();
  const searchFilter = safeString(filters.search, 100).toLowerCase();
  const confirmedFilter =
    filters.isConfirmed === 'true'
      ? true
      : filters.isConfirmed === 'false'
        ? false
        : null;

  let list: TeacherClassAllocationDoc[] = [];

  try {
    const mongo = await getMongoDb();
    if (mongo) {
      const query: Record<string, any> = {};
      if (deptCodeFilter) query.departmentCode = deptCodeFilter;
      if (teacherFilter) query.teacherId = teacherFilter;
      if (subjectCodeFilter) query.subjectCode = subjectCodeFilter;
      if (classTypeFilter && (ALLOCATION_CLASS_TYPES as readonly string[]).includes(classTypeFilter)) {
        query.classType = classTypeFilter;
      }
      if (confirmedFilter !== null) {
        query.isConfirmed = confirmedFilter;
      }
      const docs = await mongo
        .collection(TEACHER_ALLOCATIONS_COLLECTION)
        .find(query)
        .sort({ updatedAt: -1 })
        .toArray();
      list = docs.map(normalizeDocForResponse);
    } else {
      list = [...getMemoryStore()].sort((a, b) =>
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
      );
    }
  } catch (err: any) {
    console.warn('[TeacherAllocations] Mongo read fallback to memory:', err?.message || err);
    list = [...getMemoryStore()].sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  }

  return list.filter((item) => {
    if (deptCodeFilter && normalizeDepartmentCode(item.departmentCode || item.department) !== deptCodeFilter) {
      return false;
    }
    if (semNumFilter !== null && item.semesterNumber !== semNumFilter) {
      return false;
    }
    if (teacherFilter && item.teacherId !== teacherFilter) {
      return false;
    }
    if (subjectCodeFilter && String(item.subjectCode || '').toUpperCase() !== subjectCodeFilter) {
      return false;
    }
    if (shiftFilter && normalizeShift(item.shift) !== shiftFilter) {
      return false;
    }
    if (sectionFilter && sectionFilter !== 'ALL' && String(item.section || '').toUpperCase() !== sectionFilter) {
      return false;
    }
    if (
      classTypeFilter &&
      classTypeFilter !== 'ALL' &&
      String(item.classType || '').toUpperCase() !== classTypeFilter
    ) {
      return false;
    }
    if (confirmedFilter !== null && Boolean(item.isConfirmed) !== confirmedFilter) {
      return false;
    }
    if (searchFilter) {
      const haystack = [
        item.teacherId,
        item.teacherName,
        item.department,
        item.departmentCode,
        item.semester,
        item.subjectCode,
        item.subjectName,
        item.subjectNameBn || '',
        item.shift,
        item.section,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchFilter)) return false;
    }
    return true;
  });
}

export async function getTeacherAllocationById(id: string): Promise<TeacherClassAllocationDoc | null> {
  const cleanId = safeString(id, 180);
  if (!cleanId) return null;

  try {
    const mongo = await getMongoDb();
    if (mongo) {
      const doc = await mongo.collection(TEACHER_ALLOCATIONS_COLLECTION).findOne({ id: cleanId });
      return doc ? normalizeDocForResponse(doc) : null;
    }
  } catch (err: any) {
    console.warn('[TeacherAllocations] Mongo getById fallback to memory:', err?.message || err);
  }

  const found = getMemoryStore().find((item) => item.id === cleanId);
  return found ? { ...found } : null;
}

export async function findDuplicateAllocation(
  allocationKey: string,
  excludeId?: string
): Promise<TeacherClassAllocationDoc | null> {
  try {
    const mongo = await getMongoDb();
    if (mongo) {
      const query: Record<string, any> = { allocationKey };
      if (excludeId) query.id = { $ne: excludeId };
      const exact = await mongo.collection(TEACHER_ALLOCATIONS_COLLECTION).findOne(query);
      if (exact) return normalizeDocForResponse(exact);

      // Also check legacy docs that may not have allocationKey populated yet
      const legacyDocs = await mongo
        .collection(TEACHER_ALLOCATIONS_COLLECTION)
        .find({ allocationKey: { $exists: false } })
        .toArray();
      const matchedLegacy = legacyDocs.find(
        (doc) => doc.id !== excludeId && deriveAllocationKeyForLegacy(doc) === allocationKey
      );
      return matchedLegacy ? normalizeDocForResponse(matchedLegacy) : null;
    }
  } catch (err: any) {
    console.warn('[TeacherAllocations] Mongo duplicate check fallback to memory:', err?.message || err);
  }

  const found = getMemoryStore().find(
    (item) => item.id !== excludeId && item.allocationKey === allocationKey
  );
  return found ? { ...found } : null;
}

export async function createTeacherAllocation(
  doc: TeacherClassAllocationDoc
): Promise<TeacherClassAllocationDoc> {
  const duplicate = await findDuplicateAllocation(doc.allocationKey);
  if (duplicate) {
    throw new DuplicateAllocationError(
      `Duplicate allocation: ${doc.teacherName} is already assigned to ${doc.departmentCode} ${doc.semester} — ${doc.subjectCode ? `${doc.subjectCode} (${doc.subjectName})` : doc.subjectName} [Shift: ${doc.shift}, Group: ${doc.section}].`,
      duplicate
    );
  }

  try {
    const mongo = await getMongoDb();
    if (mongo) {
      await mongo.collection(TEACHER_ALLOCATIONS_COLLECTION).insertOne({ ...doc });
      return doc;
    }
  } catch (err: any) {
    if (err?.code === 11000) {
      throw new DuplicateAllocationError(
        `Duplicate allocation: ${doc.teacherName} is already assigned to ${doc.departmentCode} ${doc.semester} — ${doc.subjectCode ? `${doc.subjectCode} (${doc.subjectName})` : doc.subjectName} [Shift: ${doc.shift}, Group: ${doc.section}].`
      );
    }
    console.warn('[TeacherAllocations] Mongo insert fallback to memory:', err?.message || err);
  }

  const mem = getMemoryStore();
  if (mem.some((x) => x.id === doc.id || x.allocationKey === doc.allocationKey)) {
    throw new DuplicateAllocationError(
      `Duplicate allocation: ${doc.teacherName} is already assigned to ${doc.departmentCode} ${doc.semester} — ${doc.subjectName}.`
    );
  }
  mem.unshift(doc);
  return doc;
}

export async function updateTeacherAllocation(
  id: string,
  doc: TeacherClassAllocationDoc
): Promise<TeacherClassAllocationDoc> {
  const cleanId = safeString(id, 180);
  const duplicate = await findDuplicateAllocation(doc.allocationKey, cleanId);
  if (duplicate) {
    throw new DuplicateAllocationError(
      `Duplicate allocation: ${doc.teacherName} is already assigned to ${doc.departmentCode} ${doc.semester} — ${doc.subjectCode ? `${doc.subjectCode} (${doc.subjectName})` : doc.subjectName} [Shift: ${doc.shift}, Group: ${doc.section}].`,
      duplicate
    );
  }

  const updatedDoc: TeacherClassAllocationDoc = { ...doc, id: cleanId };

  try {
    const mongo = await getMongoDb();
    if (mongo) {
      await mongo
        .collection(TEACHER_ALLOCATIONS_COLLECTION)
        .updateOne({ id: cleanId }, { $set: updatedDoc }, { upsert: false });
      return updatedDoc;
    }
  } catch (err: any) {
    if (err?.code === 11000) {
      throw new DuplicateAllocationError(
        `Duplicate allocation: ${doc.teacherName} is already assigned to ${doc.departmentCode} ${doc.semester} — ${doc.subjectName}.`
      );
    }
    console.warn('[TeacherAllocations] Mongo update fallback to memory:', err?.message || err);
  }

  const mem = getMemoryStore();
  const idx = mem.findIndex((x) => x.id === cleanId);
  if (idx >= 0) mem[idx] = updatedDoc;
  else mem.unshift(updatedDoc);
  return updatedDoc;
}

export async function deleteTeacherAllocationById(id: string): Promise<boolean> {
  const cleanId = safeString(id, 180);
  if (!cleanId) return false;

  try {
    const mongo = await getMongoDb();
    if (mongo) {
      const result = await mongo
        .collection(TEACHER_ALLOCATIONS_COLLECTION)
        .deleteOne({ id: cleanId });
      return (result.deletedCount || 0) > 0;
    }
  } catch (err: any) {
    console.warn('[TeacherAllocations] Mongo delete fallback to memory:', err?.message || err);
  }

  const mem = getMemoryStore();
  const before = mem.length;
  global._memoryTeacherAllocations = mem.filter((x) => x.id !== cleanId);
  return global._memoryTeacherAllocations.length < before;
}
