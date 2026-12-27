import { db, isSqlConfigured } from './index.ts';
import { getMongoDb } from './mongo.ts';
import { hashPassword, isPasswordHashed, sanitizeUser } from './auth.ts';
import { INITIAL_DEPARTMENTS, INITIAL_TEACHERS } from '../mockData.ts';
import {
  users,
  teachers,
  students,
  departments,
  subjects,
  routines,
  examSchedules,
  notices,
  assignments,
  assignmentSubmissions,
  studyMaterials,
  attendanceRecords,
  results,
  fees,
  leaveRequests,
  events,
  chatMessages,
  notifications,
  systemLogs,
  systemSettings,
} from './schema.ts';
import { eq, desc } from 'drizzle-orm';

interface InMemoryStore {
  users: any[];
  teachers: any[];
  students: any[];
  departments: any[];
  subjects: any[];
  routines: any[];
  examSchedules: any[];
  notices: any[];
  assignments: any[];
  submissions: any[];
  studyMaterials: any[];
  attendanceRecords: any[];
  results: any[];
  fees: any[];
  leaveRequests: any[];
  events: any[];
  chatMessages: any[];
  notifications: any[];
  systemLogs: any[];
  systemSettings: any | null;
}

declare global {
  var _campusInMemoryStore: InMemoryStore | undefined;
}

function createInitialMemoryStore(): InMemoryStore {
  return {
    users: [],
    teachers: INITIAL_TEACHERS.map((t) => ({ ...t })),
    students: [],
    departments: INITIAL_DEPARTMENTS.map((d) => ({ ...d })),
    subjects: [],
    routines: [],
    examSchedules: [],
    notices: [],
    assignments: [],
    submissions: [],
    studyMaterials: [],
    attendanceRecords: [],
    results: [],
    fees: [],
    leaveRequests: [],
    events: [],
    chatMessages: [],
    notifications: [],
    systemLogs: [],
    systemSettings: null,
  };
}

function getMemoryStore(): InMemoryStore {
  if (!global._campusInMemoryStore) {
    global._campusInMemoryStore = createInitialMemoryStore();
  }
  return global._campusInMemoryStore;
}

function upsertInMemoryList(list: any[], keyField: string, item: any) {
  const key = item[keyField];
  const idx = list.findIndex((x) => x[keyField] === key);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...item };
    return list[idx];
  }
  list.push(item);
  return item;
}

function isTransientError(error: any): boolean {
  if (!error) return false;
  const msg = `${error.message || ''} ${error.cause?.message || ''} ${error.stack || ''}`;
  return (
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('connection timeout') ||
    msg.includes('57P01') ||
    msg.includes('terminating connection') ||
    msg.includes('closed the connection unexpectedly')
  );
}

export async function withTransientRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: any;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      if (i < attempts - 1 && isTransientError(err)) {
        const delay = 500 * Math.pow(2, i) + Math.random() * 200;
        console.warn(`Transient DB connection drop (attempt ${i + 1}/${attempts}), retrying after ${Math.round(delay)}ms...`);
        await new Promise((res) => setTimeout(res, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function stripMongoId<T extends Record<string, any>>(doc: T): Omit<T, '_id'> {
  if (!doc || typeof doc !== 'object') return doc;
  const { _id: _ignored, ...rest } = doc as any;
  return rest;
}

function safeJsonParse<T>(raw: any, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function asString(val: unknown): string {
  return typeof val === 'string' ? val : String(val ?? '');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTeacherRow(r: any) {
  if (!r) return r;
  const clean = stripMongoId(r);
  const deptStr = asString(clean.department || '');
  const desigStr = asString(clean.designation || 'Lecturer / শিক্ষক');
  const rawDeptCode = clean.departmentCode === 'EEE' ? 'ET' : clean.departmentCode;
  const isPrincipal = Boolean(clean.isPrincipal || clean.role === 'PRINCIPAL');
  const isHOD = Boolean(clean.isHOD || clean.isDepartmentHead || clean.role === 'HOD');
  const resolvedRole = clean.role || (isPrincipal ? 'PRINCIPAL' : isHOD ? 'HOD' : 'TEACHER');

  return {
    ...clean,
    name: asString(clean.name || ''),
    email: asString(clean.email || ''),
    designation: desigStr,
    department: deptStr,
    departmentCode: rawDeptCode || undefined,
    role: resolvedRole,
    subjects: Array.isArray(clean.subjects)
      ? clean.subjects
      : safeJsonParse<string[]>(clean.subjects, []),
    experienceYears: Number(clean.experienceYears) || 0,
    isPrincipal,
    isHOD,
    isAdmin: Boolean(clean.isAdmin),
    isSelfRegistered: Boolean(clean.isSelfRegistered),
    publicDirectory: clean.publicDirectory !== undefined ? Boolean(clean.publicDirectory) : !clean.isSelfRegistered,
  };
}

function normalizeStudentRow(r: any) {
  if (!r) return r;
  const clean = stripMongoId(r);
  return {
    ...clean,
    cgpa: typeof clean.cgpa === 'number' ? clean.cgpa : parseFloat(String(clean.cgpa || '0')) || 0,
    attendancePercentage:
      typeof clean.attendancePercentage === 'number'
        ? clean.attendancePercentage
        : parseFloat(String(clean.attendancePercentage || '0')) || 0,
    pendingFees: Number(clean.pendingFees) || 0,
  };
}

function normalizeExamRow(r: any) {
  if (!r) return r;
  const clean = stripMongoId(r);
  return {
    ...clean,
    date: clean.date ?? clean.examDate ?? '',
    examDate: clean.examDate ?? clean.date ?? '',
    invigilator: clean.invigilator ?? clean.examType ?? '',
    examType: clean.examType ?? clean.invigilator ?? 'Exam',
  };
}

function normalizeResultRow(r: any) {
  if (!r) return r;
  const clean = stripMongoId(r);
  return {
    ...clean,
    subjectResults: Array.isArray(clean.subjectResults)
      ? clean.subjectResults
      : safeJsonParse(clean.subjectResults, []),
    gpa: typeof clean.gpa === 'number' ? clean.gpa : parseFloat(String(clean.gpa || '0')) || 0,
  };
}

// ==================== USERS QUERIES ====================
export async function getAllUsers(includePassword = false): Promise<any[]> {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo
      .collection('users')
      .find({})
      .sort({ registeredAt: -1 })
      .toArray();
    return docs.map((d) => (includePassword ? stripMongoId(d) : sanitizeUser(d)));
  }

  if (!isSqlConfigured()) {
    const rows = [...getMemoryStore().users].sort((a, b) =>
      String(b.registeredAt || '').localeCompare(String(a.registeredAt || ''))
    );
    return includePassword ? rows.map((r) => ({ ...r })) : rows.map((r) => sanitizeUser(r));
  }

  return withTransientRetry(async () => {
    const rows = await db.select().from(users).orderBy(desc(users.registeredAt));
    return includePassword ? rows : rows.map((r) => sanitizeUser(r));
  });
}

export async function getUserByUid(uid: string, includePassword = false): Promise<any> {
  const cleanUid = asString(uid).trim();
  if (!cleanUid) return null;

  const mongo = await getMongoDb();
  if (mongo) {
    const doc = await mongo.collection('users').findOne({ uid: cleanUid });
    if (!doc) return null;
    return includePassword ? stripMongoId(doc) : sanitizeUser(doc);
  }

  if (!isSqlConfigured()) {
    const row = getMemoryStore().users.find((u) => u.uid === cleanUid) || null;
    if (!row) return null;
    return includePassword ? { ...row } : sanitizeUser(row);
  }

  return withTransientRetry(async () => {
    const rows = await db.select().from(users).where(eq(users.uid, cleanUid)).limit(1);
    const row = rows[0] || null;
    if (!row) return null;
    return includePassword ? row : sanitizeUser(row);
  });
}

export async function findUserByLogin(identifier: string, selectedRole?: string) {
  const cleanIdent = asString(identifier).trim().toLowerCase();
  if (!cleanIdent) return null;

  const mongo = await getMongoDb();
  if (mongo) {
    const regex = new RegExp(`^${escapeRegex(cleanIdent)}$`, 'i');
    const identQuery = {
      $or: [{ email: regex }, { identifier: regex }, { uid: cleanIdent }],
    };
    if (selectedRole) {
      const roleMatch = await mongo.collection('users').findOne({
        role: asString(selectedRole),
        ...identQuery,
      });
      if (roleMatch) return stripMongoId(roleMatch);
    }
    const anyMatch = await mongo.collection('users').findOne(identQuery);
    return anyMatch ? stripMongoId(anyMatch) : null;
  }

  if (!isSqlConfigured()) {
    const all = getMemoryStore().users;
    if (selectedRole) {
      const roleMatch = all.find(
        (u) =>
          u.role === selectedRole &&
          ((u.email && u.email.toLowerCase() === cleanIdent) ||
            (u.identifier && u.identifier.toLowerCase() === cleanIdent) ||
            (u.uid && u.uid.toLowerCase() === cleanIdent))
      );
      if (roleMatch) return { ...roleMatch };
    }
    const found = all.find(
      (u) =>
        (u.email && u.email.toLowerCase() === cleanIdent) ||
        (u.identifier && u.identifier.toLowerCase() === cleanIdent) ||
        (u.uid && u.uid.toLowerCase() === cleanIdent)
    );
    return found ? { ...found } : null;
  }

  return withTransientRetry(async () => {
    const all = await db.select().from(users);
    if (selectedRole) {
      const roleMatch = all.find(
        (u) =>
          u.role === selectedRole &&
          ((u.email && u.email.toLowerCase() === cleanIdent) ||
            (u.identifier && u.identifier.toLowerCase() === cleanIdent) ||
            (u.uid && u.uid.toLowerCase() === cleanIdent))
      );
      if (roleMatch) return roleMatch;
    }
    return (
      all.find(
        (u) =>
          (u.email && u.email.toLowerCase() === cleanIdent) ||
          (u.identifier && u.identifier.toLowerCase() === cleanIdent) ||
          (u.uid && u.uid.toLowerCase() === cleanIdent)
      ) || null
    );
  });
}

export async function findUserByEmailOrIdentifier(email: string, identifier?: string) {
  const cleanEmail = asString(email).trim().toLowerCase();
  const cleanIdent = asString(identifier || '').trim().toLowerCase();

  const mongo = await getMongoDb();
  if (mongo) {
    const ors: any[] = [];
    if (cleanEmail) ors.push({ email: new RegExp(`^${escapeRegex(cleanEmail)}$`, 'i') });
    if (cleanIdent) ors.push({ identifier: new RegExp(`^${escapeRegex(cleanIdent)}$`, 'i') });
    if (ors.length === 0) return null;
    const doc = await mongo.collection('users').findOne({ $or: ors });
    return doc ? stripMongoId(doc) : null;
  }

  if (!isSqlConfigured()) {
    const all = getMemoryStore().users;
    const found = all.find(
      (u) =>
        (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail) ||
        (cleanIdent && u.identifier && u.identifier.toLowerCase() === cleanIdent)
    );
    return found ? { ...found } : null;
  }

  return withTransientRetry(async () => {
    const all = await db.select().from(users);
    return (
      all.find(
        (u) =>
          (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail) ||
          (cleanIdent && u.identifier && u.identifier.toLowerCase() === cleanIdent)
      ) || null
    );
  });
}

export async function upsertUser(data: Partial<typeof users.$inferInsert> & { uid: string }) {
  const existing = await getUserByUid(data.uid, true);

  let resolvedPassword = existing?.password ?? null;
  if (typeof data.password === 'string' && data.password.trim().length > 0) {
    const rawPass = data.password.trim();
    resolvedPassword = isPasswordHashed(rawPass) ? rawPass : hashPassword(rawPass);
  }

  const record = {
    uid: asString(data.uid),
    email: asString(data.email ?? existing?.email ?? '').toLowerCase(),
    name: asString(data.name ?? existing?.name ?? ''),
    password: resolvedPassword,
    role: asString(data.role ?? existing?.role ?? 'STUDENT'),
    identifier: data.identifier !== undefined ? asString(data.identifier) : existing?.identifier ?? null,
    department: data.department !== undefined ? data.department : existing?.department ?? null,
    semester: data.semester !== undefined ? data.semester : existing?.semester ?? null,
    designation: data.designation !== undefined ? data.designation : existing?.designation ?? null,
    phone: data.phone !== undefined ? data.phone : existing?.phone ?? null,
    avatar: data.avatar !== undefined ? data.avatar : existing?.avatar ?? null,
    status: asString(data.status ?? existing?.status ?? 'ACTIVE'),
  };

  const mongo = await getMongoDb();
  if (mongo) {
    const now = existing?.registeredAt || new Date().toISOString();
    await mongo.collection('users').updateOne(
      { uid: record.uid },
      {
        $set: record,
        $setOnInsert: { registeredAt: now },
      },
      { upsert: true }
    );
    const saved = await mongo.collection('users').findOne({ uid: record.uid });
    return sanitizeUser(saved || { ...record, registeredAt: now });
  }

  if (!isSqlConfigured()) {
    const now = existing?.registeredAt || new Date().toISOString();
    const saved = upsertInMemoryList(getMemoryStore().users, 'uid', { ...record, registeredAt: now });
    return sanitizeUser(saved);
  }

  return withTransientRetry(async () => {
    const inserted = await db
      .insert(users)
      .values(record)
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          name: record.name,
          email: record.email,
          password: record.password,
          role: record.role,
          identifier: record.identifier,
          department: record.department,
          semester: record.semester,
          designation: record.designation,
          phone: record.phone,
          avatar: record.avatar,
          status: record.status,
        },
      })
      .returning();
    return sanitizeUser(inserted[0]);
  });
}

export async function deleteUserRecord(uid: string) {
  const cleanUid = asString(uid).trim();
  const mongo = await getMongoDb();
  if (mongo) {
    const res = await mongo.collection('users').deleteOne({ uid: cleanUid });
    return { deletedCount: res.deletedCount };
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.users.length;
    store.users = store.users.filter((u) => u.uid !== cleanUid);
    return { deletedCount: before - store.users.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(users).where(eq(users.uid, cleanUid)).returning();
  });
}

// ==================== TEACHERS QUERIES ====================
export async function getAllTeachers() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('teachers').find({}).toArray();
    return docs.map(normalizeTeacherRow);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().teachers.map(normalizeTeacherRow);
  }
  return withTransientRetry(async () => {
    const rows = await db.select().from(teachers);
    return rows.map(normalizeTeacherRow);
  });
}

export async function upsertTeacher(data: any) {
  const cleanId = asString(data.id);
  const subjectsArr = Array.isArray(data.subjects)
    ? data.subjects
    : typeof data.subjects === 'string'
    ? safeJsonParse<string[]>(data.subjects, [])
    : data.subjectSpecialty
    ? [String(data.subjectSpecialty)]
    : [];
  const subjectsStr = JSON.stringify(subjectsArr);

  const mongoPayload = {
    id: cleanId,
    userId: data.userId ?? null,
    name: asString(data.name),
    email: asString(data.email),
    avatar: data.avatar ?? '',
    designation: asString(data.designation || 'Lecturer'),
    department: asString(data.department || ''),
    departmentCode: data.departmentCode ?? null,
    category: data.category ?? null,
    role: data.role ?? null,
    isDepartmentHead: Boolean(data.isDepartmentHead),
    subjectSpecialty: data.subjectSpecialty ?? null,
    faculty: data.faculty ?? null,
    shift: data.shift ?? null,
    bcsBatch: data.bcsBatch ?? null,
    phone: data.phone ?? null,
    mobilePhone: data.mobilePhone ?? null,
    officePhone: data.officePhone ?? null,
    officeRoom: data.officeRoom ?? null,
    qualification: data.qualification ?? null,
    experienceYears: Number(data.experienceYears) || 0,
    biography: data.biography ?? null,
    officeHours: data.officeHours ?? null,
    subjects: subjectsArr,
    isPrincipal: Boolean(data.isPrincipal || data.role === 'PRINCIPAL'),
    isHOD: Boolean(data.isHOD || data.isDepartmentHead || data.role === 'HOD'),
    isAdmin: Boolean(data.isAdmin),
    isSelfRegistered: Boolean(data.isSelfRegistered),
    publicDirectory: data.publicDirectory !== undefined ? Boolean(data.publicDirectory) : !data.isSelfRegistered,
    speechText: data.speechText ?? null,
  };

  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('teachers')
      .updateOne({ id: cleanId }, { $set: mongoPayload }, { upsert: true });
    return normalizeTeacherRow(mongoPayload);
  }

  if (!isSqlConfigured()) {
    const saved = upsertInMemoryList(getMemoryStore().teachers, 'id', mongoPayload);
    return normalizeTeacherRow(saved);
  }

  return withTransientRetry(async () => {
    const sqlPayload = {
      id: mongoPayload.id,
      userId: mongoPayload.userId,
      name: mongoPayload.name,
      email: mongoPayload.email,
      avatar: mongoPayload.avatar,
      designation: mongoPayload.designation,
      department: mongoPayload.department,
      faculty: mongoPayload.faculty,
      shift: mongoPayload.shift,
      bcsBatch: mongoPayload.bcsBatch,
      phone: mongoPayload.phone,
      mobilePhone: mongoPayload.mobilePhone,
      officePhone: mongoPayload.officePhone,
      officeRoom: mongoPayload.officeRoom,
      qualification: mongoPayload.qualification,
      experienceYears: mongoPayload.experienceYears,
      biography: mongoPayload.biography,
      officeHours: mongoPayload.officeHours,
      subjects: subjectsStr,
      isPrincipal: mongoPayload.isPrincipal,
      isHOD: mongoPayload.isHOD,
      isAdmin: mongoPayload.isAdmin,
      speechText: mongoPayload.speechText,
    };
    const inserted = await db
      .insert(teachers)
      .values(sqlPayload)
      .onConflictDoUpdate({
        target: teachers.id,
        set: {
          userId: sqlPayload.userId,
          name: sqlPayload.name,
          email: sqlPayload.email,
          avatar: sqlPayload.avatar,
          designation: sqlPayload.designation,
          department: sqlPayload.department,
          faculty: sqlPayload.faculty,
          shift: sqlPayload.shift,
          bcsBatch: sqlPayload.bcsBatch,
          phone: sqlPayload.phone,
          mobilePhone: sqlPayload.mobilePhone,
          officePhone: sqlPayload.officePhone,
          officeRoom: sqlPayload.officeRoom,
          qualification: sqlPayload.qualification,
          experienceYears: sqlPayload.experienceYears,
          biography: sqlPayload.biography,
          officeHours: sqlPayload.officeHours,
          subjects: sqlPayload.subjects,
          isPrincipal: sqlPayload.isPrincipal,
          isHOD: sqlPayload.isHOD,
          isAdmin: sqlPayload.isAdmin,
          speechText: sqlPayload.speechText,
        },
      })
      .returning();
    return normalizeTeacherRow(inserted[0]);
  });
}

export async function deleteTeacherRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    const res = await mongo.collection('teachers').deleteOne({ id: cleanId });
    return { deletedCount: res.deletedCount };
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.teachers.length;
    store.teachers = store.teachers.filter((t) => t.id !== cleanId);
    return { deletedCount: before - store.teachers.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(teachers).where(eq(teachers.id, cleanId)).returning();
  });
}

// ==================== STUDENTS QUERIES ====================
export async function getAllStudents() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('students').find({}).toArray();
    return docs.map(normalizeStudentRow);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().students.map(normalizeStudentRow);
  }
  return withTransientRetry(async () => {
    const rows = await db.select().from(students);
    return rows.map(normalizeStudentRow);
  });
}

export async function upsertStudent(data: any) {
  const cleanId = asString(data.id);
  const mongoPayload = {
    id: cleanId,
    userId: data.userId ?? null,
    name: asString(data.name),
    email: data.email ?? '',
    avatar: data.avatar ?? '',
    rollNumber: asString(data.rollNumber),
    registrationNumber: data.registrationNumber ?? '',
    department: asString(data.department),
    semester: asString(data.semester),
    section: data.section ?? 'A',
    session: data.session ?? '',
    cgpa: Number(data.cgpa) || 0,
    phone: data.phone ?? '',
    address: data.address ?? '',
    guardianName: data.guardianName ?? '',
    guardianPhone: data.guardianPhone ?? '',
    bloodGroup: data.bloodGroup ?? '',
    attendancePercentage: Number(data.attendancePercentage) || 0,
    pendingFees: Number(data.pendingFees) || 0,
  };

  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('students')
      .updateOne({ id: cleanId }, { $set: mongoPayload }, { upsert: true });
    return normalizeStudentRow(mongoPayload);
  }

  if (!isSqlConfigured()) {
    const saved = upsertInMemoryList(getMemoryStore().students, 'id', mongoPayload);
    return normalizeStudentRow(saved);
  }

  return withTransientRetry(async () => {
    const sqlPayload = {
      ...mongoPayload,
      cgpa: String(mongoPayload.cgpa),
      attendancePercentage: String(mongoPayload.attendancePercentage),
    };
    const inserted = await db
      .insert(students)
      .values(sqlPayload)
      .onConflictDoUpdate({
        target: students.id,
        set: {
          userId: sqlPayload.userId,
          name: sqlPayload.name,
          email: sqlPayload.email,
          avatar: sqlPayload.avatar,
          rollNumber: sqlPayload.rollNumber,
          registrationNumber: sqlPayload.registrationNumber,
          department: sqlPayload.department,
          semester: sqlPayload.semester,
          section: sqlPayload.section,
          session: sqlPayload.session,
          phone: sqlPayload.phone,
          address: sqlPayload.address,
          bloodGroup: sqlPayload.bloodGroup,
          cgpa: sqlPayload.cgpa,
          attendancePercentage: sqlPayload.attendancePercentage,
          pendingFees: sqlPayload.pendingFees,
          guardianName: sqlPayload.guardianName,
          guardianPhone: sqlPayload.guardianPhone,
        },
      })
      .returning();
    return normalizeStudentRow(inserted[0]);
  });
}

export async function deleteStudentRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    const res = await mongo.collection('students').deleteOne({ id: cleanId });
    return { deletedCount: res.deletedCount };
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.students.length;
    store.students = store.students.filter((s) => s.id !== cleanId);
    return { deletedCount: before - store.students.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(students).where(eq(students.id, cleanId)).returning();
  });
}

// ==================== DEPARTMENTS QUERIES ====================
export async function getAllDepartments() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('departments').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().departments.map((d) => ({ ...d }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(departments);
  });
}

export async function upsertDepartment(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    code: asString(data.code),
    name: asString(data.name),
    headName: data.headName ?? '',
    totalStudents: Number(data.totalStudents) || 0,
    totalTeachers: Number(data.totalTeachers) || 0,
    coursesCount: Number(data.coursesCount) || 0,
    iconName: data.iconName ?? 'Building',
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('departments').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().departments, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(departments)
      .values(payload)
      .onConflictDoUpdate({ target: departments.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteDepartmentRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('departments').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.departments.length;
    store.departments = store.departments.filter((d) => d.id !== cleanId);
    return { deletedCount: before - store.departments.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(departments).where(eq(departments.id, cleanId)).returning();
  });
}

// ==================== SUBJECTS QUERIES ====================
export async function getAllSubjects() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('subjects').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().subjects.map((s) => ({ ...s }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(subjects);
  });
}

export async function upsertSubject(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    code: asString(data.code),
    name: asString(data.name),
    department: asString(data.department),
    semester: asString(data.semester),
    credits: Number(data.credits) || 3,
    teacherName: data.teacherName ?? '',
    teacherId: data.teacherId ?? '',
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('subjects').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().subjects, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(subjects)
      .values(payload)
      .onConflictDoUpdate({ target: subjects.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function bulkUpsertSubjects(items: any[]): Promise<number> {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const normalized = items.map((data) => ({
    id: asString(data.id),
    code: asString(data.code),
    name: asString(data.name),
    department: asString(data.department),
    semester: asString(data.semester),
    credits: Number(data.credits) || 3,
    teacherName: data.teacherName ?? '',
    teacherId: data.teacherId ?? '',
  }));

  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('subjects').bulkWrite(
      normalized.map((payload) => ({
        updateOne: {
          filter: { id: payload.id },
          update: { $set: payload },
          upsert: true,
        },
      })),
      { ordered: false }
    );
    return normalized.length;
  }

  for (const payload of normalized) {
    await upsertSubject(payload);
  }
  return normalized.length;
}

export async function deleteSubjectRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('subjects').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.subjects.length;
    store.subjects = store.subjects.filter((s) => s.id !== cleanId);
    return { deletedCount: before - store.subjects.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(subjects).where(eq(subjects.id, cleanId)).returning();
  });
}

// ==================== ROUTINES QUERIES ====================
export async function getAllRoutines() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('routines').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().routines.map((r) => ({ ...r }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(routines);
  });
}

export async function upsertRoutine(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    day: asString(data.day),
    timeSlot: asString(data.timeSlot),
    subjectCode: asString(data.subjectCode),
    subjectName: asString(data.subjectName),
    teacherName: data.teacherName ?? '',
    roomNumber: data.roomNumber ?? '',
    department: asString(data.department),
    semester: asString(data.semester),
    section: data.section ?? '',
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('routines').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().routines, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(routines)
      .values(payload)
      .onConflictDoUpdate({ target: routines.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteRoutineRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('routines').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.routines.length;
    store.routines = store.routines.filter((r) => r.id !== cleanId);
    return { deletedCount: before - store.routines.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(routines).where(eq(routines.id, cleanId)).returning();
  });
}

// ==================== EXAM SCHEDULES QUERIES ====================
export async function getAllExamSchedules() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('exam_schedules').find({}).toArray();
    return docs.map(normalizeExamRow);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().examSchedules.map(normalizeExamRow);
  }
  return withTransientRetry(async () => {
    const rows = await db.select().from(examSchedules);
    return rows.map(normalizeExamRow);
  });
}

export async function upsertExamSchedule(data: any) {
  const cleanId = asString(data.id);
  const sqlPayload = {
    id: cleanId,
    subjectCode: asString(data.subjectCode),
    subjectName: asString(data.subjectName),
    department: asString(data.department),
    semester: asString(data.semester),
    examDate: asString(data.examDate ?? data.date ?? ''),
    timeSlot: asString(data.timeSlot),
    roomNumber: asString(data.roomNumber),
    examType: asString(data.examType ?? data.invigilator ?? 'Exam'),
  };
  const mongo = await getMongoDb();
  if (mongo) {
    const mongoPayload = {
      ...sqlPayload,
      date: sqlPayload.examDate,
      invigilator: sqlPayload.examType,
    };
    await mongo.collection('exam_schedules').updateOne({ id: cleanId }, { $set: mongoPayload }, { upsert: true });
    return normalizeExamRow(mongoPayload);
  }
  if (!isSqlConfigured()) {
    const saved = upsertInMemoryList(getMemoryStore().examSchedules, 'id', {
      ...sqlPayload,
      date: sqlPayload.examDate,
      invigilator: sqlPayload.examType,
    });
    return normalizeExamRow(saved);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(examSchedules)
      .values(sqlPayload)
      .onConflictDoUpdate({ target: examSchedules.id, set: sqlPayload })
      .returning();
    return normalizeExamRow(inserted[0]);
  });
}

export async function deleteExamScheduleRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('exam_schedules').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.examSchedules.length;
    store.examSchedules = store.examSchedules.filter((e) => e.id !== cleanId);
    return { deletedCount: before - store.examSchedules.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(examSchedules).where(eq(examSchedules.id, cleanId)).returning();
  });
}

// ==================== NOTICES QUERIES ====================
export async function getAllNotices() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('notices').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().notices.map((n) => ({ ...n }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(notices);
  });
}

export async function upsertNotice(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    title: asString(data.title),
    content: asString(data.content),
    category: asString(data.category || 'General'),
    publishedBy: data.publishedBy ?? '',
    publishDate: data.publishDate ?? new Date().toISOString().split('T')[0],
    targetRole: data.targetRole ?? 'ALL',
    attachmentName: data.attachmentName ?? null,
    attachmentUrl: data.attachmentUrl ?? null,
    isImportant: Boolean(data.isImportant),
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('notices').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().notices, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(notices)
      .values(payload)
      .onConflictDoUpdate({ target: notices.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteNoticeRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('notices').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.notices.length;
    store.notices = store.notices.filter((n) => n.id !== cleanId);
    return { deletedCount: before - store.notices.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(notices).where(eq(notices.id, cleanId)).returning();
  });
}

// ==================== ASSIGNMENTS & SUBMISSIONS QUERIES ====================
export async function getAllAssignments() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('assignments').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().assignments.map((a) => ({ ...a }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(assignments);
  });
}

export async function upsertAssignment(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    title: asString(data.title),
    description: data.description ?? '',
    subjectCode: asString(data.subjectCode),
    subjectName: asString(data.subjectName),
    teacherName: data.teacherName ?? '',
    teacherId: data.teacherId ?? '',
    department: asString(data.department),
    semester: asString(data.semester),
    dueDate: asString(data.dueDate),
    maxMarks: Number(data.maxMarks) || 100,
    attachmentName: data.attachmentName ?? null,
    attachmentUrl: data.attachmentUrl ?? null,
    createdAt: data.createdAt ?? new Date().toISOString().split('T')[0],
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('assignments').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().assignments, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(assignments)
      .values(payload)
      .onConflictDoUpdate({ target: assignments.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteAssignmentRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('assignments').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.assignments.length;
    store.assignments = store.assignments.filter((a) => a.id !== cleanId);
    return { deletedCount: before - store.assignments.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(assignments).where(eq(assignments.id, cleanId)).returning();
  });
}

export async function getAllSubmissions() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('assignment_submissions').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().submissions.map((s) => ({ ...s }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(assignmentSubmissions);
  });
}

export async function upsertSubmission(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    assignmentId: asString(data.assignmentId),
    studentId: asString(data.studentId),
    studentName: asString(data.studentName),
    rollNumber: asString(data.rollNumber),
    submittedAt: asString(data.submittedAt),
    fileName: asString(data.fileName),
    fileSize: data.fileSize ?? '',
    fileUrl: data.fileUrl ?? '#',
    marksObtained: data.marksObtained !== undefined && data.marksObtained !== null ? Number(data.marksObtained) : null,
    teacherFeedback: data.teacherFeedback ?? null,
    status: asString(data.status || 'SUBMITTED'),
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('assignment_submissions')
      .updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().submissions, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(assignmentSubmissions)
      .values(payload)
      .onConflictDoUpdate({ target: assignmentSubmissions.id, set: payload })
      .returning();
    return inserted[0];
  });
}

// ==================== STUDY MATERIALS QUERIES ====================
export async function getAllStudyMaterials() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('study_materials').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().studyMaterials.map((m) => ({ ...m }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(studyMaterials);
  });
}

export async function upsertStudyMaterial(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    title: asString(data.title),
    description: data.description ?? '',
    subjectCode: asString(data.subjectCode),
    subjectName: asString(data.subjectName),
    teacherName: data.teacherName ?? '',
    department: asString(data.department),
    semester: asString(data.semester),
    fileType: asString(data.fileType || 'pdf'),
    fileUrl: asString(data.fileUrl || '#'),
    fileSize: data.fileSize ?? null,
    uploadedAt: data.uploadedAt ?? new Date().toISOString().split('T')[0],
    videoDuration: data.videoDuration ?? null,
    category: data.category ?? null,
    pages: data.pages !== undefined && data.pages !== null ? Number(data.pages) : null,
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('study_materials')
      .updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().studyMaterials, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(studyMaterials)
      .values(payload)
      .onConflictDoUpdate({ target: studyMaterials.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteStudyMaterialRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('study_materials').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.studyMaterials.length;
    store.studyMaterials = store.studyMaterials.filter((m) => m.id !== cleanId);
    return { deletedCount: before - store.studyMaterials.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(studyMaterials).where(eq(studyMaterials.id, cleanId)).returning();
  });
}

// ==================== ATTENDANCE QUERIES ====================
export async function getAllAttendance() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('attendance_records').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().attendanceRecords.map((a) => ({ ...a }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(attendanceRecords);
  });
}

export async function saveAttendanceRecords(records: any[]) {
  if (!Array.isArray(records) || records.length === 0) return [];
  const normalized = records.map((r) => ({
    id: asString(r.id),
    ...(r.attendanceKey ? { attendanceKey: asString(r.attendanceKey) } : {}),
    studentId: asString(r.studentId),
    studentName: asString(r.studentName),
    rollNumber: asString(r.rollNumber),
    subjectCode: asString(r.subjectCode),
    ...(r.subjectKey ? { subjectKey: asString(r.subjectKey) } : {}),
    subjectName: r.subjectName ? asString(r.subjectName) : '',
    department: r.department ? asString(r.department) : '',
    departmentCode: r.departmentCode ? asString(r.departmentCode) : '',
    semester: r.semester ? asString(r.semester) : '',
    ...(typeof r.semesterNumber === 'number' ? { semesterNumber: r.semesterNumber } : {}),
    section: r.section ? asString(r.section) : '',
    ...(r.shift ? { shift: asString(r.shift) } : {}),
    ...(r.allocationId ? { allocationId: asString(r.allocationId) } : {}),
    date: asString(r.date),
    status: asString(r.status || 'PRESENT'),
    markedByTeacherId: r.markedByTeacherId ?? '',
    markedByTeacherName: r.markedByTeacherName ? asString(r.markedByTeacherName) : '',
    ...(r.createdAt ? { createdAt: asString(r.createdAt) } : {}),
    ...(r.updatedAt ? { updatedAt: asString(r.updatedAt) } : {}),
  }));

  const mongo = await getMongoDb();
  if (mongo) {
    for (const rec of normalized) {
      const filter = rec.attendanceKey ? { attendanceKey: rec.attendanceKey } : { id: rec.id };
      await mongo
        .collection('attendance_records')
        .updateOne(filter, { $set: rec }, { upsert: true });
    }
    return normalized;
  }

  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    for (const rec of normalized) {
      upsertInMemoryList(store.attendanceRecords, 'id', rec);
    }
    return normalized;
  }

  return withTransientRetry(async () => {
    const saved: any[] = [];
    for (const rec of normalized) {
      const sqlRec = {
        id: rec.id,
        studentId: rec.studentId,
        studentName: rec.studentName,
        rollNumber: rec.rollNumber,
        subjectCode: rec.subjectCode,
        date: rec.date,
        status: rec.status,
        markedByTeacherId: rec.markedByTeacherId,
      };
      const inserted = await db
        .insert(attendanceRecords)
        .values(sqlRec)
        .onConflictDoUpdate({ target: attendanceRecords.id, set: sqlRec })
        .returning();
      if (inserted[0]) saved.push({ ...rec, ...inserted[0] });
    }
    return saved;
  });
}

// ==================== RESULTS QUERIES ====================
export async function getAllResults() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('results').find({}).toArray();
    return docs.map(normalizeResultRow);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().results.map(normalizeResultRow);
  }
  return withTransientRetry(async () => {
    const rows = await db.select().from(results);
    return rows.map(normalizeResultRow);
  });
}

export async function upsertResult(data: any) {
  const cleanId = asString(data.id);
  const mongoPayload = {
    id: cleanId,
    studentId: asString(data.studentId),
    studentName: asString(data.studentName),
    rollNumber: asString(data.rollNumber),
    department: asString(data.department),
    semester: asString(data.semester),
    subjectResults: Array.isArray(data.subjectResults)
      ? data.subjectResults
      : safeJsonParse(data.subjectResults, []),
    gpa: Number(data.gpa) || 0,
    publishedDate: data.publishedDate ?? new Date().toISOString().split('T')[0],
  };

  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('results').updateOne({ id: cleanId }, { $set: mongoPayload }, { upsert: true });
    return normalizeResultRow(mongoPayload);
  }

  if (!isSqlConfigured()) {
    const saved = upsertInMemoryList(getMemoryStore().results, 'id', mongoPayload);
    return normalizeResultRow(saved);
  }

  return withTransientRetry(async () => {
    const sqlPayload = {
      ...mongoPayload,
      subjectResults: JSON.stringify(mongoPayload.subjectResults),
      gpa: String(mongoPayload.gpa),
    };
    const inserted = await db
      .insert(results)
      .values(sqlPayload)
      .onConflictDoUpdate({ target: results.id, set: sqlPayload })
      .returning();
    return normalizeResultRow(inserted[0]);
  });
}

export async function deleteResultRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('results').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.results.length;
    store.results = store.results.filter((r) => r.id !== cleanId);
    return { deletedCount: before - store.results.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(results).where(eq(results.id, cleanId)).returning();
  });
}

// ==================== FEES QUERIES ====================
export async function getAllFees() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('fees').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().fees.map((f) => ({ ...f }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(fees);
  });
}

export async function upsertFee(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    studentId: asString(data.studentId),
    studentName: asString(data.studentName),
    rollNumber: asString(data.rollNumber),
    department: asString(data.department),
    semester: asString(data.semester),
    title: asString(data.title),
    amount: Number(data.amount) || 0,
    dueDate: asString(data.dueDate),
    status: asString(data.status || 'PENDING'),
    paidDate: data.paidDate ?? null,
    receiptNo: data.receiptNo ?? null,
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('fees').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().fees, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(fees)
      .values(payload)
      .onConflictDoUpdate({ target: fees.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteFeeRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('fees').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.fees.length;
    store.fees = store.fees.filter((f) => f.id !== cleanId);
    return { deletedCount: before - store.fees.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(fees).where(eq(fees.id, cleanId)).returning();
  });
}

// ==================== LEAVE REQUESTS QUERIES ====================
export async function getAllLeaveRequests() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('leave_requests').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().leaveRequests.map((l) => ({ ...l }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(leaveRequests);
  });
}

export async function upsertLeaveRequest(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    applicantId: asString(data.applicantId),
    applicantName: asString(data.applicantName),
    applicantRole: asString(data.applicantRole || 'STUDENT'),
    department: asString(data.department || ''),
    leaveType: asString(data.leaveType || 'Casual Leave'),
    startDate: asString(data.startDate),
    endDate: asString(data.endDate),
    reason: asString(data.reason),
    status: asString(data.status || 'PENDING'),
    appliedDate: asString(data.appliedDate || new Date().toISOString().split('T')[0]),
    adminRemark: data.adminRemark ?? null,
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('leave_requests')
      .updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().leaveRequests, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(leaveRequests)
      .values(payload)
      .onConflictDoUpdate({ target: leaveRequests.id, set: payload })
      .returning();
    return inserted[0];
  });
}

// ==================== EVENTS QUERIES ====================
export async function getAllEvents() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('events').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().events.map((e) => ({ ...e }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(events);
  });
}

export async function upsertEvent(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    title: asString(data.title),
    description: asString(data.description || ''),
    date: asString(data.date),
    time: asString(data.time || ''),
    location: asString(data.location || ''),
    category: asString(data.category || 'Seminar'),
    bannerImage: data.bannerImage ?? '',
    organizer: asString(data.organizer || ''),
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('events').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().events, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(events)
      .values(payload)
      .onConflictDoUpdate({ target: events.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function deleteEventRecord(id: string) {
  const cleanId = asString(id);
  const mongo = await getMongoDb();
  if (mongo) {
    return await mongo.collection('events').deleteOne({ id: cleanId });
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    const before = store.events.length;
    store.events = store.events.filter((e) => e.id !== cleanId);
    return { deletedCount: before - store.events.length };
  }
  return withTransientRetry(async () => {
    return await db.delete(events).where(eq(events.id, cleanId)).returning();
  });
}

// ==================== CHAT MESSAGES QUERIES ====================
export async function getAllChatMessages() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('chat_messages').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().chatMessages.map((m) => ({ ...m }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(chatMessages);
  });
}

export async function upsertChatMessage(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    senderId: asString(data.senderId),
    senderName: asString(data.senderName),
    senderAvatar: data.senderAvatar ?? '',
    senderRole: asString(data.senderRole || 'STUDENT'),
    receiverId: asString(data.receiverId),
    message: asString(data.message),
    timestamp: asString(data.timestamp),
    read: Boolean(data.read),
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('chat_messages')
      .updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().chatMessages, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(chatMessages)
      .values(payload)
      .onConflictDoUpdate({ target: chatMessages.id, set: payload })
      .returning();
    return inserted[0];
  });
}

// ==================== NOTIFICATIONS QUERIES ====================
export async function getAllNotifications() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('notifications').find({}).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return getMemoryStore().notifications.map((n) => ({ ...n }));
  }
  return withTransientRetry(async () => {
    return await db.select().from(notifications);
  });
}

export async function upsertNotification(data: any) {
  const cleanId = asString(data.id);
  const payload = {
    id: cleanId,
    title: asString(data.title),
    message: asString(data.message),
    type: asString(data.type || 'general'),
    timestamp: asString(data.timestamp || 'Just now'),
    read: Boolean(data.read),
    linkTab: data.linkTab ?? null,
    targetRole: data.targetRole ?? null,
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('notifications')
      .updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().notifications, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(notifications)
      .values(payload)
      .onConflictDoUpdate({ target: notifications.id, set: payload })
      .returning();
    return inserted[0];
  });
}

export async function clearAllNotificationsRecord() {
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('notifications').deleteMany({});
    return { cleared: true };
  }
  if (!isSqlConfigured()) {
    getMemoryStore().notifications = [];
    return { cleared: true };
  }
  return withTransientRetry(async () => {
    await db.delete(notifications);
    return { cleared: true };
  });
}

// ==================== SYSTEM LOGS QUERIES ====================
export async function getAllSystemLogs() {
  const mongo = await getMongoDb();
  if (mongo) {
    const docs = await mongo.collection('system_logs').find({}).sort({ timestamp: -1 }).limit(200).toArray();
    return docs.map(stripMongoId);
  }
  if (!isSqlConfigured()) {
    return [...getMemoryStore().systemLogs]
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
      .slice(0, 200);
  }
  return withTransientRetry(async () => {
    return await db.select().from(systemLogs).orderBy(desc(systemLogs.timestamp)).limit(200);
  });
}

export async function insertSystemLog(data: any) {
  const cleanId = asString(data.id || `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  const payload = {
    id: cleanId,
    timestamp: asString(data.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19)),
    user: asString(data.user || 'System'),
    action: asString(data.action),
    details: asString(data.details),
    ipAddress: data.ipAddress ?? '',
    status: asString(data.status || 'SUCCESS'),
  };
  const mongo = await getMongoDb();
  if (mongo) {
    await mongo.collection('system_logs').updateOne({ id: cleanId }, { $set: payload }, { upsert: true });
    return payload;
  }
  if (!isSqlConfigured()) {
    return upsertInMemoryList(getMemoryStore().systemLogs, 'id', payload);
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(systemLogs)
      .values(payload)
      .onConflictDoUpdate({ target: systemLogs.id, set: payload })
      .returning();
    return inserted[0];
  });
}

// ==================== SYSTEM SETTINGS QUERIES ====================
export async function getSystemSettingsRecord() {
  const mongo = await getMongoDb();
  if (mongo) {
    const doc = await mongo.collection('system_settings').findOne({ id: 'current' });
    return doc ? stripMongoId(doc) : null;
  }
  if (!isSqlConfigured()) {
    const s = getMemoryStore().systemSettings;
    return s ? { ...s } : null;
  }
  return withTransientRetry(async () => {
    const rows = await db.select().from(systemSettings).where(eq(systemSettings.id, 'current')).limit(1);
    return rows[0] || null;
  });
}

export async function upsertSystemSettings(data: Partial<typeof systemSettings.$inferInsert>) {
  const cleanData = { ...data };
  delete (cleanData as any).id;
  delete (cleanData as any)._id;

  const mongo = await getMongoDb();
  if (mongo) {
    await mongo
      .collection('system_settings')
      .updateOne({ id: 'current' }, { $set: { id: 'current', ...cleanData } }, { upsert: true });
    const doc = await mongo.collection('system_settings').findOne({ id: 'current' });
    return doc ? stripMongoId(doc) : { id: 'current', ...cleanData };
  }
  if (!isSqlConfigured()) {
    const store = getMemoryStore();
    store.systemSettings = { id: 'current', ...(store.systemSettings || {}), ...cleanData };
    return { ...store.systemSettings };
  }
  return withTransientRetry(async () => {
    const inserted = await db
      .insert(systemSettings)
      .values({ id: 'current', ...cleanData })
      .onConflictDoUpdate({
        target: systemSettings.id,
        set: cleanData,
      })
      .returning();
    return inserted[0];
  });
}

// ==================== ADMIN FULL RESET ====================
export async function resetAllDatabaseData() {
  const mongo = await getMongoDb();
  if (mongo) {
    const collections = [
      'users',
      'teachers',
      'students',
      'departments',
      'subjects',
      'routines',
      'exam_schedules',
      'notices',
      'assignments',
      'assignment_submissions',
      'study_materials',
      'attendance_records',
      'results',
      'fees',
      'leave_requests',
      'events',
      'chat_messages',
      'notifications',
      'system_logs',
      'system_settings',
    ];
    await Promise.all(collections.map((c) => mongo.collection(c).deleteMany({})));
    return { reset: true };
  }

  if (!isSqlConfigured()) {
    global._campusInMemoryStore = createInitialMemoryStore();
    return { reset: true };
  }

  return withTransientRetry(async () => {
    await db.delete(assignmentSubmissions);
    await db.delete(assignments);
    await db.delete(attendanceRecords);
    await db.delete(results);
    await db.delete(fees);
    await db.delete(leaveRequests);
    await db.delete(chatMessages);
    await db.delete(notifications);
    await db.delete(notices);
    await db.delete(events);
    await db.delete(examSchedules);
    await db.delete(routines);
    await db.delete(studyMaterials);
    await db.delete(subjects);
    await db.delete(departments);
    await db.delete(students);
    await db.delete(teachers);
    await db.delete(systemLogs);
    await db.delete(systemSettings);
    await db.delete(users);
    return { reset: true };
  });
}
