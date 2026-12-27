import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { initMongoDb, getMongoDb, getActiveDatabaseType, getMongoNotice } from './db/mongo.js';
import {
    verifyPassword,
    isPasswordHashed,
    sanitizeUser,
    signSessionToken,
    getSessionFromRequest,
    setSessionCookie,
    clearSessionCookie,
    signMobileAuthTicket,
    verifyAndConsumeMobileAuthTicket,
} from './db/auth.js';
import { verifyGoogleIdToken } from './lib/firebase-admin.js';
import {
    listTeacherAllocations,
    getTeacherAllocationById,
    createTeacherAllocation,
    updateTeacherAllocation,
    deleteTeacherAllocationById,
    buildValidatedAllocation,
    normalizeDepartmentCode,
    AllocationValidationError,
    DuplicateAllocationError,
} from './db/teacherAllocations.js';
import {
    AttendanceValidationError,
    validateAndNormalizeAttendanceBatch,
    upsertAttendanceInMongo,
    queryAttendanceFromMongo,
    filterAttendanceRecords,
    summarizeAttendanceByDate,
    isValidIsoDate,
} from './db/attendance.js';
import {
    SGPI_ORIGIN,
    getSgpiPortalPayload,
} from './db/sgpiPortal.js';
import { STATIC_FACULTY_MEMBERS, STATIC_FACULTY_TEACHERS, StaticFacultyEntry } from './staticFaculty.js';
import {
    getAllUsers,
    getUserByUid,
    findUserByLogin,
    findUserByEmailOrIdentifier,
    upsertUser,
    deleteUserRecord,
    getAllTeachers,
    upsertTeacher,
    deleteTeacherRecord,
    getAllStudents,
    upsertStudent,
    deleteStudentRecord,
    getAllDepartments,
    upsertDepartment,
    getAllSubjects,
    upsertSubject,
    deleteSubjectRecord,
    getAllRoutines,
    upsertRoutine,
    deleteRoutineRecord,
    getAllExamSchedules,
    upsertExamSchedule,
    deleteExamScheduleRecord,
    getAllNotices,
    upsertNotice,
    deleteNoticeRecord,
    getAllAssignments,
    upsertAssignment,
    deleteAssignmentRecord,
    getAllSubmissions,
    upsertSubmission,
    getAllStudyMaterials,
    upsertStudyMaterial,
    deleteStudyMaterialRecord,
    getAllAttendance,
    saveAttendanceRecords,
    getAllResults,
    upsertResult,
    deleteResultRecord,
    getAllFees,
    upsertFee,
    deleteFeeRecord,
    getAllLeaveRequests,
    upsertLeaveRequest,
    getAllEvents,
    upsertEvent,
    deleteEventRecord,
    getAllChatMessages,
    upsertChatMessage,
    getAllNotifications,
    upsertNotification,
    clearAllNotificationsRecord,
    getAllSystemLogs,
    insertSystemLog,
    getSystemSettingsRecord,
    upsertSystemSettings,
    resetAllDatabaseData,
} from './db/queries.js';

const STATIC_TEACHER_BY_ID = new Map(STATIC_FACULTY_TEACHERS.map((t) => [t.id, t]));

function normalizeTeacherWithStatic(t: any) {
    if (!t) return t;
    const base = STATIC_TEACHER_BY_ID.get(t.id);
    if (!base) return t;
    const fixedAvatar =
        !t.avatar || t.avatar === '/faculty/ci-2.jpg'
            ? base.avatar
            : t.avatar;
    const fixedDept =
        !t.department || t.department === 'Null'
            ? base.department
            : t.department;
    const rawDeptCode = t.departmentCode && t.departmentCode !== 'Null' ? t.departmentCode : base.departmentCode;
    return {
        ...t,
        avatar: fixedAvatar,
        department: fixedDept,
        departmentCode: rawDeptCode === 'EEE' ? 'ET' : rawDeptCode,
        category: t.category || base.category,
        role: t.role || base.role,
        isDepartmentHead: t.isDepartmentHead ?? base.isDepartmentHead,
        subjectSpecialty: t.subjectSpecialty || base.subjectSpecialty,
        faculty: t.faculty || base.faculty,
        subjects: Array.isArray(t.subjects) && t.subjects.length > 0 ? t.subjects : base.subjects,
        experienceYears: Number(t.experienceYears) > 0 ? Number(t.experienceYears) : base.experienceYears,
        isPrincipal: Boolean(t.isPrincipal || base.isPrincipal),
        isHOD: Boolean(t.isHOD || base.isHOD),
    };
}

let hasSyncedStaticFaculty = false;

export async function syncStaticFacultyToDatabase(force = false): Promise<number> {
    if (hasSyncedStaticFaculty && !force) {
        return 0;
    }

    const existingTeachers = await getAllTeachers();
    const existingById = new Map<string, any>();
    for (const row of existingTeachers || []) {
        existingById.set(row.id, row);
    }

    let syncedCount = 0;

    for (const member of STATIC_FACULTY_MEMBERS as StaticFacultyEntry[]) {
        const base = STATIC_TEACHER_BY_ID.get(member.id);
        const existing = existingById.get(member.id);
        const candidate = {
            ...(base || member),
            id: member.id,
            name: member.name,
            email: member.email,
            phone: member.phone,
            mobilePhone: member.phone,
            department: member.department === 'Null' ? 'Electrical Technology' : member.department,
            departmentCode: member.departmentCode,
            designation: member.designation,
            role: member.role,
            category: member.category,
            faculty:
                member.category === 'NON_TECH'
                    ? 'নন-টেক (Non-Tech)'
                    : member.category === 'TECH'
                        ? 'টেকনিক্যাল (Tech)'
                        : 'প্রশাসন (Admin)',
            isDepartmentHead: member.isDepartmentHead,
            isPrincipal: member.role === 'PRINCIPAL',
            isHOD: member.role === 'HOD' || Boolean(member.isDepartmentHead),
            isAdmin: false,
            subjects: member.subjectSpecialty ? [member.subjectSpecialty] : [],
            experienceYears:
                member.role === 'PRINCIPAL' ? 15 : member.role === 'CI' ? 12 : member.role === 'HOD' ? 10 : 5,
            qualification: member.qualification,
            officeRoom: member.officeRoom,
            officeHours: member.officeHours,
            biography: member.biography,
            avatar: member.avatar,
        };

        if (!existing) {
            await upsertTeacher(candidate as any);
            syncedCount += 1;
            continue;
        }

        const needsRepair =
            existing.department === 'Null' ||
            !existing.department ||
            existing.avatar === '/faculty/ci-2.jpg' ||
            !existing.avatar ||
            !existing.departmentCode ||
            !existing.role ||
            !existing.experienceYears ||
            (candidate.isPrincipal && !existing.isPrincipal) ||
            (candidate.isHOD && !existing.isHOD) ||
            !Array.isArray(existing.subjects) ||
            existing.subjects.length === 0;

        if (needsRepair) {
            await upsertTeacher(normalizeTeacherWithStatic(existing) as any);
            syncedCount += 1;
        }
    }

    hasSyncedStaticFaculty = true;
    if (syncedCount > 0) {
        console.log(`[Faculty Sync] Synced/repaired ${syncedCount} static faculty members.`);
    }
    return syncedCount;
}

interface AuthenticatedRequest extends Request {
    authUser?: any;
    sessionRole?: string;
}

const VALID_ROLES = new Set(['ADMIN', 'PRINCIPAL', 'HOD', 'TEACHER', 'STUDENT']);
const ALLOWED_GOOGLE_ROLES = new Set(['STUDENT', 'TEACHER', 'HOD', 'PRINCIPAL']);
const STAFF_ROLES = new Set(['ADMIN', 'PRINCIPAL', 'HOD', 'TEACHER']);
const LEADERSHIP_ROLES = new Set(['ADMIN', 'PRINCIPAL', 'HOD']);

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

function normalizeDigits(str: string): string {
    return String(str || '').replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

const SEM_LABELS = [
    '1st Semester',
    '2nd Semester',
    '3rd Semester',
    '4th Semester',
    '5th Semester',
    '6th Semester',
    '7th Semester',
    '8th Semester',
];

function normalizeSemesterKey(sem?: string | null): string {
    const clean = normalizeDigits(sem || '').trim().toLowerCase();
    const match = clean.match(/(\d)/);
    if (match) {
        const idx = parseInt(match[1], 10);
        if (idx >= 1 && idx <= 8) return SEM_LABELS[idx - 1];
    }
    return String(sem || '1st Semester').trim();
}

function calcGradeFromMarks(marks: number): { grade: string; gradePoint: number } {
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

function computeGpaFromSubjects(subjectResults: any[]): number {
    if (!Array.isArray(subjectResults) || subjectResults.length === 0) return 0;
    let totalWeight = 0;
    let totalCredits = 0;
    for (const s of subjectResults) {
        const credits = Number(s?.credits) > 0 ? Number(s.credits) : 3;
        const gp =
            typeof s?.gradePoint === 'number' && !Number.isNaN(s.gradePoint)
                ? s.gradePoint
                : calcGradeFromMarks(Number(s?.marksObtained) || 0).gradePoint;
        totalWeight += credits * gp;
        totalCredits += credits;
    }
    return totalCredits > 0 ? Number((totalWeight / totalCredits).toFixed(2)) : 0;
}

function parseGazetteTextServer(rawText: string) {
    const normalized = normalizeDigits(rawText || '');
    const map = new Map<string, { rollNumber: string; gpa: number; status: string; referredSubjects: string[]; rawText: string }>();

    const blockRegex = /\b(\d{5,8})\s*(?:\(([^()]*)\)|\{([^{}]*)\})/g;
    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(normalized)) !== null) {
        const rollNumber = match[1].trim();
        const inner = (match[2] ?? match[3] ?? '').trim();
        if (!inner) continue;
        const gpaMatches = [...inner.matchAll(/(?:gpa\d*\s*:\s*)?([0-4]\.\d{1,2})\b/gi)];
        const hasSubjectRef = /\d{4,6}\s*\([TP,\s]+\)/i.test(inner) || /ref/i.test(inner);
        if (gpaMatches.length > 0 && !hasSubjectRef) {
            const latestGpa = parseFloat(gpaMatches[gpaMatches.length - 1][1]);
            map.set(rollNumber, {
                rollNumber,
                gpa: Number.isFinite(latestGpa) ? Number(latestGpa.toFixed(2)) : 0,
                status: latestGpa > 0 ? 'PASSED' : 'REFERRED',
                referredSubjects: [],
                rawText: match[0],
            });
        } else if (/withheld|w\/h/i.test(inner)) {
            map.set(rollNumber, {
                rollNumber,
                gpa: 0,
                status: 'WITHHELD',
                referredSubjects: [],
                rawText: match[0],
            });
        } else {
            const referredSubjects = inner.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
            map.set(rollNumber, {
                rollNumber,
                gpa: 0,
                status: 'REFERRED',
                referredSubjects,
                rawText: match[0],
            });
        }
    }

    for (const line of normalized.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const csvMatch = trimmed.match(/^(\d{5,8})[\s,;|\t]+([0-4](?:\.\d{1,2})?)\b(.*)$/);
        if (csvMatch && !map.has(csvMatch[1])) {
            const rollNumber = csvMatch[1].trim();
            const gpa = parseFloat(csvMatch[2]);
            const rest = csvMatch[3]?.trim() || '';
            map.set(rollNumber, {
                rollNumber,
                gpa: Number.isFinite(gpa) ? Number(gpa.toFixed(2)) : 0,
                status: gpa > 0 ? 'PASSED' : 'REFERRED',
                referredSubjects: rest && gpa === 0 ? rest.split(/[,;]+/).map((s) => s.trim()).filter(Boolean) : [],
                rawText: trimmed,
            });
        }
    }

    return Array.from(map.values());
}

async function syncStudentMetricsInDb(targetRollsOrIds: Set<string>) {
    if (targetRollsOrIds.size === 0) return;
    const [studentsList, allResults, allAttendance] = await Promise.all([
        getAllStudents(),
        getAllResults(),
        getAllAttendance(),
    ]);

    for (const st of studentsList || []) {
        const cleanRoll = normalizeDigits(st.rollNumber || '').trim().toLowerCase();
        const matchesTarget =
            targetRollsOrIds.has(st.id) ||
            (st.userId && targetRollsOrIds.has(st.userId)) ||
            (cleanRoll && targetRollsOrIds.has(cleanRoll));
        if (!matchesTarget) continue;

        const myResults = (allResults || []).filter(
            (r: any) =>
                r.studentId === st.id ||
                (cleanRoll && normalizeDigits(r.rollNumber || '').trim().toLowerCase() === cleanRoll)
        );
        const validGpas = myResults.filter((r: any) => Number(r.gpa) > 0);
        const nextCgpa =
            validGpas.length > 0
                ? Number((validGpas.reduce((acc: number, r: any) => acc + Number(r.gpa), 0) / validGpas.length).toFixed(2))
                : 0;

        const myAtt = (allAttendance || []).filter(
            (a: any) =>
                a.studentId === st.id ||
                (cleanRoll && normalizeDigits(a.rollNumber || '').trim().toLowerCase() === cleanRoll)
        );
        const nextAttPct =
            myAtt.length > 0
                ? Number(
                    ((myAtt.filter((a: any) => a.status === 'PRESENT' || a.status === 'LATE').length / myAtt.length) * 100).toFixed(1)
                )
                : 0;

        if (nextCgpa !== Number(st.cgpa || 0) || nextAttPct !== Number(st.attendancePercentage || 0)) {
            await upsertStudent({
                ...st,
                cgpa: nextCgpa,
                attendancePercentage: nextAttPct,
            });
        }
    }
}

function getClientIp(req: Request): string {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
    return req.ip || '127.0.0.1';
}

function safeFormatTimestamp(val?: any): string {
    if (val) {
        const parsed = new Date(val);
        if (!Number.isNaN(parsed.getTime())) {
            return parsed.toISOString().replace('T', ' ').substring(0, 19);
        }
    }
    return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

function inferFacultyMetadata(dept?: string, desig?: string, userRole?: string) {
    const d = String(dept || '').toLowerCase();
    const ds = String(desig || '').toLowerCase();
    const roleUpper = String(userRole || 'TEACHER').toUpperCase();

    let departmentCode = 'CST';
    let category = 'TECH';
    let facultyLabel = dept || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি';

    if (roleUpper === 'PRINCIPAL' || roleUpper === 'ADMIN' || d.includes('administration') || d.includes('প্রশাসন')) {
        departmentCode = 'ADMIN';
        category = 'ADMIN';
        facultyLabel = 'প্রশাসন';
    } else if (
        d.includes('নন-টেক') ||
        d.includes('non-tech') ||
        ds.includes('নন-টেক') ||
        ds.includes('non-tech')
    ) {
        departmentCode = 'NON-TECH';
        category = 'NON_TECH';
        facultyLabel = 'নন-টেক';
    } else if (d.includes('computer') || d.includes('কম্পিউটার') || d.includes('cst') || d.includes('cse')) {
        departmentCode = 'CST';
        facultyLabel = 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি';
    } else if (d.includes('electrical') || d.includes('ইলেকট্রিক্যাল')) {
        departmentCode = 'ET';
        facultyLabel = 'ইলেকট্রিক্যাল টেকনোলজি';
    } else if (d.includes('electronics') || d.includes('ইলেকট্রনিক্স') || d.includes('ent')) {
        departmentCode = 'ENT';
        facultyLabel = 'ইলেকট্রনিক্স টেকনোলজি';
    } else if (d.includes('telecommunication') || d.includes('টেলিকমিউনিকেশন') || d.includes('tct')) {
        departmentCode = 'TCT';
        facultyLabel = 'টেলিকমিউনিকেশন টেকনোলজি';
    } else if (d.includes('civil') || d.includes('সিভিল')) {
        departmentCode = 'CIVIL';
        facultyLabel = 'সিভিল টেকনোলজি';
    } else if (d.includes('mechanical') || d.includes('মেকানিক্যাল')) {
        departmentCode = 'MECH';
        facultyLabel = 'মেকানিক্যাল টেকনোলজি';
    }

    return {
        departmentCode,
        category,
        faculty: facultyLabel,
        facultyRole: roleUpper === 'PRINCIPAL' ? 'PRINCIPAL' : roleUpper === 'HOD' ? 'HOD' : 'TEACHER',
    };
}

async function ensureTeacherRecordForUser(
    user: any,
    opts?: {
        existingTeachers?: any[];
        matchedFaculty?: any;
        officeRoom?: string;
        qualification?: string;
        officeHours?: string;
        biography?: string;
        subjects?: string[];
        experienceYears?: number;
    }
) {
    if (!user || (user.role !== 'TEACHER' && user.role !== 'HOD' && user.role !== 'PRINCIPAL')) {
        return null;
    }
    const teachersList = opts?.existingTeachers || (await getAllTeachers());
    const emailLower = String(user.email || '').trim().toLowerCase();
    const matched =
        opts?.matchedFaculty ||
        teachersList.find(
            (t: any) =>
                (t.userId && t.userId === user.uid) ||
                (emailLower && t.email && String(t.email).trim().toLowerCase() === emailLower)
        );

    const isPrincipal = user.role === 'PRINCIPAL' || Boolean(matched?.isPrincipal);
    const isHOD = user.role === 'HOD' || Boolean(matched?.isHOD);
    const resolvedDept =
        user.department ||
        matched?.department ||
        (isPrincipal ? 'প্রশাসন (Administration)' : 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি');
    const resolvedDesig =
        user.designation ||
        matched?.designation ||
        (isPrincipal
            ? 'অধ্যক্ষ ও প্রধান নির্বাহী (Principal)'
            : isHOD
                ? `বিভাগীয় প্রধান (${resolvedDept})`
                : 'Lecturer / শিক্ষক');
    const meta = inferFacultyMetadata(resolvedDept, resolvedDesig, user.role);
    const rolePrefix = isPrincipal ? 'pri' : isHOD ? 'hod' : 'tch';

    return await upsertTeacher({
        ...(matched || {}),
        id: matched?.id || `tch-${rolePrefix}-${Date.now()}`,
        userId: user.uid,
        name: user.name || matched?.name || 'Faculty Member',
        email: user.email || matched?.email || '',
        avatar: user.avatar || matched?.avatar || '',
        designation: resolvedDesig,
        department: resolvedDept,
        departmentCode: matched?.departmentCode && matched.departmentCode !== 'EEE' ? matched.departmentCode : meta.departmentCode,
        category: matched?.category || meta.category,
        role: matched?.role || meta.facultyRole,
        faculty: matched?.faculty || meta.faculty,
        phone: user.phone || matched?.phone || '',
        mobilePhone: user.phone || matched?.mobilePhone || matched?.phone || '',
        officeRoom:
            opts?.officeRoom ??
            matched?.officeRoom ??
            (isPrincipal ? 'অধ্যক্ষ কার্যালয় (কক্ষ ১০১)' : isHOD ? 'বিভাগীয় প্রধানের কক্ষ' : 'শিক্ষক মিলনায়তন'),
        qualification: opts?.qualification ?? matched?.qualification ?? '',
        experienceYears:
            opts?.experienceYears ??
            (Number(matched?.experienceYears) > 0 ? Number(matched.experienceYears) : isPrincipal ? 15 : isHOD ? 8 : 1),
        biography: opts?.biography ?? matched?.biography ?? '',
        officeHours: opts?.officeHours ?? matched?.officeHours ?? '09:00 AM - 04:00 PM',
        subjects:
            Array.isArray(opts?.subjects) && opts.subjects.length > 0
                ? opts.subjects
                : Array.isArray(matched?.subjects)
                    ? matched.subjects
                    : [],
        isPrincipal,
        isHOD,
        isAdmin: Boolean(matched?.isAdmin),
        isSelfRegistered: matched ? Boolean(matched.isSelfRegistered) : true,
        publicDirectory: matched ? matched.publicDirectory !== false && !matched.isSelfRegistered : false,
    });
}

function formatUserForFrontend(u: any, studentsList: any[], teachersList: any[]) {
    const clean = sanitizeUser(u);
    const emailLower = (clean.email || '').toLowerCase();
    const identLower = (clean.identifier || '').toLowerCase();
    const linkedStudent = studentsList.find(
        (s) =>
            s.userId === clean.uid ||
            (emailLower && s.email && s.email.toLowerCase() === emailLower) ||
            (identLower && s.rollNumber && s.rollNumber.toLowerCase() === identLower)
    );
    const linkedTeacher = teachersList.find(
        (t) => t.userId === clean.uid || (emailLower && t.email && t.email.toLowerCase() === emailLower)
    );

    return {
        id: clean.uid,
        name: clean.name,
        email: clean.email,
        role: clean.role,
        identifier: clean.identifier || clean.email,
        department: clean.department || '',
        semester: clean.semester || '',
        designation: clean.designation || '',
        phone: clean.phone || '',
        avatar: clean.avatar || '',
        status: clean.status || 'ACTIVE',
        registeredAt: safeFormatTimestamp(clean.registeredAt),
        studentId: linkedStudent?.id,
        teacherId: linkedTeacher?.id,
        session: linkedStudent?.session || '',
    };
}

function requireSameOriginOrAjax(req: Request, res: Response, next: NextFunction) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

    const xRequestedWith = req.headers['x-requested-with'];
    if (xRequestedWith === 'XMLHttpRequest') return next();

    const origin = req.headers.origin;
    const host = req.headers.host;

    const allowedOrigins = new Set([
        'https://campus-management-flax.vercel.app',
        'https://localhost',
        'http://localhost',
        'capacitor://localhost',
    ]);

    if (origin) {
        if (allowedOrigins.has(origin)) return next();
        if (host) {
            try {
                const originUrl = new URL(origin);
                if (originUrl.host === host) return next();
            } catch {
                // fall through to 403
            }
        }
        return res.status(403).json({ error: 'Forbidden: Invalid request origin header' });
    }

    return next();
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
        const session = getSessionFromRequest(req);
        if (!session) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        const dbUser = await getUserByUid(session.uid, false);
        if (!dbUser) {
            clearSessionCookie(req, res);
            return res.status(401).json({ error: 'Session user no longer exists' });
        }
        if (dbUser.status === 'SUSPENDED') {
            clearSessionCookie(req, res);
            return res.status(403).json({ error: 'Account is suspended' });
        }
        req.authUser = dbUser;
        req.sessionRole = dbUser.role;
        return next();
    } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Authentication check failed' });
    }
}

function requireRole(allowed: Set<string>) {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
        if (!req.sessionRole || !allowed.has(req.sessionRole)) {
            return res.status(403).json({ error: 'Insufficient permissions for this action' });
        }
        return next();
    };
}

async function logAction(req: AuthenticatedRequest, action: string, details: string, userOverride?: string) {
    try {
        const actor = userOverride || (req.authUser ? `${req.authUser.name} (${req.authUser.role})` : 'System');
        await insertSystemLog({
            id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
            user: actor,
            action,
            details,
            ipAddress: getClientIp(req),
            status: 'SUCCESS',
        });
    } catch (err) {
        console.warn('Could not write audit log:', err);
    }
}

const app = express();
app.set('trust proxy', 1);

const ALLOWED_ORIGINS = new Set([
    'https://campus-management-flax.vercel.app',
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost',
    'https://localhost',
]);

app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
    );

    if (req.method === 'OPTIONS') {
        return res.status(204).end();
    }
    next();
});

app.use(async (_req, _res, next) => {
    try {
        await initMongoDb();
        await syncStaticFacultyToDatabase();
        next();
    } catch (err) {
        next(err);
    }
});
app.use('/api', requireSameOriginOrAjax);

// Health / Status check (Public)
app.get('/api/health', (req, res) => {
    const notice = getMongoNotice();
    res.json({
        status: 'ok',
        database: getActiveDatabaseType(),
        ...(notice ? { notice } : {}),
        timestamp: new Date().toISOString(),
    });
});

function isSelfRegisteredTeacherRecord(t: any): boolean {
    if (!t) return true;
    if (STATIC_TEACHER_BY_ID.has(t.id)) return false;
    if (t.isSelfRegistered === true || t.publicDirectory === false) return true;
    return /^tch-(tch|hod|pri)-\d{10,}$/.test(String(t.id || ''));
}

// Public Faculty Directory (Sanitized read-only preview for login page)
app.get('/api/public/directory', async (req, res) => {
    try {
        let [teachersList, settings] = await Promise.all([
            getAllTeachers(),
            getSystemSettingsRecord(),
        ]);

        // If teachers collection is empty, sync static faculty once and fetch again
        if (!Array.isArray(teachersList) || teachersList.length === 0) {
            await syncStaticFacultyToDatabase(true);
            teachersList = await getAllTeachers();
        }

        const resolvedTeachers =
            Array.isArray(teachersList) && teachersList.length > 0
                ? teachersList.map(normalizeTeacherWithStatic).filter((t: any) => !isSelfRegisteredTeacherRecord(t))
                : STATIC_FACULTY_TEACHERS;

        const publicFaculty = resolvedTeachers.map((t: any) => ({
            id: t.id,
            userId: t.userId,
            name: t.name,
            email: t.email,
            avatar: t.avatar,
            designation: t.designation,
            department: t.department,
            departmentCode: t.departmentCode,
            category: t.category,
            role: t.role,
            isDepartmentHead: t.isDepartmentHead,
            subjectSpecialty: t.subjectSpecialty,
            faculty: t.faculty,
            shift: t.shift,
            bcsBatch: t.bcsBatch,
            phone: t.phone,
            mobilePhone: t.mobilePhone,
            officePhone: t.officePhone,
            officeRoom: t.officeRoom,
            qualification: t.qualification,
            experienceYears: t.experienceYears,
            biography: t.biography,
            officeHours: t.officeHours,
            subjects: t.subjects,
            isPrincipal: t.isPrincipal,
            isHOD: t.isHOD,
            isAdmin: t.isAdmin,
            speechText: t.speechText,
        }));

        res.json({
            teachers: publicFaculty,
            staffUsers: [],
            systemSettings: settings || null,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to load public directory' });
    }
});

// ==================== PUBLIC BTEB NOTICE BOARD (Open for Everyone) ====================
type BtebNoticeCategory = 'NOTICE' | 'EXAM' | 'HOLIDAY';

interface CachedBtebNotices {
    fetchedAt: string;
    fetchedMs: number;
    source: string;
    counts: { ALL: number; NOTICE: number; EXAM: number; HOLIDAY: number };
    notices: Array<{
        id: string;
        title: string;
        publishDate: string;
        isoDate: string;
        category: BtebNoticeCategory;
        files: string[];
        sourceUrl: string;
        isNew: boolean;
    }>;
}

const BTEB_NOTICES_BASE = 'https://bteb.gov.bd/pages/notices';
const BTEB_NOTICES_TTL_MS = 2 * 60 * 1000;
let cachedBtebNotices: CachedBtebNotices | null = null;
let btebSyncInFlight: Promise<CachedBtebNotices> | null = null;

async function saveBtebSnapshotToMongo(snapshot: CachedBtebNotices) {
    try {
        const mongo = await getMongoDb();
        if (!mongo) return;
        await mongo.collection('bteb_notices_snapshot').updateOne(
            { key: 'latest' },
            { $set: { key: 'latest', ...snapshot } },
            { upsert: true }
        );
    } catch (err: any) {
        console.warn('[BTEB Auto-Sync] Could not save snapshot to MongoDB:', err?.message || err);
    }
}

async function loadBtebSnapshotFromMongo(): Promise<CachedBtebNotices | null> {
    try {
        const mongo = await getMongoDb();
        if (!mongo) return null;
        const doc: any = await mongo.collection('bteb_notices_snapshot').findOne({ key: 'latest' });
        if (doc && Array.isArray(doc.notices) && doc.notices.length > 0) {
            return {
                source: doc.source || BTEB_NOTICES_BASE,
                fetchedAt: doc.fetchedAt || new Date().toISOString(),
                fetchedMs: Number(doc.fetchedMs) || 0,
                counts: doc.counts || {
                    ALL: doc.notices.length,
                    NOTICE: doc.notices.filter((n: any) => n.category === 'NOTICE').length,
                    EXAM: doc.notices.filter((n: any) => n.category === 'EXAM').length,
                    HOLIDAY: doc.notices.filter((n: any) => n.category === 'HOLIDAY').length,
                },
                notices: doc.notices,
            };
        }
        return null;
    } catch {
        return null;
    }
}

function decodeHtmlEntities(input: string): string {
    return String(input || '')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&nbsp;/gi, ' ')
        .replace(/&#(\d+);/g, (_m, dec) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) ? String.fromCharCode(code) : '';
        })
        .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCharCode(code) : '';
        });
}

function parseBanglaDateToIso(dateStr: string): string {
    const ascii = normalizeDigits(String(dateStr || '').trim());
    const dmy = ascii.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
        const [, dd, mm, yyyy] = dmy;
        return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
    const ymd = ascii.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) {
        const [, yyyy, mm, dd] = ymd;
        return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
    return '';
}

function classifyBtebNotice(title: string, hintCategory?: BtebNoticeCategory): BtebNoticeCategory {
    const t = title.toLowerCase();
    const isPersonalStaffLeave =
        (t.includes('ওমরাহ') ||
            t.includes('হজ্ব') ||
            t.includes('বহিঃবাংলাদেশ') ||
            t.includes('নৈমিত্তিক') ||
            t.includes('অর্জিত ছুটি') ||
            t.includes('কম্পোজিটর') ||
            t.includes('প্রাপ্যতাজনিত') ||
            t.includes('চিকিৎসা ছুটি')) &&
        !t.includes('প্রতিষ্ঠান বন্ধ') &&
        !t.includes('ক্লাস বন্ধ') &&
        !t.includes('বর্ষপঞ্জি');

    if (
        !isPersonalStaffLeave &&
        (hintCategory === 'HOLIDAY' ||
            /ছুটি|বন্ধ থাক|বন্ধ ঘোষণা|বর্ষপঞ্জি|অবকাশ|দিবস|holiday|vacation|closure|academic calendar|বিজয় দিবস|বিজয় দিবস|স্বাধীনতা দিবস|শহিদ বুদ্ধিজীবী|শহীদ দিবস|পবিত্র ঈদ|দুর্গাপূজা|ফাতেহা-ই-ইয়াজদাহম|ফাতেহা-ই-ইয়াজদাহম|শব-ই-|নববর্ষ|মে দিবস|আশুরা/.test(
                t
            ))
    ) {
        return 'HOLIDAY';
    }

    if (
        /পরীক্ষা|ফলাফল|পুনঃনিরীক্ষণ|ফরম ফিলাপ|প্রবেশপত্র|রুটিন|উত্তরপত্র|নিরীক্ষক|সাপ্লিমেন্টারি|স্থগিত|সময়সূচি|সময়সূচি|নিবন্ধন|বৃত্তি পরীক্ষা|exam|examination|result|rescrutiny|re-scrutiny|admit card|form fill|routine|supplementary|revised result|manual result/.test(
            t
        )
    ) {
        return 'EXAM';
    }

    return 'NOTICE';
}

function parseBtebNoticeHtml(html: string, hintCategory?: BtebNoticeCategory) {
    const rows = [...html.matchAll(/<tr class="table-tr">([\s\S]*?)<\/tr>/gi)];
    const items: CachedBtebNotices['notices'] = [];
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    for (const m of rows) {
        const rowHtml = m[1];
        const titleRaw = (rowHtml.match(/data-column="title"[^>]*>([\s\S]*?)<\/td>/i) || [])[1];
        if (!titleRaw) continue;
        const title = decodeHtmlEntities(titleRaw.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
        if (!title || title === 'শিরোনাম') continue;

        const dateRaw = (rowHtml.match(/data-column="publish_date"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || '';
        const publishDate = decodeHtmlEntities(dateRaw.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
        const isoDate = parseBanglaDateToIso(publishDate);

        const files = [...rowHtml.matchAll(/<a[^>]+href="([^"]+)"[^>]*>/gi)]
            .map(a => decodeHtmlEntities(a[1]).trim())
            .filter(u => /^https?:\/\//i.test(u) && /\.(pdf|jpe?g|png|docx?|xlsx?)(\?|$)/i.test(u));
        const uniqueFiles = [...new Set(files)];

        const pageHrefRaw = (rowHtml.match(/href="(\/pages\/notices\/[^"]+)"/i) || [])[1] || '';
        const sourceUrl = pageHrefRaw ? `https://bteb.gov.bd${pageHrefRaw}` : BTEB_NOTICES_BASE;

        const category = classifyBtebNotice(title, hintCategory);
        const parsedTime = isoDate ? Date.parse(isoDate) : NaN;
        const isNew = Number.isFinite(parsedTime) ? parsedTime >= sevenDaysAgo : false;
        const idSeed = (pageHrefRaw || `${isoDate}-${title}`).slice(-36).replace(/[^a-zA-Z0-9_-]/g, '');

        items.push({
            id: `bteb-${idSeed || items.length}`,
            title,
            publishDate,
            isoDate,
            category,
            files: uniqueFiles,
            sourceUrl,
            isNew,
        });
    }
    return items;
}

async function fetchBtebNoticesFresh(): Promise<CachedBtebNotices> {
    const headers = {
        'User-Agent': 'Mozilla/5.0 (compatible; SGPI-CampusPortal/1.0)',
        Accept: 'text/html,application/xhtml+xml',
    };
    const targets: Array<{ url: string; hint?: BtebNoticeCategory }> = [
        { url: `${BTEB_NOTICES_BASE}?page=1` },
        { url: `${BTEB_NOTICES_BASE}?page=2` },
        { url: `${BTEB_NOTICES_BASE}?search=${encodeURIComponent('বর্ষপঞ্জি')}`, hint: 'HOLIDAY' },
        { url: `${BTEB_NOTICES_BASE}?search=${encodeURIComponent('বন্ধ')}`, hint: 'HOLIDAY' },
        { url: `${BTEB_NOTICES_BASE}?search=${encodeURIComponent('ছুটি')}`, hint: 'HOLIDAY' },
        { url: `${BTEB_NOTICES_BASE}?search=${encodeURIComponent('দিবস')}`, hint: 'HOLIDAY' },
        { url: `${BTEB_NOTICES_BASE}?search=${encodeURIComponent('ফরম ফিলাপ')}`, hint: 'EXAM' },
        { url: `${BTEB_NOTICES_BASE}?search=${encodeURIComponent('ফরম পূরণ')}`, hint: 'EXAM' },
    ];

    const results = await Promise.allSettled(
        targets.map(async t => {
            const resp = await fetchWithTimeout(t.url, { headers }, 9000);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const html = await resp.text();
            return parseBtebNoticeHtml(html, t.hint);
        })
    );

    const merged = new Map<string, CachedBtebNotices['notices'][number]>();
    for (const r of results) {
        if (r.status === 'fulfilled') {
            for (const item of r.value) {
                const key = `${item.isoDate}|${item.title.toLowerCase()}`;
                const existing = merged.get(key);
                if (!existing) {
                    merged.set(key, item);
                } else if (item.files.length > existing.files.length) {
                    merged.set(key, item);
                }
            }
        }
    }

    const list = [...merged.values()].sort((a, b) => (b.isoDate || '').localeCompare(a.isoDate || ''));
    if (list.length === 0) {
        throw new Error('Could not fetch live notices from bteb.gov.bd right now.');
    }

    return {
        source: BTEB_NOTICES_BASE,
        fetchedAt: new Date().toISOString(),
        fetchedMs: Date.now(),
        counts: {
            ALL: list.length,
            NOTICE: list.filter(n => n.category === 'NOTICE').length,
            EXAM: list.filter(n => n.category === 'EXAM').length,
            HOLIDAY: list.filter(n => n.category === 'HOLIDAY').length,
        },
        notices: list,
    };
}

async function syncBtebNoticesShared(): Promise<CachedBtebNotices> {
    if (btebSyncInFlight) return btebSyncInFlight;
    btebSyncInFlight = (async () => {
        const fresh = await fetchBtebNoticesFresh();
        cachedBtebNotices = fresh;
        await saveBtebSnapshotToMongo(fresh);
        return fresh;
    })();
    try {
        return await btebSyncInFlight;
    } finally {
        btebSyncInFlight = null;
    }
}

app.get('/api/public/bteb-notices', async (req, res) => {
    try {
        const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
        const isCacheFresh = cachedBtebNotices && Date.now() - cachedBtebNotices.fetchedMs < BTEB_NOTICES_TTL_MS;

        if (!forceRefresh && isCacheFresh && cachedBtebNotices) {
            return res.json({
                source: cachedBtebNotices.source,
                fetchedAt: cachedBtebNotices.fetchedAt,
                stale: false,
                autoSync: true,
                counts: cachedBtebNotices.counts,
                notices: cachedBtebNotices.notices,
            });
        }

        try {
            const fresh = await syncBtebNoticesShared();
            return res.json({
                source: fresh.source,
                fetchedAt: fresh.fetchedAt,
                stale: false,
                autoSync: true,
                counts: fresh.counts,
                notices: fresh.notices,
            });
        } catch (fetchErr: any) {
            if (!cachedBtebNotices) {
                cachedBtebNotices = await loadBtebSnapshotFromMongo();
            }
            if (cachedBtebNotices) {
                return res.json({
                    source: cachedBtebNotices.source,
                    fetchedAt: cachedBtebNotices.fetchedAt,
                    stale: true,
                    autoSync: true,
                    counts: cachedBtebNotices.counts,
                    notices: cachedBtebNotices.notices,
                });
            }
            throw fetchErr;
        }
    } catch (error: any) {
        res.status(502).json({
            error: error?.message || 'Failed to connect to official BTEB notice board (bteb.gov.bd).',
            source: BTEB_NOTICES_BASE,
        });
    }
});

app.get('/api/public/sgpi-portal', async (req, res) => {
    try {
        const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
        const payload = await getSgpiPortalPayload(forceRefresh);
        return res.json(payload);
    } catch (error: any) {
        res.status(502).json({
            error:
                error?.message ||
                'Failed to connect to official Shariatpur Polytechnic website (shariatpur.polytech.gov.bd).',
            source: SGPI_ORIGIN,
        });
    }
});

// ==================== SEO: ROBOTS.TXT & SITEMAP.XML ====================
function resolveSafePublicOrigin(req: express.Request): string {
    const envUrl = String(process.env.APP_URL || '').trim();
    if (envUrl) {
        try {
            const parsed = new URL(envUrl);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                return parsed.origin;
            }
        } catch {
            // Fall back to sanitized request host header
        }
    }
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const rawHost = forwardedHost || String(req.headers.host || '').trim();
    if (!/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
        return '';
    }
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const proto = forwardedProto === 'http' || forwardedProto === 'https'
        ? forwardedProto
        : rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1')
        ? 'http'
        : 'https';
    return `${proto}://${rawHost}`;
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

app.get(['/robots.txt', '/api/robots.txt'], (req, res) => {
    const origin = resolveSafePublicOrigin(req);
    const lines = [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        ...(origin ? ['', `Sitemap: ${origin}/sitemap.xml`] : []),
        '',
    ];
    res.type('text/plain').send(lines.join('\n'));
});

app.get(['/sitemap.xml', '/api/sitemap.xml'], (req, res) => {
    const origin = resolveSafePublicOrigin(req);
    if (!origin) {
        return res.status(400).type('text/plain').send('Unable to determine site origin.');
    }
    const today = new Date().toISOString().slice(0, 10);
    const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        `    <loc>${escapeXml(`${origin}/`)}</loc>`,
        `    <lastmod>${today}</lastmod>`,
        '    <changefreq>daily</changefreq>',
        '    <priority>1.0</priority>',
        '  </url>',
        '</urlset>',
        '',
    ].join('\n');
    res.type('application/xml').send(xml);
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Vercel serverless body fallback
app.use((req, _res, next) => {
    if (typeof req.body === 'string' && req.body.length > 0) {
        try {
            req.body = JSON.parse(req.body);
        } catch { }
    } else if (Buffer.isBuffer(req.body)) {
        try {
            req.body = JSON.parse(req.body.toString('utf8'));
        } catch { }
    }
    next();
});


// ==================== AUTH ROUTES ====================
app.get('/api/auth/me', async (req: AuthenticatedRequest, res) => {
    try {
        const session = getSessionFromRequest(req);
        if (!session) {
            return res.json({ authenticated: false, user: null });
        }
        const dbUser = await getUserByUid(session.uid, false);
        if (!dbUser || dbUser.status === 'SUSPENDED') {
            clearSessionCookie(req, res);
            return res.json({ authenticated: false, user: null });
        }
        let [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
        if (dbUser.role === 'TEACHER' || dbUser.role === 'HOD' || dbUser.role === 'PRINCIPAL') {
            const emailLower = String(dbUser.email || '').toLowerCase();
            const hasLinked = teachersList.some(
                (t: any) => t.userId === dbUser.uid || (emailLower && t.email && String(t.email).toLowerCase() === emailLower)
            );
            if (!hasLinked) {
                await ensureTeacherRecordForUser(dbUser, { existingTeachers: teachersList });
                teachersList = await getAllTeachers();
            }
        }
        return res.json({
            authenticated: true,
            user: formatUserForFrontend(dbUser, studentsList, teachersList),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Session check failed' });
    }
});

app.post('/api/auth/login', async (req: AuthenticatedRequest, res) => {
    try {
        const rawIdent = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
        const rawPass = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
        const selectedRole = typeof req.body?.role === 'string' ? req.body.role.trim().toUpperCase() : undefined;

        if (!rawIdent || !rawPass) {
            return res.status(400).json({ error: 'Identifier and password are required' });
        }

        const normalizedIdent = normalizeDigits(rawIdent);
        const matchedUser = await findUserByLogin(normalizedIdent, selectedRole);

        if (!matchedUser) {
            return res.status(401).json({
                error: 'Invalid credentials',
                code: 'USER_NOT_FOUND',
            });
        }

        if (matchedUser.status === 'SUSPENDED') {
            return res.status(403).json({
                error: 'Account suspended',
                code: 'ACCOUNT_SUSPENDED',
            });
        }

        if (!verifyPassword(rawPass, matchedUser.password)) {
            return res.status(401).json({
                error: 'Invalid password',
                code: 'INVALID_PASSWORD',
            });
        }

        if (!isPasswordHashed(matchedUser.password)) {
            await upsertUser({ uid: matchedUser.uid, password: rawPass });
        }

        if (matchedUser.role === 'TEACHER' || matchedUser.role === 'HOD' || matchedUser.role === 'PRINCIPAL') {
            await ensureTeacherRecordForUser(matchedUser);
        }

        const token = signSessionToken(matchedUser.uid, matchedUser.role);
        setSessionCookie(req, res, token);

        await logAction(req, 'USER_LOGIN', `${matchedUser.role} logged in: ${matchedUser.name}`, `${matchedUser.name} (${matchedUser.role})`);

        const [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.json({
            authenticated: true,
            token,
            user: formatUserForFrontend(matchedUser, studentsList, teachersList),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Login failed' });
    }
});

app.post('/api/auth/register', async (req: AuthenticatedRequest, res) => {
    try {
        const role = typeof req.body?.role === 'string' ? req.body.role.trim().toUpperCase() : '';
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
        const rollNumber = typeof req.body?.rollNumber === 'string' ? normalizeDigits(req.body.rollNumber.trim()) : '';
        const department = typeof req.body?.department === 'string' ? req.body.department.trim() : '';
        const semester = typeof req.body?.semester === 'string' ? req.body.semester.trim() : '';
        const session = typeof req.body?.session === 'string' ? normalizeDigits(req.body.session.trim()) : '';
        const designation = typeof req.body?.designation === 'string' ? req.body.designation.trim() : '';
        const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
        const avatar = typeof req.body?.avatar === 'string' ? req.body.avatar : '';

        if (!VALID_ROLES.has(role)) {
            return res.status(400).json({ error: 'Invalid role selected' });
        }
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Name, email, and password are required' });
        }
        if (password.length < 4) {
            return res.status(400).json({ error: 'Password must be at least 4 characters' });
        }
        if (role === 'STUDENT' && !rollNumber) {
            return res.status(400).json({ error: 'Roll number is required for student registration' });
        }

        const identifier = role === 'STUDENT' ? rollNumber : email;
        const duplicate = await findUserByEmailOrIdentifier(email, identifier);
        if (duplicate) {
            return res.status(409).json({ error: 'An account with this email or roll/ID already exists', code: 'DUPLICATE_USER' });
        }

        const nowTs = Date.now();
        const rolePrefix =
            role === 'STUDENT' ? 'std' : role === 'TEACHER' ? 'tch' : role === 'HOD' ? 'hod' : role === 'PRINCIPAL' ? 'pri' : 'adm';
        const uid = `u-${rolePrefix}-${nowTs}`;

        const resolvedDept =
            department ||
            (role === 'ADMIN'
                ? 'সিস্টেম প্রশাসন (IT & Control)'
                : role === 'PRINCIPAL'
                    ? 'প্রশাসন (Administration)'
                    : 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি');

        const resolvedDesig =
            designation ||
            (role === 'ADMIN'
                ? 'Master System Administrator & Controller'
                : role === 'PRINCIPAL'
                    ? 'অধ্যক্ষ ও প্রধান নির্বাহী (Principal)'
                    : role === 'HOD'
                        ? `বিভাগীয় প্রধান (${resolvedDept})`
                        : role === 'TEACHER'
                            ? 'Lecturer / শিক্ষক'
                            : undefined);

        const savedUser = await upsertUser({
            uid,
            name,
            email,
            password,
            role,
            identifier,
            department: resolvedDept,
            semester: role === 'STUDENT' ? semester || '1st Semester' : undefined,
            designation: resolvedDesig,
            phone,
            avatar,
            status: 'ACTIVE',
        });

        if (role === 'STUDENT') {
            const existingResults = await getAllResults();
            const normRoll = normalizeDigits(identifier).trim().toLowerCase();
            const matchedResults = (existingResults || []).filter(
                (r: any) => normalizeDigits(r.rollNumber || '').trim().toLowerCase() === normRoll
            );
            const validGpas = matchedResults.filter((r: any) => Number(r.gpa) > 0);
            const initialCgpa =
                validGpas.length > 0
                    ? Number((validGpas.reduce((s: number, r: any) => s + Number(r.gpa), 0) / validGpas.length).toFixed(2))
                    : 0;

            const createdStudent = await upsertStudent({
                id: `std-${nowTs}`,
                userId: uid,
                name,
                email,
                avatar,
                rollNumber: identifier,
                registrationNumber: `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`,
                department: resolvedDept,
                semester: semester || '1st Semester',
                section: 'A',
                session: session || '2025-2026',
                cgpa: initialCgpa,
                phone,
                address: '',
                guardianName: '',
                guardianPhone: '',
                bloodGroup: '',
                attendancePercentage: 0,
                pendingFees: 0,
            });

            for (const resRec of matchedResults) {
                if (!resRec.studentId || resRec.studentId.startsWith('roll-') || resRec.studentName === 'Board Candidate') {
                    await upsertResult({
                        ...resRec,
                        studentId: createdStudent.id,
                        studentName: name,
                        department: resRec.department || resolvedDept,
                    });
                }
            }
        } else if (role === 'TEACHER' || role === 'HOD' || role === 'PRINCIPAL') {
            await ensureTeacherRecordForUser(savedUser);
        }

        const token = signSessionToken(savedUser.uid, savedUser.role);
        setSessionCookie(req, res, token);

        await logAction(req, 'USER_REGISTER', `New ${role} registered: ${name} (${identifier})`, `${name} (${role})`);

        const [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.status(201).json({
            authenticated: true,
            token,
            user: formatUserForFrontend(savedUser, studentsList, teachersList),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Registration failed' });
    }
});

const MOBILE_STATE_REGEX = /^[A-Za-z0-9._-]{8,256}$/;
const MOBILE_PKCE_CHALLENGE_REGEX = /^[A-Za-z0-9_-]{43,128}$/;
const MOBILE_PKCE_VERIFIER_REGEX = /^[A-Za-z0-9._~-]{43,128}$/;

async function resolveOrCreateGoogleUser(
    req: AuthenticatedRequest,
    decoded: { uid: string; email?: string; name?: string; picture?: string },
    safeRequestedRole: string
): Promise<{ dbUser?: any; error?: { status: number; message: string } }> {
    const email = (decoded.email || '').toLowerCase();
    if (!email) {
        return { error: { status: 400, message: 'Google account did not return an email address' } };
    }

    const teachersList = await getAllTeachers();
    const matchedFaculty = teachersList.find(
        (t: any) => t.email && String(t.email).trim().toLowerCase() === email
    );

    let dbUser = await findUserByEmailOrIdentifier(email);
    if (!dbUser) {
        let assignedRole = 'STUDENT';
        if (matchedFaculty) {
            assignedRole =
                matchedFaculty.isPrincipal || matchedFaculty.role === 'PRINCIPAL'
                    ? 'PRINCIPAL'
                    : matchedFaculty.isHOD || matchedFaculty.role === 'HOD'
                        ? 'HOD'
                        : 'TEACHER';
        } else if (email.includes('admin')) {
            assignedRole = 'ADMIN';
        } else if (safeRequestedRole) {
            assignedRole = safeRequestedRole;
        } else if (email.includes('teacher')) {
            assignedRole = 'TEACHER';
        }

        const resolvedDept =
            matchedFaculty?.department ||
            (assignedRole === 'PRINCIPAL'
                ? 'প্রশাসন (Administration)'
                : assignedRole === 'ADMIN'
                    ? 'সিস্টেম প্রশাসন (IT & Control)'
                    : 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি');
        const resolvedDesig =
            matchedFaculty?.designation ||
            (assignedRole === 'PRINCIPAL'
                ? 'অধ্যক্ষ ও প্রধান নির্বাহী (Principal)'
                : assignedRole === 'HOD'
                    ? `বিভাগীয় প্রধান (${resolvedDept})`
                    : assignedRole === 'TEACHER'
                        ? 'Lecturer / শিক্ষক'
                        : undefined);

        dbUser = await upsertUser({
            uid: decoded.uid,
            name: decoded.name || matchedFaculty?.name || email.split('@')[0],
            email,
            role: assignedRole,
            identifier: email,
            department: resolvedDept,
            semester: assignedRole === 'STUDENT' ? '1st Semester' : undefined,
            designation: resolvedDesig,
            phone: matchedFaculty?.phone || matchedFaculty?.mobilePhone || '',
            avatar: decoded.picture || matchedFaculty?.avatar || '',
            status: 'ACTIVE',
        });

        if (assignedRole === 'STUDENT') {
            await upsertStudent({
                id: `std-${Date.now()}`,
                userId: dbUser.uid,
                name: dbUser.name,
                email,
                avatar: decoded.picture || '',
                rollNumber: email,
                registrationNumber: `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`,
                department: resolvedDept,
                semester: '1st Semester',
                section: 'A',
                session: '2025-2026',
                cgpa: 0,
                attendancePercentage: 0,
                pendingFees: 0,
            });
        } else if (assignedRole === 'TEACHER' || assignedRole === 'HOD' || assignedRole === 'PRINCIPAL') {
            await ensureTeacherRecordForUser(dbUser, { existingTeachers: teachersList, matchedFaculty });
        }
        await logAction(req, 'GOOGLE_SIGNUP', `Google account registered: ${dbUser.name} (${email})`, `${dbUser.name} (${dbUser.role})`);
    } else {
        if (dbUser.status === 'SUSPENDED') {
            return { error: { status: 403, message: 'Account suspended' } };
        }

        const isPlaceholderGoogleStudent =
            dbUser.role === 'STUDENT' &&
            (!dbUser.identifier || String(dbUser.identifier).toLowerCase() === email);
        if (matchedFaculty && dbUser.role === 'STUDENT') {
            const facultyRole =
                matchedFaculty.isPrincipal || matchedFaculty.role === 'PRINCIPAL'
                    ? 'PRINCIPAL'
                    : matchedFaculty.isHOD || matchedFaculty.role === 'HOD'
                        ? 'HOD'
                        : 'TEACHER';
            dbUser = await upsertUser({
                uid: dbUser.uid,
                role: facultyRole,
                department: matchedFaculty.department || dbUser.department,
                designation: matchedFaculty.designation || dbUser.designation,
                semester: null,
            });
        } else if (
            isPlaceholderGoogleStudent &&
            (safeRequestedRole === 'TEACHER' || safeRequestedRole === 'HOD' || safeRequestedRole === 'PRINCIPAL')
        ) {
            dbUser = await upsertUser({
                uid: dbUser.uid,
                role: safeRequestedRole,
                designation:
                    dbUser.designation ||
                    (safeRequestedRole === 'PRINCIPAL'
                        ? 'অধ্যক্ষ ও প্রধান নির্বাহী (Principal)'
                        : safeRequestedRole === 'HOD'
                            ? `বিভাগীয় প্রধান (${dbUser.department || 'Department'})`
                            : 'Lecturer / শিক্ষক'),
                semester: null,
            });
        }

        if (dbUser.role === 'TEACHER' || dbUser.role === 'HOD' || dbUser.role === 'PRINCIPAL') {
            await ensureTeacherRecordForUser(dbUser, { existingTeachers: teachersList, matchedFaculty });
        }

        await logAction(req, 'GOOGLE_LOGIN', `Google login: ${dbUser.name} (${email})`, `${dbUser.name} (${dbUser.role})`);
    }

    return { dbUser };
}

app.post('/api/auth/google', async (req: AuthenticatedRequest, res) => {
    try {
        const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
        const requestedRoleRaw = typeof req.body?.role === 'string' ? req.body.role.trim().toUpperCase() : '';
        const safeRequestedRole = ALLOWED_GOOGLE_ROLES.has(requestedRoleRaw) ? requestedRoleRaw : '';

        if (!idToken) {
            return res.status(400).json({ error: 'Firebase ID token is required for Google Sign-In' });
        }

        let decoded: { uid: string; email?: string; name?: string; picture?: string };
        try {
            decoded = await verifyGoogleIdToken(idToken);
        } catch (err: any) {
            console.error('[Auth/Google] Token verification failed:', err?.message || err);
            return res.status(401).json({
                error: err?.message
                    ? `Invalid or expired Google sign-in token: ${err.message}`
                    : 'Invalid or expired Google sign-in token',
            });
        }

        const resolved = await resolveOrCreateGoogleUser(req, decoded, safeRequestedRole);
        if (resolved.error || !resolved.dbUser) {
            return res.status(resolved.error?.status || 400).json({ error: resolved.error?.message || 'Google Sign-In failed' });
        }

        const dbUser = resolved.dbUser;
        const token = signSessionToken(dbUser.uid, dbUser.role);
        setSessionCookie(req, res, token);

        const [studentsList, refreshedTeachers] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.json({
            authenticated: true,
            token,
            user: formatUserForFrontend(dbUser, studentsList, refreshedTeachers),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Google Sign-In failed' });
    }
});

// Chrome -> Android APK PKCE handoff: exchange verified Firebase Google ID token for a short-lived single-use ticket
app.post('/api/auth/mobile-google-code', async (req: AuthenticatedRequest, res) => {
    try {
        const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
        const state = typeof req.body?.state === 'string' ? req.body.state.trim() : '';
        const codeChallenge = typeof req.body?.codeChallenge === 'string' ? req.body.codeChallenge.trim() : '';
        const requestedRoleRaw = typeof req.body?.role === 'string' ? req.body.role.trim().toUpperCase() : '';
        const safeRequestedRole = ALLOWED_GOOGLE_ROLES.has(requestedRoleRaw) ? requestedRoleRaw : '';

        if (!idToken) {
            return res.status(400).json({ error: 'Firebase ID token is required' });
        }
        if (!MOBILE_STATE_REGEX.test(state) || !MOBILE_PKCE_CHALLENGE_REGEX.test(codeChallenge)) {
            return res.status(400).json({ error: 'Invalid mobile sign-in request parameters' });
        }

        let decoded: { uid: string; email?: string; name?: string; picture?: string };
        try {
            decoded = await verifyGoogleIdToken(idToken);
        } catch (err: any) {
            console.error('[Auth/MobileGoogleCode] Token verification failed:', err?.message || err);
            return res.status(401).json({
                error: err?.message
                    ? `Invalid or expired Google sign-in token: ${err.message}`
                    : 'Invalid or expired Google sign-in token',
            });
        }

        const resolved = await resolveOrCreateGoogleUser(req, decoded, safeRequestedRole);
        if (resolved.error || !resolved.dbUser) {
            return res.status(resolved.error?.status || 400).json({ error: resolved.error?.message || 'Google Sign-In failed' });
        }

        const code = signMobileAuthTicket({
            uid: resolved.dbUser.uid,
            role: resolved.dbUser.role,
            state,
            codeChallenge,
        });

        return res.json({ code, state });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Could not complete mobile Google Sign-In handoff' });
    }
});

// Android APK -> Server: verify PKCE verifier + state + ticket signature and issue session token
app.post('/api/auth/mobile-google-exchange', async (req: AuthenticatedRequest, res) => {
    try {
        const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
        const state = typeof req.body?.state === 'string' ? req.body.state.trim() : '';
        const codeVerifier = typeof req.body?.codeVerifier === 'string' ? req.body.codeVerifier.trim() : '';

        if (!code || !MOBILE_STATE_REGEX.test(state) || !MOBILE_PKCE_VERIFIER_REGEX.test(codeVerifier)) {
            return res.status(400).json({ error: 'Invalid mobile sign-in exchange payload' });
        }

        const verified = verifyAndConsumeMobileAuthTicket({ code, state, codeVerifier });
        if (!verified) {
            return res.status(401).json({ error: 'Invalid, expired, or already used mobile sign-in code. Please try again.' });
        }

        const dbUser = await getUserByUid(verified.uid);
        if (!dbUser) {
            return res.status(404).json({ error: 'Account not found for this Google sign-in ticket' });
        }
        if (dbUser.status === 'SUSPENDED') {
            return res.status(403).json({ error: 'Account suspended' });
        }

        const token = signSessionToken(dbUser.uid, dbUser.role);
        setSessionCookie(req, res, token);

        const [studentsList, refreshedTeachers] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.json({
            authenticated: true,
            token,
            user: formatUserForFrontend(dbUser, studentsList, refreshedTeachers),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Mobile Google Sign-In exchange failed' });
    }
});

app.post('/api/auth/logout', async (req: AuthenticatedRequest, res) => {
    const session = getSessionFromRequest(req);
    if (session) {
        await logAction(req, 'USER_LOGOUT', `User ${session.uid} logged out`);
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
});

// ==================== BOOTSTRAP (LIVE SHARED DB SNAPSHOT) ====================
app.get('/api/bootstrap', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const [
            usersList,
            teachersList,
            studentsList,
            departmentsList,
            subjectsList,
            routinesList,
            examSchedulesList,
            noticesList,
            assignmentsList,
            submissionsList,
            materialsList,
            attendanceList,
            resultsList,
            feesList,
            leavesList,
            eventsList,
            messagesList,
            notificationsList,
            logsList,
            settingsRecord,
            teacherAssignmentsList,
        ] = await Promise.all([
            getAllUsers(false),
            getAllTeachers(),
            getAllStudents(),
            getAllDepartments(),
            getAllSubjects(),
            getAllRoutines(),
            getAllExamSchedules(),
            getAllNotices(),
            getAllAssignments(),
            getAllSubmissions(),
            getAllStudyMaterials(),
            getAllAttendance(),
            getAllResults(),
            getAllFees(),
            getAllLeaveRequests(),
            getAllEvents(),
            getAllChatMessages(),
            getAllNotifications(),
            getAllSystemLogs(),
            getSystemSettingsRecord(),
            getAllTeacherAssignments(),
        ]);

        const resolvedTeachers =
            Array.isArray(teachersList) && teachersList.length > 0
                ? teachersList.map(normalizeTeacherWithStatic)
                : STATIC_FACULTY_TEACHERS;

        const formattedUsers = usersList.map((u: any) => formatUserForFrontend(u, studentsList, resolvedTeachers));
        const currentUser = formatUserForFrontend(req.authUser, studentsList, resolvedTeachers);

        res.json({
            database: getActiveDatabaseType(),
            currentUser,
            registeredUsers: formattedUsers,
            teachers: resolvedTeachers,
            students: studentsList,
            departments: departmentsList,
            subjects: subjectsList,
            teacherAssignments: teacherAssignmentsList,
            routines: routinesList,
            examSchedules: examSchedulesList,
            notices: noticesList,
            assignments: assignmentsList,
            submissions: submissionsList,
            materials: materialsList,
            attendanceRecords: attendanceList,
            results: resultsList,
            fees: feesList,
            leaveRequests: leavesList,
            events: eventsList,
            messages: messagesList,
            notifications: notificationsList,
            systemLogs: logsList,
            systemSettings: settingsRecord,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to load workspace data' });
    }
});

// ==================== SELF PROFILE UPDATE ====================
app.put('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const uid = req.authUser.uid;
        const role = req.authUser.role;
        const body = req.body || {};

        const updatedUser = await upsertUser({
            uid,
            name: typeof body.name === 'string' ? body.name.trim() : req.authUser.name,
            email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : req.authUser.email,
            phone: typeof body.phone === 'string' ? body.phone.trim() : req.authUser.phone,
            department: typeof body.department === 'string' ? body.department.trim() : req.authUser.department,
            semester: typeof body.semester === 'string' ? body.semester.trim() : req.authUser.semester,
            designation: typeof body.designation === 'string' ? body.designation.trim() : req.authUser.designation,
            identifier: role === 'STUDENT' && typeof body.rollNumber === 'string' ? body.rollNumber.trim() : req.authUser.identifier,
            avatar: typeof body.avatar === 'string' ? body.avatar : req.authUser.avatar,
        });

        if (role === 'STUDENT') {
            const studentsList = await getAllStudents();
            const emailLower = (updatedUser.email || req.authUser.email || '').toLowerCase();
            const identLower = normalizeDigits(updatedUser.identifier || req.authUser.identifier || '').toLowerCase();
            const bodyRollLower = typeof body.rollNumber === 'string' ? normalizeDigits(body.rollNumber).toLowerCase() : '';
            const existingStudent = studentsList.find(
                (s: any) =>
                    s.userId === uid ||
                    (body.id && s.id === body.id) ||
                    (emailLower && String(s.email || '').toLowerCase() === emailLower) ||
                    (identLower && normalizeDigits(s.rollNumber || '').toLowerCase() === identLower) ||
                    (bodyRollLower && normalizeDigits(s.rollNumber || '').toLowerCase() === bodyRollLower)
            );
            const nextSession =
                typeof body.session === 'string' && body.session.trim()
                    ? normalizeDigits(body.session.trim())
                    : existingStudent?.session || '2025-2026';

            if (existingStudent) {
                await upsertStudent({
                    ...existingStudent,
                    userId: existingStudent.userId || uid,
                    name: updatedUser.name,
                    email: updatedUser.email,
                    phone: updatedUser.phone,
                    address: typeof body.address === 'string' ? body.address : existingStudent.address,
                    department: updatedUser.department || existingStudent.department,
                    semester: updatedUser.semester || existingStudent.semester,
                    session: nextSession,
                    rollNumber: typeof body.rollNumber === 'string' ? normalizeDigits(body.rollNumber) : existingStudent.rollNumber,
                    registrationNumber:
                        typeof body.registrationNumber === 'string'
                            ? normalizeDigits(body.registrationNumber.trim())
                            : existingStudent.registrationNumber,
                    avatar: updatedUser.avatar || existingStudent.avatar,
                    guardianName: typeof body.guardianName === 'string' ? body.guardianName : existingStudent.guardianName,
                    guardianPhone: typeof body.guardianPhone === 'string' ? body.guardianPhone : existingStudent.guardianPhone,
                    bloodGroup: typeof body.bloodGroup === 'string' ? body.bloodGroup : existingStudent.bloodGroup,
                });
            } else {
                await upsertStudent({
                    id: `std-${uid}`,
                    userId: uid,
                    name: updatedUser.name,
                    email: updatedUser.email,
                    avatar: updatedUser.avatar || '',
                    rollNumber:
                        typeof body.rollNumber === 'string' && body.rollNumber.trim()
                            ? normalizeDigits(body.rollNumber.trim())
                            : updatedUser.identifier || updatedUser.email,
                    registrationNumber:
                        typeof body.registrationNumber === 'string' ? normalizeDigits(body.registrationNumber.trim()) : '',
                    department: updatedUser.department || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি',
                    semester: updatedUser.semester || '1st Semester',
                    section: 'A',
                    session: nextSession,
                    cgpa: 0,
                    phone: updatedUser.phone || '',
                    address: typeof body.address === 'string' ? body.address : '',
                    guardianName: typeof body.guardianName === 'string' ? body.guardianName : '',
                    guardianPhone: typeof body.guardianPhone === 'string' ? body.guardianPhone : '',
                    bloodGroup: typeof body.bloodGroup === 'string' ? body.bloodGroup : '',
                    attendancePercentage: 0,
                    pendingFees: 0,
                });
            }
        } else if (role === 'TEACHER' || role === 'HOD' || role === 'PRINCIPAL') {
            const teachersList = await getAllTeachers();
            const emailLower = String(updatedUser.email || req.authUser.email || '').toLowerCase();
            const existingTeacher = teachersList.find(
                (t: any) =>
                    t.userId === uid ||
                    (body.id && t.id === body.id) ||
                    (emailLower && t.email && String(t.email).toLowerCase() === emailLower)
            );
            await ensureTeacherRecordForUser(updatedUser, {
                existingTeachers: teachersList,
                matchedFaculty: existingTeacher,
                qualification: typeof body.qualification === 'string' ? body.qualification : existingTeacher?.qualification,
                officeRoom: typeof body.officeRoom === 'string' ? body.officeRoom : existingTeacher?.officeRoom,
                officeHours: typeof body.officeHours === 'string' ? body.officeHours : existingTeacher?.officeHours,
                biography: typeof body.biography === 'string' ? body.biography : existingTeacher?.biography,
            });
        }

        await logAction(req, 'UPDATE_PROFILE', `Updated profile for ${updatedUser.name}`);
        res.json({ success: true, user: updatedUser });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to update profile' });
    }
});

// ==================== USERS MANAGEMENT API ====================
app.get('/api/users', requireAuth, async (req, res) => {
    try {
        const [usersList, studentsList, teachersList] = await Promise.all([
            getAllUsers(false),
            getAllStudents(),
            getAllTeachers(),
        ]);
        res.json(usersList.map((u: any) => formatUserForFrontend(u, studentsList, teachersList)));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch users' });
    }
});

app.post('/api/users', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertUser(req.body);
        await logAction(req, 'UPSERT_USER', `Admin saved user ${saved.email}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save user' });
    }
});

app.patch('/api/users/:uid/role', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const newRole = typeof req.body?.role === 'string' ? req.body.role.trim().toUpperCase() : '';
        if (!VALID_ROLES.has(newRole)) return res.status(400).json({ error: 'Invalid role' });
        const updated = await upsertUser({ uid: req.params.uid, role: newRole });
        await logAction(req, 'ROLE_CHANGE', `Changed role of ${req.params.uid} to ${newRole}`);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to update role' });
    }
});

app.patch('/api/users/:uid/status', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const existing = await getUserByUid(req.params.uid, false);
        if (!existing) return res.status(404).json({ error: 'User not found' });
        const nextStatus = existing.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
        const updated = await upsertUser({ uid: req.params.uid, status: nextStatus });
        await logAction(req, 'STATUS_CHANGE', `Set status of ${req.params.uid} to ${nextStatus}`);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to toggle user status' });
    }
});

app.patch('/api/users/:uid/password', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const newPass = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
        if (newPass.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
        await upsertUser({ uid: req.params.uid, password: newPass });
        await logAction(req, 'PASSWORD_RESET', `Password updated for user ${req.params.uid}`);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to reset password' });
    }
});

app.delete('/api/users/:uid', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const deleted = await deleteUserRecord(req.params.uid);
        await logAction(req, 'DELETE_USER', `Deleted user account ${req.params.uid}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete user' });
    }
});

// ==================== TEACHERS API ====================
app.get('/api/teachers', requireAuth, async (req, res) => {
    try {
        const list = await getAllTeachers();
        res.json((list || []).map(normalizeTeacherWithStatic));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch teachers' });
    }
});

app.post('/api/teachers', requireAuth, requireRole(LEADERSHIP_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const body = req.body || {};
        const assignedRole = body.isPrincipal ? 'PRINCIPAL' : body.isHOD ? 'HOD' : 'TEACHER';
        const meta = inferFacultyMetadata(body.department, body.designation, assignedRole);

        const emailNormalized = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        let existingUser = body.userId ? await getUserByUid(body.userId, false) : null;
        if (!existingUser && emailNormalized) {
            existingUser = await findUserByEmailOrIdentifier(emailNormalized);
        }

        const userUid = existingUser?.uid || body.userId || `u-tch-${Date.now()}`;
        const saved = await upsertTeacher({
            ...body,
            userId: userUid,
            departmentCode: body.departmentCode && body.departmentCode !== 'EEE' ? body.departmentCode : meta.departmentCode,
            category: body.category || meta.category,
            role: body.role || meta.facultyRole,
            faculty: body.faculty || meta.faculty,
        });

        if (body.password || !existingUser) {
            await upsertUser({
                uid: userUid,
                name: saved.name,
                email: saved.email || `${saved.id}@campus.edu`,
                password: typeof body.password === 'string' && body.password.trim() ? body.password.trim() : 'teacher123',
                role: assignedRole,
                identifier: saved.email || saved.id,
                department: saved.department,
                designation: saved.designation,
                phone: saved.phone || saved.mobilePhone,
                avatar: saved.avatar,
                status: 'ACTIVE',
            });
        } else {
            await upsertUser({
                uid: userUid,
                name: saved.name,
                email: saved.email || existingUser.email,
                role: existingUser.role === 'ADMIN' ? 'ADMIN' : assignedRole,
                identifier: saved.email || existingUser.identifier,
                department: saved.department,
                designation: saved.designation,
                phone: saved.phone || saved.mobilePhone,
                avatar: saved.avatar,
            });
        }

        await logAction(req, 'SAVE_TEACHER', `Saved faculty profile ${saved.name}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save teacher' });
    }
});

app.delete('/api/teachers/:id', requireAuth, requireRole(LEADERSHIP_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const deleted = await deleteTeacherRecord(req.params.id);
        await logAction(req, 'DELETE_TEACHER', `Deleted teacher ${req.params.id}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete teacher' });
    }
});

// ==================== STUDENTS API ====================
app.get('/api/students', requireAuth, async (req, res) => {
    try {
        res.json(await getAllStudents());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch students' });
    }
});

app.post('/api/students', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const body = req.body || {};
        const saved = await upsertStudent(body);

        const userUid = saved.userId || `u-std-${Date.now()}`;
        const existingUser = await getUserByUid(userUid, false);

        if (body.password || !existingUser) {
            await upsertUser({
                uid: userUid,
                name: saved.name,
                email: saved.email || `${saved.rollNumber.toLowerCase()}@campus.edu`,
                password: typeof body.password === 'string' && body.password.trim() ? body.password.trim() : 'student',
                role: 'STUDENT',
                identifier: saved.rollNumber,
                department: saved.department,
                semester: saved.semester,
                phone: saved.phone,
                avatar: saved.avatar,
                status: 'ACTIVE',
            });
        } else {
            await upsertUser({
                uid: userUid,
                name: saved.name,
                email: saved.email || existingUser.email,
                identifier: saved.rollNumber,
                department: saved.department,
                semester: saved.semester,
                phone: saved.phone,
                avatar: saved.avatar,
            });
        }

        await logAction(req, 'SAVE_STUDENT', `Saved student ${saved.name} (${saved.rollNumber})`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save student' });
    }
});

app.delete('/api/students/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const deleted = await deleteStudentRecord(req.params.id);
        await logAction(req, 'DELETE_STUDENT', `Deleted student ${req.params.id}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete student' });
    }
});

// ==================== DEPARTMENTS & SUBJECTS API ====================
app.get('/api/departments', requireAuth, async (req, res) => {
    try {
        res.json(await getAllDepartments());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch departments' });
    }
});

app.post('/api/departments', requireAuth, requireRole(LEADERSHIP_ROLES), async (req, res) => {
    try {
        res.json(await upsertDepartment(req.body));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save department' });
    }
});

app.get('/api/subjects', requireAuth, async (req, res) => {
    try {
        res.json(await getAllSubjects());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch subjects' });
    }
});

app.post('/api/subjects', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
    try {
        res.json(await upsertSubject(req.body));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save subject' });
    }
});

app.delete('/api/subjects/:id', requireAuth, requireRole(LEADERSHIP_ROLES), async (req, res) => {
    try {
        res.json({ success: true, deleted: await deleteSubjectRecord(req.params.id) });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete subject' });
    }
});

// ==================== TEACHER CLASS ALLOCATIONS / ASSIGNMENTS API ====================
function normalizeDeptCodeServer(dept?: string | null): string {
    return normalizeDepartmentCode(dept);
}

function extractSemNumberServer(sem?: string | null): string {
    const match = normalizeDigits(sem || '').match(/(\d)/);
    return match ? match[1] : '1';
}

async function getAllTeacherAssignments(): Promise<any[]> {
    return listTeacherAllocations();
}

async function isAssignmentOwnerOrLeader(authUser: any, targetTeacherId?: string, targetTeacherEmail?: string): Promise<boolean> {
    if (!authUser) return false;
    const roleUpper = String(authUser.role || '').toUpperCase();
    if (roleUpper === 'ADMIN' || roleUpper === 'PRINCIPAL' || roleUpper === 'HOD') return true;
    if (roleUpper !== 'TEACHER') return false;

    const userEmail = String(authUser.email || '').trim().toLowerCase();
    const userUid = String(authUser.uid || '').trim();
    const tgtId = String(targetTeacherId || '').trim();
    const tgtEmail = String(targetTeacherEmail || '').trim().toLowerCase();

    if (tgtEmail && userEmail && tgtEmail === userEmail) return true;
    if (tgtId && userUid && tgtId === userUid) return true;

    const allTeachers = await getAllTeachers();
    const matched = allTeachers.find(
        (t: any) =>
            (t.userId && String(t.userId) === userUid) ||
            (t.email && userEmail && String(t.email).trim().toLowerCase() === userEmail)
    );
    if (matched && tgtId && String(matched.id) === tgtId) return true;
    return false;
}

function handleAllocationRouteError(res: Response, error: any, fallbackMessage: string) {
    if (error instanceof AllocationValidationError) {
        return res.status(error.status).json({ error: error.message });
    }
    if (error instanceof DuplicateAllocationError) {
        return res.status(409).json({
            error: error.message,
            existingAllocation: error.existing || undefined,
        });
    }
    return res.status(500).json({ error: error?.message || fallbackMessage });
}

// List allocations (supports department, semester, teacherId, subjectCode, shift, section/group, classType, isConfirmed, search)
app.get('/api/teacher-assignments', requireAuth, async (req, res) => {
    try {
        const filtered = await listTeacherAllocations({
            department: typeof req.query.department === 'string' ? req.query.department : undefined,
            semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
            teacherId: typeof req.query.teacherId === 'string' ? req.query.teacherId : undefined,
            subjectCode: typeof req.query.subjectCode === 'string' ? req.query.subjectCode : undefined,
            shift: typeof req.query.shift === 'string' ? req.query.shift : undefined,
            section: typeof req.query.section === 'string' ? req.query.section : undefined,
            group: typeof req.query.group === 'string' ? req.query.group : undefined,
            classType: typeof req.query.classType === 'string' ? req.query.classType : undefined,
            isConfirmed: typeof req.query.isConfirmed === 'string' ? req.query.isConfirmed : undefined,
            search: typeof req.query.search === 'string' ? req.query.search : undefined,
        });
        return res.json(filtered);
    } catch (error: any) {
        return handleAllocationRouteError(res, error, 'Failed to fetch teacher class allocations');
    }
});

// Get single allocation by ID
app.get('/api/teacher-assignments/:id', requireAuth, async (req, res) => {
    try {
        const id = String(req.params.id || '').trim();
        const allocation = await getTeacherAllocationById(id);
        if (!allocation) {
            return res.status(404).json({ error: 'Teacher class allocation not found.' });
        }
        return res.json(allocation);
    } catch (error: any) {
        return handleAllocationRouteError(res, error, 'Failed to fetch teacher class allocation');
    }
});

// Create a new allocation (rejects duplicates with 409 Conflict)
app.post('/api/teacher-assignments', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const doc = buildValidatedAllocation(req.body, req.authUser);

        const allowed = await isAssignmentOwnerOrLeader(req.authUser, doc.teacherId, doc.teacherEmail);
        if (!allowed) {
            return res.status(403).json({ error: 'Teachers can only create class allocations for themselves.' });
        }

        const saved = await createTeacherAllocation(doc);
        await logAction(
            req,
            'ASSIGN_TEACHER_CLASS',
            `Allocated ${saved.teacherName} to ${saved.departmentCode} ${saved.semester} • ${saved.subjectCode ? `${saved.subjectCode} ` : ''}(${saved.subjectName}) [Shift: ${saved.shift}, Group: ${saved.section}]`
        );
        return res.status(201).json(saved);
    } catch (error: any) {
        return handleAllocationRouteError(res, error, 'Failed to create teacher class allocation');
    }
});

// Update an existing allocation (PUT = full update semantics, PATCH = partial update; both prevent duplicates excluding self)
const handleUpdateTeacherAllocation = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const id = String(req.params.id || '').trim();
        const existing = await getTeacherAllocationById(id);
        if (!existing) {
            return res.status(404).json({ error: 'Teacher class allocation not found.' });
        }

        const canEditExisting = await isAssignmentOwnerOrLeader(req.authUser, existing.teacherId, existing.teacherEmail);
        if (!canEditExisting) {
            return res.status(403).json({ error: 'Not authorized to update this class allocation.' });
        }

        const updatedDoc = buildValidatedAllocation(req.body, req.authUser, existing);

        const canAssignTarget = await isAssignmentOwnerOrLeader(req.authUser, updatedDoc.teacherId, updatedDoc.teacherEmail);
        if (!canAssignTarget) {
            return res.status(403).json({ error: 'Teachers cannot reassign a class allocation to another teacher.' });
        }

        const saved = await updateTeacherAllocation(id, updatedDoc);
        await logAction(
            req,
            'UPDATE_TEACHER_CLASS',
            `Updated allocation ${saved.teacherName} — ${saved.departmentCode} ${saved.semester} • ${saved.subjectCode ? `${saved.subjectCode} ` : ''}(${saved.subjectName}) [Shift: ${saved.shift}, Group: ${saved.section}]`
        );
        return res.json(saved);
    } catch (error: any) {
        return handleAllocationRouteError(res, error, 'Failed to update teacher class allocation');
    }
};

app.put('/api/teacher-assignments/:id', requireAuth, requireRole(STAFF_ROLES), handleUpdateTeacherAllocation);
app.patch('/api/teacher-assignments/:id', requireAuth, requireRole(STAFF_ROLES), handleUpdateTeacherAllocation);

// Toggle confirmation status (kept for existing frontend workflow)
app.patch('/api/teacher-assignments/:id/confirm', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const id = String(req.params.id || '').trim();
        const existing = await getTeacherAllocationById(id);
        if (!existing) {
            return res.status(404).json({ error: 'Teacher class allocation not found.' });
        }

        const allowed = await isAssignmentOwnerOrLeader(req.authUser, existing.teacherId, existing.teacherEmail);
        if (!allowed) {
            return res.status(403).json({ error: 'Not authorized to update this class allocation.' });
        }

        const updated = {
            ...existing,
            isConfirmed: Boolean(req.body?.isConfirmed),
            confirmedBy: req.authUser?.name || existing.confirmedBy,
            confirmedRole: String(req.authUser?.role || existing.confirmedRole || 'TEACHER').toUpperCase(),
            updatedAt: new Date().toISOString(),
        };
        const saved = await updateTeacherAllocation(id, updated);
        return res.json(saved);
    } catch (error: any) {
        return handleAllocationRouteError(res, error, 'Failed to update confirmation status');
    }
});

// Delete an allocation
app.delete('/api/teacher-assignments/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const id = String(req.params.id || '').trim();
        const existing = await getTeacherAllocationById(id);
        if (!existing) {
            return res.status(404).json({ error: 'Teacher class allocation not found.' });
        }

        const allowed = await isAssignmentOwnerOrLeader(req.authUser, existing.teacherId, existing.teacherEmail);
        if (!allowed) {
            return res.status(403).json({ error: 'Not authorized to delete this class allocation.' });
        }

        await deleteTeacherAllocationById(id);
        await logAction(
            req,
            'DELETE_TEACHER_CLASS',
            `Removed class allocation ${existing.teacherName} — ${existing.departmentCode} ${existing.semester} ${existing.subjectCode || existing.subjectName}`
        );
        return res.json({ success: true, id });
    } catch (error: any) {
        return handleAllocationRouteError(res, error, 'Failed to delete teacher class allocation');
    }
});

// ==================== ROUTINES & EXAMS API ====================
app.get('/api/routines', requireAuth, async (req, res) => {
    try {
        res.json(await getAllRoutines());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch routines' });
    }
});

app.post('/api/routines', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertRoutine({
            ...req.body,
            semester: req.body?.semester ? normalizeSemesterKey(req.body.semester) : '1st Semester',
        });
        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: `ক্লাস রুটিন আপডেট: ${saved.subjectCode}`,
            message: `${saved.semester} • ${saved.day} (${saved.timeSlot}) - ${saved.subjectName}`,
            type: 'general',
            timestamp: 'Just now',
            read: false,
            linkTab: 'routine_student',
            targetRole: 'STUDENT',
        });
        await logAction(req, 'ADD_ROUTINE', `Saved routine class: ${saved.subjectName}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save routine' });
    }
});

app.delete('/api/routines/:id', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
    try {
        res.json({ success: true, deleted: await deleteRoutineRecord(req.params.id) });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete routine' });
    }
});

app.get('/api/exam-schedules', requireAuth, async (req, res) => {
    try {
        res.json(await getAllExamSchedules());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch exam schedules' });
    }
});

app.post('/api/exam-schedules', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertExamSchedule({
            ...req.body,
            semester: req.body?.semester ? normalizeSemesterKey(req.body.semester) : '1st Semester',
        });
        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: `পরীক্ষার সময়সূচী: ${saved.subjectCode}`,
            message: `${saved.semester} • ${saved.examDate || saved.date} (${saved.timeSlot}) - ${saved.subjectName}`,
            type: 'notice',
            timestamp: 'Just now',
            read: false,
            linkTab: 'routine_student',
            targetRole: 'STUDENT',
        });
        await logAction(req, 'ADD_EXAM_SCHEDULE', `Saved exam schedule: ${saved.subjectName}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save exam schedule' });
    }
});

app.delete('/api/exam-schedules/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const deleted = await deleteExamScheduleRecord(req.params.id);
        await logAction(req, 'DELETE_EXAM_SCHEDULE', `Deleted exam schedule ${req.params.id}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete exam schedule' });
    }
});

// ==================== NOTICES & EVENTS API ====================
app.get('/api/notices', requireAuth, async (req, res) => {
    try {
        res.json(await getAllNotices());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch notices' });
    }
});

app.post('/api/notices', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertNotice(req.body);
        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: saved.title,
            message: `New notice published by ${saved.publishedBy || req.authUser.name}`,
            type: 'notice',
            timestamp: 'Just now',
            read: false,
            linkTab: 'notices',
            targetRole: saved.targetRole || 'ALL',
        });
        await logAction(req, 'PUBLISH_NOTICE', `Published notice: ${saved.title}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save notice' });
    }
});

app.delete('/api/notices/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const deleted = await deleteNoticeRecord(req.params.id);
        await logAction(req, 'DELETE_NOTICE', `Deleted notice ${req.params.id}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete notice' });
    }
});

app.get('/api/events', requireAuth, async (req, res) => {
    try {
        res.json(await getAllEvents());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch events' });
    }
});

app.post('/api/events', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertEvent(req.body);
        await logAction(req, 'CREATE_EVENT', `Saved event: ${saved.title}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save event' });
    }
});

app.delete('/api/events/:id', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
    try {
        res.json({ success: true, deleted: await deleteEventRecord(req.params.id) });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete event' });
    }
});

// ==================== ASSIGNMENTS & SUBMISSIONS API ====================
app.get('/api/assignments', requireAuth, async (req, res) => {
    try {
        res.json(await getAllAssignments());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch assignments' });
    }
});

app.post('/api/assignments', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertAssignment(req.body);
        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: `New Assignment: ${saved.title}`,
            message: `Due on ${saved.dueDate} for ${saved.subjectName}`,
            type: 'assignment',
            timestamp: 'Just now',
            read: false,
            linkTab: 'assignments_student',
            targetRole: 'STUDENT',
        });
        await logAction(req, 'CREATE_ASSIGNMENT', `Created assignment ${saved.title}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save assignment' });
    }
});

app.delete('/api/assignments/:id', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
    try {
        res.json({ success: true, deleted: await deleteAssignmentRecord(req.params.id) });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete assignment' });
    }
});

app.get('/api/submissions', requireAuth, async (req, res) => {
    try {
        res.json(await getAllSubmissions());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch submissions' });
    }
});

app.post('/api/submissions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertSubmission(req.body);
        await logAction(req, 'SUBMIT_ASSIGNMENT', `Submitted assignment ${saved.assignmentId} by ${saved.studentName}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to submit assignment' });
    }
});

app.patch('/api/submissions/:id/grade', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const list = await getAllSubmissions();
        const target = list.find((s: any) => s.id === req.params.id);
        if (!target) return res.status(404).json({ error: 'Submission not found' });
        const updated = await upsertSubmission({
            ...target,
            marksObtained: Number(req.body?.marksObtained) || 0,
            teacherFeedback: typeof req.body?.teacherFeedback === 'string' ? req.body.teacherFeedback : '',
            status: 'GRADED',
        });
        await logAction(req, 'GRADE_SUBMISSION', `Graded submission ${req.params.id}`);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to grade submission' });
    }
});

// ==================== STUDY MATERIALS API ====================
app.get('/api/materials', requireAuth, async (req, res) => {
    try {
        res.json(await getAllStudyMaterials());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch materials' });
    }
});

app.post('/api/materials', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertStudyMaterial(req.body);
        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: `নতুন স্টাডি ম্যাটেরিয়াল: ${saved.title}`,
            message: `${saved.subjectCode} • ${saved.category || 'Study Material'} আপলোড করা হয়েছে`,
            type: 'general',
            timestamp: 'Just now',
            read: false,
            linkTab: 'materials_student',
            targetRole: 'ALL',
        });
        await logAction(req, 'CREATE_MATERIAL', `Uploaded study material: ${saved.title}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save material' });
    }
});

app.delete('/api/materials/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const deleted = await deleteStudyMaterialRecord(req.params.id);
        await logAction(req, 'DELETE_MATERIAL', `Deleted material ${req.params.id}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete material' });
    }
});

// ==================== ATTENDANCE API ====================
function parseAttendanceQueryParams(query: Record<string, any>) {
    return {
        department: typeof query.department === 'string' ? query.department.trim() : '',
        semester: typeof query.semester === 'string' ? query.semester.trim() : '',
        subjectCode: typeof query.subjectCode === 'string' ? query.subjectCode.trim() : '',
        subjectName: typeof query.subjectName === 'string' ? query.subjectName.trim() : '',
        subjectKey: typeof query.subjectKey === 'string' ? query.subjectKey.trim() : '',
        section: typeof query.section === 'string' ? query.section.trim() : '',
        date: typeof query.date === 'string' ? query.date.trim() : '',
        fromDate: typeof query.fromDate === 'string' ? query.fromDate.trim() : '',
        toDate: typeof query.toDate === 'string' ? query.toDate.trim() : '',
        teacherId: typeof query.teacherId === 'string' ? query.teacherId.trim() : '',
        allocationId: typeof query.allocationId === 'string' ? query.allocationId.trim() : '',
    };
}

app.get('/api/attendance', requireAuth, async (req, res) => {
    try {
        const filters = parseAttendanceQueryParams(req.query as Record<string, any>);
        if (filters.date && !isValidIsoDate(filters.date)) {
            return res.status(400).json({ error: 'Invalid date filter. Use YYYY-MM-DD format.' });
        }
        if (filters.fromDate && !isValidIsoDate(filters.fromDate)) {
            return res.status(400).json({ error: 'Invalid fromDate filter. Use YYYY-MM-DD format.' });
        }
        if (filters.toDate && !isValidIsoDate(filters.toDate)) {
            return res.status(400).json({ error: 'Invalid toDate filter. Use YYYY-MM-DD format.' });
        }

        const mongoResult = await queryAttendanceFromMongo(filters);
        if (mongoResult !== null) {
            return res.json(mongoResult);
        }

        const list = await getAllAttendance();
        return res.json(filterAttendanceRecords(list, filters));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch attendance' });
    }
});

app.get('/api/attendance/dates', requireAuth, async (req, res) => {
    try {
        const filters = parseAttendanceQueryParams(req.query as Record<string, any>);
        const mongoResult = await queryAttendanceFromMongo(filters);
        const list = mongoResult !== null ? mongoResult : filterAttendanceRecords(await getAllAttendance(), filters);
        return res.json(summarizeAttendanceByDate(list));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch saved attendance dates' });
    }
});

const handleSaveAttendance = async (req: AuthenticatedRequest, res: any) => {
    try {
        const normalized = validateAndNormalizeAttendanceBatch(req.body, {
            uid: req.authUser?.uid,
            name: req.authUser?.name,
            role: req.authUser?.role,
        });

        const mongoOutcome = await upsertAttendanceInMongo(normalized);
        let saved: any[];
        let createdCount = 0;
        let updatedCount = 0;

        if (mongoOutcome) {
            saved = mongoOutcome.records;
            createdCount = mongoOutcome.createdCount;
            updatedCount = mongoOutcome.updatedCount;
        } else {
            const existingAll = await getAllAttendance();
            const existingKeySet = new Set(
                existingAll.map((r: any) => String(r.attendanceKey || r.id || ''))
            );
            for (const rec of normalized) {
                if (existingKeySet.has(rec.attendanceKey) || existingKeySet.has(rec.id)) {
                    updatedCount += 1;
                } else {
                    createdCount += 1;
                }
            }
            saved = await saveAttendanceRecords(normalized);
        }

        const affected = new Set<string>();
        for (const r of saved) {
            if (r.studentId) affected.add(r.studentId);
            if (r.rollNumber) affected.add(normalizeDigits(r.rollNumber).trim().toLowerCase());
        }
        await syncStudentMetricsInDb(affected);

        if (saved.length > 0 && createdCount > 0) {
            const sample = saved[0];
            const subDisplay = sample.subjectCode
                ? sample.subjectName && sample.subjectName !== sample.subjectCode
                    ? `${sample.subjectCode} (${sample.subjectName})`
                    : sample.subjectCode
                : sample.subjectName;
            const classLabel = [sample.departmentCode || sample.department, sample.semester, subDisplay]
                .filter(Boolean)
                .join(' • ');
            const teacherNote = sample.markedByTeacherName ? ` — শিক্ষক: ${sample.markedByTeacherName}` : '';
            await upsertNotification({
                id: `notif-${Date.now()}`,
                title: `হাজিরা আপডেট: ${sample.subjectCode || sample.subjectName} (${sample.date})`,
                message: `${classLabel} ক্লাসের ${sample.date} তারিখের উপস্থিতি (${saved.length} জন) সংরক্ষণ করা হয়েছে${teacherNote}।`,
                type: 'attendance',
                timestamp: 'Just now',
                read: false,
                linkTab: 'attendance_student',
                targetRole: 'STUDENT',
            });
        }

        const sample = saved[0];
        await logAction(
            req,
            updatedCount > 0 && createdCount === 0 ? 'UPDATE_ATTENDANCE' : 'MARK_ATTENDANCE',
            `${updatedCount > 0 && createdCount === 0 ? 'Updated' : 'Saved'} attendance for ${saved.length} students (${sample?.departmentCode || 'ALL'} ${sample?.semester || ''} ${sample?.subjectCode || sample?.subjectName || ''} on ${sample?.date || ''}; ${createdCount} created, ${updatedCount} updated)`
        );

        res.json({
            records: saved,
            total: saved.length,
            createdCount,
            updatedCount,
            date: sample?.date || '',
            departmentCode: sample?.departmentCode || '',
            semester: sample?.semester || '',
            subjectCode: sample?.subjectCode || '',
            subjectName: sample?.subjectName || '',
        });
    } catch (error: any) {
        if (error instanceof AttendanceValidationError) {
            return res.status(error.status).json({ error: error.message });
        }
        res.status(500).json({ error: error.message || 'Failed to save attendance' });
    }
};

app.post('/api/attendance', requireAuth, requireRole(STAFF_ROLES), handleSaveAttendance);
app.put('/api/attendance', requireAuth, requireRole(STAFF_ROLES), handleSaveAttendance);

// ==================== RESULTS & BOARD RESULTS API ====================
app.get('/api/results', requireAuth, async (req, res) => {
    try {
        res.json(await getAllResults());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch results' });
    }
});

app.get('/api/results/by-roll/:rollNumber', requireAuth, async (req, res) => {
    try {
        const normRoll = normalizeDigits(req.params.rollNumber || '').trim().toLowerCase();
        const all = await getAllResults();
        const matched = (all || []).filter(
            (r: any) => normalizeDigits(r.rollNumber || '').trim().toLowerCase() === normRoll
        );
        res.json(matched);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to lookup results by roll number' });
    }
});

app.post('/api/results', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const body = req.body || {};
        const normRoll = normalizeDigits(body.rollNumber || '').trim();
        const normSemester = normalizeSemesterKey(body.semester);
        const semDigits = (normSemester.match(/\d/) || ['1'])[0];
        const studentKey = normRoll ? normRoll.toLowerCase() : String(body.studentId || Date.now());
        const resultId = body.id || `res_${studentKey}_sem${semDigits}`;

        const allExisting = await getAllResults();
        const existing = allExisting.find(
            (r: any) =>
                r.id === resultId ||
                (normRoll &&
                    normalizeDigits(r.rollNumber || '').trim().toLowerCase() === normRoll.toLowerCase() &&
                    normalizeSemesterKey(r.semester) === normSemester)
        );

        const incomingSubjects = Array.isArray(body.subjectResults) ? body.subjectResults : [];
        const mergedMap = new Map<string, any>();
        if (body.replaceSubjects !== true && existing && Array.isArray(existing.subjectResults)) {
            for (const prevSub of existing.subjectResults) {
                if (prevSub?.subjectCode) mergedMap.set(String(prevSub.subjectCode).trim().toUpperCase(), prevSub);
            }
        }
        for (const nextSub of incomingSubjects) {
            const code = String(nextSub?.subjectCode || '').trim().toUpperCase();
            if (!code) continue;
            const marks = Number(nextSub.marksObtained ?? 0);
            const calc = calcGradeFromMarks(marks);
            mergedMap.set(code, {
                subjectCode: code,
                subjectName: nextSub.subjectName || code,
                credits: Number(nextSub.credits) || 3,
                marksObtained: marks,
                grade: nextSub.grade || calc.grade,
                gradePoint:
                    typeof nextSub.gradePoint === 'number' && !Number.isNaN(nextSub.gradePoint)
                        ? Number(nextSub.gradePoint)
                        : calc.gradePoint,
            });
        }

        const finalSubjectResults = Array.from(mergedMap.values());
        const computedGpa =
            typeof body.gpa === 'number' && body.gpa > 0 && finalSubjectResults.length === 0
                ? Number(body.gpa.toFixed(2))
                : finalSubjectResults.length > 0
                    ? computeGpaFromSubjects(finalSubjectResults)
                    : Number(body.gpa || existing?.gpa || 0);

        const saved = await upsertResult({
            id: existing?.id || resultId,
            studentId: body.studentId || existing?.studentId || `roll-${normRoll || Date.now()}`,
            studentName: body.studentName || existing?.studentName || 'Student',
            rollNumber: normRoll || existing?.rollNumber || '',
            department: body.department || existing?.department || '',
            semester: normSemester,
            subjectResults: finalSubjectResults,
            gpa: computedGpa,
            publishedDate: body.publishedDate || new Date().toISOString().split('T')[0],
        });

        const affected = new Set<string>();
        if (saved.studentId) affected.add(saved.studentId);
        if (saved.rollNumber) affected.add(normalizeDigits(saved.rollNumber).trim().toLowerCase());
        await syncStudentMetricsInDb(affected);

        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: `ফলাফল প্রকাশিত: ${saved.semester}`,
            message: `রোল ${saved.rollNumber} (${saved.studentName}) — জিপিএ: ${Number(saved.gpa || 0).toFixed(2)}`,
            type: 'result',
            timestamp: 'Just now',
            read: false,
            linkTab: 'results_student',
            targetRole: 'STUDENT',
        });

        await logAction(req, 'PUBLISH_RESULT', `Published result for ${saved.studentName} (${saved.rollNumber}) - ${saved.semester}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save result' });
    }
});

app.delete('/api/results/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const allResults = await getAllResults();
        const target = allResults.find((r: any) => r.id === req.params.id);
        const deleted = await deleteResultRecord(req.params.id);
        if (target) {
            const affected = new Set<string>();
            if (target.studentId) affected.add(target.studentId);
            if (target.rollNumber) affected.add(normalizeDigits(target.rollNumber).trim().toLowerCase());
            await syncStudentMetricsInDb(affected);
        }
        await logAction(req, 'DELETE_RESULT', `Deleted result ${req.params.id}`);
        res.json({ success: true, deleted });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete result' });
    }
});

// ==================== EXAM ASSESSMENTS (MIDTERM / CLASS TEST / QUIZ / SUBJECT BREAKDOWN) ====================
let memoryAssessments: any[] = [];

async function getAllAssessments(): Promise<any[]> {
    try {
        const mongo = await getMongoDb();
        if (mongo) {
            const docs = await mongo
                .collection('exam_assessments')
                .find({})
                .sort({ updatedAt: -1 })
                .toArray();
            return docs.map(({ _id: _ignored, ...rest }: any) => rest);
        }
    } catch (err: any) {
        console.warn('[Assessments] Mongo read fallback to memory:', err?.message || err);
    }
    return [...memoryAssessments].sort((a, b) =>
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
}

async function upsertAssessmentDocs(docs: any[]): Promise<any[]> {
    if (!docs.length) return [];
    try {
        const mongo = await getMongoDb();
        if (mongo) {
            const ops = docs.map((d) => ({
                updateOne: {
                    filter: { id: d.id },
                    update: { $set: d },
                    upsert: true,
                },
            }));
            await mongo.collection('exam_assessments').bulkWrite(ops);
            return docs;
        }
    } catch (err: any) {
        console.warn('[Assessments] Mongo write fallback to memory:', err?.message || err);
    }
    for (const d of docs) {
        const idx = memoryAssessments.findIndex((x) => x.id === d.id);
        if (idx >= 0) memoryAssessments[idx] = { ...memoryAssessments[idx], ...d };
        else memoryAssessments.unshift(d);
    }
    return docs;
}

app.get('/api/assessments', requireAuth, async (req, res) => {
    try {
        const list = await getAllAssessments();
        const examType = typeof req.query.examType === 'string' ? req.query.examType.toUpperCase().trim() : '';
        const roll = typeof req.query.rollNumber === 'string' ? normalizeDigits(req.query.rollNumber).trim().toLowerCase() : '';
        const filtered = list.filter((a: any) => {
            if (examType && examType !== 'ALL' && String(a.examType || '').toUpperCase() !== examType) return false;
            if (roll && normalizeDigits(a.rollNumber || '').trim().toLowerCase() !== roll) return false;
            return true;
        });
        res.json(filtered);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch assessments' });
    }
});

app.post('/api/assessments/bulk', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const body = req.body || {};
        const validTypes = new Set(['MIDTERM', 'CLASS_TEST', 'QUIZ', 'SUBJECT_FINAL']);
        const examType = validTypes.has(String(body.examType || '').toUpperCase())
            ? String(body.examType).toUpperCase()
            : 'MIDTERM';
        const title = String(body.title || examType).trim();
        const department = String(body.department || '').trim();
        const semester = normalizeSemesterKey(body.semester || '1st Semester');
        const subjectCode = String(body.subjectCode || '').trim().toUpperCase();
        const subjectName = String(body.subjectName || subjectCode || 'Subject').trim();
        const credits = Number(body.credits) || 3;
        const maxMarks = Math.max(1, Number(body.maxMarks) || (examType === 'SUBJECT_FINAL' ? 100 : 20));
        const date = String(body.date || new Date().toISOString().split('T')[0]).trim();
        const isPublished = Boolean(body.isPublished);
        const syncToFinal = Boolean(body.syncToFinal);
        const entries = Array.isArray(body.entries) ? body.entries : [];

        if (!subjectCode) {
            return res.status(400).json({ error: 'Subject code is required.' });
        }
        if (entries.length === 0) {
            return res.status(400).json({ error: 'At least one student mark entry is required.' });
        }

        const nowIso = new Date().toISOString();
        const titleSlug = title.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'exam';
        const semDigits = (semester.match(/\d/) || ['1'])[0];
        const docs: any[] = [];
        const affectedStudents = new Set<string>();

        for (const entry of entries) {
            const normRoll = normalizeDigits(entry?.rollNumber || '').trim();
            const studentId = String(entry?.studentId || `roll-${normRoll || Date.now()}`);
            const studentName = String(entry?.studentName || `Roll ${normRoll}`).trim();
            const rawMarks = Number(entry?.marksObtained ?? 0);
            const boundedMarks = Number.isFinite(rawMarks) ? Math.max(0, Math.min(maxMarks, rawMarks)) : 0;
            const pct = maxMarks > 0 ? (boundedMarks / maxMarks) * 100 : 0;
            const calc = calcGradeFromMarks(pct);
            const stuKey = (normRoll || studentId).toLowerCase().replace(/[^a-z0-9_-]/g, '');
            const docId = entry?.id || `asm_${examType.toLowerCase()}_s${semDigits}_${subjectCode.toLowerCase()}_${titleSlug}_${stuKey}`;

            docs.push({
                id: docId,
                examType,
                title,
                department,
                semester,
                subjectCode,
                subjectName,
                credits,
                maxMarks,
                date,
                studentId,
                studentName,
                rollNumber: normRoll,
                marksObtained: Number(boundedMarks.toFixed(2)),
                midtermMarks: entry?.midtermMarks !== undefined && entry?.midtermMarks !== '' ? Number(entry.midtermMarks) : undefined,
                ctMarks: entry?.ctMarks !== undefined && entry?.ctMarks !== '' ? Number(entry.ctMarks) : undefined,
                quizMarks: entry?.quizMarks !== undefined && entry?.quizMarks !== '' ? Number(entry.quizMarks) : undefined,
                theoryFinalMarks: entry?.theoryFinalMarks !== undefined && entry?.theoryFinalMarks !== '' ? Number(entry.theoryFinalMarks) : undefined,
                practicalMarks: entry?.practicalMarks !== undefined && entry?.practicalMarks !== '' ? Number(entry.practicalMarks) : undefined,
                grade: calc.grade,
                gradePoint: calc.gradePoint,
                remarks: typeof entry?.remarks === 'string' ? entry.remarks.trim() : '',
                isPublished,
                publishedBy: req.authUser?.name || req.authUser?.role || 'Faculty',
                updatedAt: nowIso,
            });

            if (syncToFinal && examType === 'SUBJECT_FINAL') {
                const resId = `res_${(normRoll || studentId).toLowerCase()}_sem${semDigits}`;
                const allExisting = await getAllResults();
                const existing = allExisting.find(
                    (r: any) =>
                        r.id === resId ||
                        (normRoll &&
                            normalizeDigits(r.rollNumber || '').trim().toLowerCase() === normRoll.toLowerCase() &&
                            normalizeSemesterKey(r.semester) === semester)
                );
                const mergedMap = new Map<string, any>();
                if (existing && Array.isArray(existing.subjectResults)) {
                    for (const prev of existing.subjectResults) {
                        if (prev?.subjectCode) mergedMap.set(String(prev.subjectCode).trim().toUpperCase(), prev);
                    }
                }
                mergedMap.set(subjectCode, {
                    subjectCode,
                    subjectName,
                    credits,
                    marksObtained: Number(pct.toFixed(2)),
                    grade: calc.grade,
                    gradePoint: calc.gradePoint,
                });
                const finalSubs = Array.from(mergedMap.values());
                await upsertResult({
                    id: existing?.id || resId,
                    studentId,
                    studentName,
                    rollNumber: normRoll || existing?.rollNumber || '',
                    department: department || existing?.department || '',
                    semester,
                    subjectResults: finalSubs,
                    gpa: computeGpaFromSubjects(finalSubs),
                    publishedDate: date,
                });
                if (studentId) affectedStudents.add(studentId);
                if (normRoll) affectedStudents.add(normRoll.toLowerCase());
            }
        }

        await upsertAssessmentDocs(docs);
        if (affectedStudents.size > 0) {
            await syncStudentMetricsInDb(affectedStudents);
        }

        if (isPublished) {
            await upsertNotification({
                id: `notif-asm-${Date.now()}`,
                title: `${title} (${semester}) ফলাফল প্রকাশিত`,
                message: `${subjectCode} — ${subjectName} (${docs.length} জন শিক্ষার্থীর নম্বর আপডেট হয়েছে)`,
                type: 'result',
                timestamp: 'Just now',
                read: false,
                linkTab: 'results_student',
                targetRole: 'STUDENT',
            });
        }

        await logAction(req, 'SAVE_ASSESSMENTS', `Saved ${docs.length} ${examType} marks for ${subjectCode} (${semester})`);
        res.json({ savedCount: docs.length, records: docs });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save assessment marks' });
    }
});

app.patch('/api/assessments/:id/publish', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const id = req.params.id;
        const nextPublished = Boolean(req.body?.isPublished);
        const list = await getAllAssessments();
        const target = list.find((a: any) => a.id === id);
        if (!target) {
            return res.status(404).json({ error: 'Assessment record not found' });
        }
        const updated = { ...target, isPublished: nextPublished, updatedAt: new Date().toISOString() };
        await upsertAssessmentDocs([updated]);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to update publish status' });
    }
});

app.patch('/api/assessments/batch-publish', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
        const nextPublished = Boolean(req.body?.isPublished);
        if (!ids.length) return res.status(400).json({ error: 'No assessment IDs provided' });
        const idSet = new Set(ids);
        const list = await getAllAssessments();
        const targets = list.filter((a: any) => idSet.has(a.id));
        if (!targets.length) return res.status(404).json({ error: 'Matching assessments not found' });
        const nowIso = new Date().toISOString();
        const updatedDocs = targets.map((t: any) => ({ ...t, isPublished: nextPublished, updatedAt: nowIso }));
        await upsertAssessmentDocs(updatedDocs);

        if (nextPublished) {
            const sample = updatedDocs[0];
            await upsertNotification({
                id: `notif-asm-pub-${Date.now()}`,
                title: `${sample.title} (${sample.semester}) ফলাফল প্রকাশিত`,
                message: `${sample.subjectCode} — ${sample.subjectName} (${updatedDocs.length} জন শিক্ষার্থীর ফলাফল এখন অনলাইনে দেখা যাচ্ছে)`,
                type: 'result',
                timestamp: 'Just now',
                read: false,
                linkTab: 'results_student',
                targetRole: 'STUDENT',
            });
        }
        res.json({ updatedCount: updatedDocs.length, isPublished: nextPublished });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to update batch publish status' });
    }
});

app.delete('/api/assessments/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const id = req.params.id;
        const mongo = await getMongoDb();
        if (mongo) {
            await mongo.collection('exam_assessments').deleteOne({ id });
        }
        memoryAssessments = memoryAssessments.filter((x) => x.id !== id);
        await logAction(req, 'DELETE_ASSESSMENT', `Deleted assessment ${id}`);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete assessment' });
    }
});

// ==================== PUBLIC ONLINE RESULT CHECKING (No Login Required) ====================
app.get('/api/public/online-results', async (req, res) => {
    try {
        const rawRoll = String(req.query.roll || '').trim();
        const normRoll = normalizeDigits(rawRoll).toLowerCase();
        const semFilter = String(req.query.semester || 'ALL').trim();
        const examTypeFilter = String(req.query.examType || 'ALL').toUpperCase().trim();

        if (!normRoll) {
            return res.status(400).json({ error: 'Please enter a Roll Number to check results.' });
        }

        const [allResults, allAssessments] = await Promise.all([getAllResults(), getAllAssessments()]);

        const finalResults = (allResults || [])
            .filter((r: any) => normalizeDigits(r.rollNumber || '').trim().toLowerCase() === normRoll)
            .filter((r: any) => semFilter === 'ALL' || normalizeSemesterKey(r.semester) === normalizeSemesterKey(semFilter))
            .map((r: any) => {
                const cohort = (allResults || []).filter(
                    (o: any) =>
                        normalizeSemesterKey(o.semester) === normalizeSemesterKey(r.semester) &&
                        String(o.department || '').trim().toLowerCase() === String(r.department || '').trim().toLowerCase()
                );
                const sortedCohort = [...cohort].sort((a: any, b: any) => {
                    const gpaDiff = Number(b.gpa || 0) - Number(a.gpa || 0);
                    if (gpaDiff !== 0) return gpaDiff;
                    const totalA = (a.subjectResults || []).reduce((s: number, x: any) => s + (Number(x.marksObtained) || 0), 0);
                    const totalB = (b.subjectResults || []).reduce((s: number, x: any) => s + (Number(x.marksObtained) || 0), 0);
                    return totalB - totalA;
                });
                const rankIdx = sortedCohort.findIndex(
                    (o: any) => normalizeDigits(o.rollNumber || '').trim().toLowerCase() === normRoll
                );
                return {
                    id: r.id,
                    studentName: r.studentName,
                    rollNumber: r.rollNumber,
                    department: r.department,
                    semester: r.semester,
                    gpa: Number(r.gpa || 0),
                    publishedDate: r.publishedDate,
                    subjectResults: Array.isArray(r.subjectResults) ? r.subjectResults : [],
                    meritRank: rankIdx >= 0 ? rankIdx + 1 : null,
                    cohortSize: sortedCohort.length,
                };
            });

        const assessments = (allAssessments || [])
            .filter((a: any) => a.isPublished === true)
            .filter((a: any) => normalizeDigits(a.rollNumber || '').trim().toLowerCase() === normRoll)
            .filter((a: any) => semFilter === 'ALL' || normalizeSemesterKey(a.semester) === normalizeSemesterKey(semFilter))
            .filter((a: any) => examTypeFilter === 'ALL' || examTypeFilter === 'FINAL' || String(a.examType || '').toUpperCase() === examTypeFilter)
            .map((a: any) => ({
                id: a.id,
                examType: a.examType,
                title: a.title,
                department: a.department,
                semester: a.semester,
                subjectCode: a.subjectCode,
                subjectName: a.subjectName,
                maxMarks: a.maxMarks,
                date: a.date,
                studentName: a.studentName,
                rollNumber: a.rollNumber,
                marksObtained: a.marksObtained,
                midtermMarks: a.midtermMarks,
                ctMarks: a.ctMarks,
                quizMarks: a.quizMarks,
                theoryFinalMarks: a.theoryFinalMarks,
                practicalMarks: a.practicalMarks,
                grade: a.grade,
                gradePoint: a.gradePoint,
                remarks: a.remarks,
            }));

        res.json({
            rollNumber: normalizeDigits(rawRoll),
            found: finalResults.length > 0 || assessments.length > 0,
            finalResults: examTypeFilter === 'ALL' || examTypeFilter === 'FINAL' ? finalResults : [],
            assessments: examTypeFilter === 'FINAL' ? [] : assessments,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to check online results' });
    }
});

const BTEB_BASE_URL = 'https://result.bteb.gov.bd/api/public';
const FALLBACK_CURRICULUMS = [
    { curriculumCode: '15', curriculumName: 'Diploma-in-Engineering', totalSemesters: 8 },
    { curriculumCode: '14', curriculumName: 'Diploma-in-Engineering (Naval)', totalSemesters: 8 },
    { curriculumCode: '16', curriculumName: 'Diploma-in-Tourism And Hospitality', totalSemesters: 8 },
    { curriculumCode: '17', curriculumName: 'Diploma-in-Engineering (Army)', totalSemesters: 8 },
    { curriculumCode: '19', curriculumName: 'Diploma-in-Textile Engineering', totalSemesters: 8 },
    { curriculumCode: '20', curriculumName: 'Diploma-in-Forestry', totalSemesters: 8 },
    { curriculumCode: '23', curriculumName: 'Diploma-in-Agriculture', totalSemesters: 8 },
    { curriculumCode: '72', curriculumName: 'Diploma-in-Livestock', totalSemesters: 8 },
    { curriculumCode: '74', curriculumName: 'Diploma-in-Fisheries', totalSemesters: 8 },
    { curriculumCode: '75', curriculumName: 'Diploma-in-Medical Technology', totalSemesters: 8 },
    { curriculumCode: '76', curriculumName: 'Certificate in Trade Course', totalSemesters: 4 },
    { curriculumCode: '24', curriculumName: 'HSC (Business Management)', totalSemesters: 4 },
    { curriculumCode: '26', curriculumName: 'HSC (Vocational)', totalSemesters: 4 },
    { curriculumCode: '27', curriculumName: 'SSC (Vocational)', totalSemesters: 4 },
];
let cachedCurriculums: { data: any[]; fetchedAt: number } | null = null;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

app.get('/api/board-results/curriculums', async (_req, res) => {
    try {
        if (cachedCurriculums && Date.now() - cachedCurriculums.fetchedAt < 6 * 60 * 60 * 1000) {
            return res.json(cachedCurriculums.data);
        }
        const resp = await fetchWithTimeout(`${BTEB_BASE_URL}/curriculums`, {
            headers: { Accept: 'application/json' },
        }, 6000).catch(() => null);
        if (resp && resp.ok) {
            const json: any = await resp.json();
            if (Array.isArray(json) && json.length > 0) {
                const cleaned = json
                    .filter((c: any) => c.isActive !== false && String(c.curriculumCode) !== '99')
                    .sort((a: any, b: any) => {
                        if (String(a.curriculumCode) === '15') return -1;
                        if (String(b.curriculumCode) === '15') return 1;
                        return Number(a.curriculumCode) - Number(b.curriculumCode);
                    });
                cachedCurriculums = { data: cleaned, fetchedAt: Date.now() };
                return res.json(cleaned);
            }
        }
        return res.json(FALLBACK_CURRICULUMS);
    } catch {
        return res.json(FALLBACK_CURRICULUMS);
    }
});

app.get('/api/board-results/captcha', async (_req, res) => {
    try {
        const resp = await fetchWithTimeout(`${BTEB_BASE_URL}/captcha`, {
            headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
        }, 8000);
        if (!resp.ok) {
            return res.status(502).json({ error: 'BTEB CAPTCHA server is temporarily unavailable' });
        }
        const data = await resp.json();
        return res.json(data);
    } catch (error: any) {
        return res.status(502).json({
            error: error?.message || 'Could not reach official BTEB server (result.bteb.gov.bd)',
        });
    }
});

app.post('/api/board-results/fetch', async (req: AuthenticatedRequest, res) => {
    try {
        const rollNumber = normalizeDigits(req.body?.rollNumber || '').trim();
        const semesterFilter = req.body?.semester ? normalizeSemesterKey(req.body.semester) : '';
        const regulation = String(req.body?.regulation || '2022').trim();

        if (!rollNumber) {
            return res.status(400).json({ error: 'Roll number is required for board result lookup' });
        }

        const allResults = await getAllResults();
        const matched = (allResults || []).filter((r: any) => {
            const rRoll = normalizeDigits(r.rollNumber || '').trim().toLowerCase();
            if (rRoll !== rollNumber.toLowerCase()) return false;
            if (semesterFilter && normalizeSemesterKey(r.semester) !== semesterFilter) return false;
            return true;
        });

        let portalReachable = false;
        try {
            const ping = await fetchWithTimeout(`${BTEB_BASE_URL}/active-publications`, {
                method: 'GET',
            }, 3000).catch(() => null);
            portalReachable = Boolean(ping && ping.ok);
        } catch {
            portalReachable = false;
        }

        res.json({
            rollNumber,
            regulation,
            semester: semesterFilter || 'ALL',
            found: matched.length > 0,
            results: matched,
            portalUrl: 'https://result.bteb.gov.bd',
            portalReachable,
            requiresCaptcha: true,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to check board results' });
    }
});

app.post('/api/board-results/live-search', async (req: AuthenticatedRequest, res) => {
    try {
        const rollNo = normalizeDigits(req.body?.rollNo || req.body?.rollNumber || '').replace(/\D/g, '').trim();
        const regNo = normalizeDigits(req.body?.regNo || '').replace(/\D/g, '').trim();
        const semRaw = normalizeDigits(req.body?.semester || '1').trim();
        const semMatch = semRaw.match(/(\d)/);
        const semesterNum = semMatch ? semMatch[1] : '1';
        const examYear = normalizeDigits(req.body?.examYear || '2025').replace(/\D/g, '').trim() || '2025';
        const curriculumCode = String(req.body?.curriculumCode || '15').trim() || '15';
        const captchaToken = String(req.body?.captchaToken || '').trim();
        const captchaAnswer = normalizeDigits(req.body?.captchaAnswer || '').trim();

        if (!rollNo || rollNo.length < 5) {
            return res.status(400).json({ found: false, code: 'INVALID_ROLL', message: 'Valid 6-digit BTEB Roll Number is required.' });
        }
        if (!regNo || (regNo.length !== 6 && regNo.length !== 10)) {
            return res.status(400).json({
                found: false,
                code: 'INVALID_REG',
                message: 'BTEB official search requires a valid 6 or 10 digit Registration Number.',
            });
        }
        if (!captchaToken || !captchaAnswer) {
            return res.status(400).json({
                found: false,
                code: 'CAPTCHA_REQUIRED',
                message: 'Please enter the security check answer from the BTEB CAPTCHA image.',
            });
        }

        const btebResp = await fetchWithTimeout(
            `${BTEB_BASE_URL}/result`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    curriculumCode,
                    rollNo,
                    regNo,
                    semester: semesterNum,
                    examYear,
                    captchaToken,
                    captchaAnswer,
                }),
            },
            15000
        );

        const btebJson: any = await btebResp.json().catch(() => null);
        if (!btebJson || btebJson.code === 'CAPTCHA_INVALID' || !btebJson.success || !btebJson.data?.semesters?.length) {
            return res.json({
                found: false,
                code: btebJson?.code || 'NOT_FOUND',
                message: btebJson?.message || 'No board result found for the selected Roll, Registration No, Semester & Year.',
                rollNumber: rollNo,
            });
        }

        const officialStudent = btebJson.data.student || {};
        const studentsList = await getAllStudents();
        const existingResults = await getAllResults();
        const rollKey = rollNo.toLowerCase();
        const matchedStudent = (studentsList || []).find(
            (s: any) => normalizeDigits(s.rollNumber || '').trim().toLowerCase() === rollKey
        );

        const techName =
            officialStudent?.technology?.name ||
            matchedStudent?.department ||
            officialStudent?.curriculum?.name ||
            'Diploma-in-Engineering';
        const studentName =
            matchedStudent?.name ||
            officialStudent?.studentName ||
            `Roll ${rollNo}`;
        const publishDate = new Date().toISOString().split('T')[0];

        const savedRecords: any[] = [];
        const affected = new Set<string>([rollKey]);
        if (matchedStudent?.id) affected.add(matchedStudent.id);

        for (const semObj of btebJson.data.semesters) {
            const sNum = Number(semObj?.semester || semesterNum) || 1;
            const semLabel = SEM_LABELS[Math.max(0, Math.min(7, sNum - 1))] || `${sNum}th Semester`;
            const gpaObj = semObj?.gpa || {};
            const statusUpper = String(gpaObj.status || '').toUpperCase();
            const rawGpa = Number(gpaObj.gpa ?? gpaObj.gpaWithOptional ?? 0);
            const isPass = rawGpa > 0 && !statusUpper.includes('FAIL') && !statusUpper.includes('REF');
            const finalGpa = isPass ? Number(rawGpa.toFixed(2)) : 0;

            const rawSubs = [
                ...(Array.isArray(semObj.subjects) ? semObj.subjects : []),
                ...(Array.isArray(semObj.optionalSubjects) ? semObj.optionalSubjects : []),
            ];

            const subjectResults =
                rawSubs.length > 0
                    ? rawSubs.map((sub: any) => ({
                        subjectCode: String(sub.subjectCode || 'SUB').trim(),
                        subjectName: String(sub.subjectName || sub.subjectCode || 'Subject').trim(),
                        credits: Number(sub.creditHour) > 0 ? Number(sub.creditHour) : 3,
                        marksObtained: Number(sub.totalMark) || 0,
                        grade: String(sub.gradeLetter || (Number(sub.gradePoint) > 0 ? 'P' : 'F')),
                        gradePoint: Number(sub.gradePoint) || 0,
                    }))
                    : [
                        {
                            subjectCode: `BTEB-${curriculumCode}-${semObj?.meta?.examYear || examYear}`,
                            subjectName: `${techName} (${semLabel} — ${gpaObj.status || (finalGpa > 0 ? 'PASSED' : 'REFERRED')})`,
                            credits: 4,
                            marksObtained: finalGpa > 0 ? Math.round(Math.min(100, Math.max(40, finalGpa * 20))) : 0,
                            grade: finalGpa > 0 ? 'PASS' : statusUpper || 'REF',
                            gradePoint: finalGpa,
                        },
                    ];

            const savedMain = await upsertResult({
                id: `res_${rollKey}_sem${sNum}`,
                studentId: matchedStudent?.id || `roll-${rollNo}`,
                studentName,
                rollNumber: rollNo,
                department: techName,
                semester: semLabel,
                subjectResults,
                gpa: finalGpa,
                publishedDate: publishDate,
            });
            savedRecords.push(savedMain);

            for (let i = 1; i <= 7; i++) {
                const histGpa = Number(gpaObj[`gpa${i}`]);
                if (!Number.isFinite(histGpa) || histGpa <= 0 || i === sNum) continue;
                const histId = `res_${rollKey}_sem${i}`;
                const alreadyHasDetailed = (existingResults || []).some(
                    (r: any) => r.id === histId && Array.isArray(r.subjectResults) && r.subjectResults.length > 1
                );
                if (!alreadyHasDetailed) {
                    const histLabel = SEM_LABELS[i - 1];
                    const savedHist = await upsertResult({
                        id: histId,
                        studentId: matchedStudent?.id || `roll-${rollNo}`,
                        studentName,
                        rollNumber: rollNo,
                        department: techName,
                        semester: histLabel,
                        subjectResults: [
                            {
                                subjectCode: `BTEB-${curriculumCode}`,
                                subjectName: `${techName} (${histLabel} Board GPA Summary)`,
                                credits: 4,
                                marksObtained: Math.round(Math.min(100, Math.max(40, histGpa * 20))),
                                grade: 'PASS',
                                gradePoint: Number(histGpa.toFixed(2)),
                            },
                        ],
                        gpa: Number(histGpa.toFixed(2)),
                        publishedDate: publishDate,
                    });
                    savedRecords.push(savedHist);
                }
            }
        }

        if (matchedStudent && (!matchedStudent.registrationNumber || String(matchedStudent.registrationNumber).startsWith('REG-'))) {
            await upsertStudent({
                ...matchedStudent,
                registrationNumber: regNo,
            });
        }

        await syncStudentMetricsInDb(affected);

        const updatedAll = await getAllResults();
        const allStudentResults = (updatedAll || []).filter(
            (r: any) => normalizeDigits(r.rollNumber || '').trim().toLowerCase() === rollKey
        );

        return res.json({
            found: true,
            source: 'BTEB_LIVE',
            rollNumber: rollNo,
            regNo,
            officialData: btebJson.data,
            results: allStudentResults.length > 0 ? allStudentResults : savedRecords,
        });
    } catch (error: any) {
        return res.status(502).json({
            found: false,
            code: 'UPSTREAM_ERROR',
            message: error?.message || 'Failed to connect to BTEB live result server.',
        });
    }
});

app.post('/api/board-results/import-gazette', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const gazetteText = typeof req.body?.gazetteText === 'string' ? req.body.gazetteText : '';
        const semester = normalizeSemesterKey(req.body?.semester || '1st Semester');
        const department = String(req.body?.department || 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি').trim();
        const regulation = String(req.body?.regulation || '2022').trim();
        const boardName = String(req.body?.boardName || 'Bangladesh Technical Education Board (BTEB)').trim();

        const parsedEntries = Array.isArray(req.body?.entries) && req.body.entries.length > 0
            ? req.body.entries
            : parseGazetteTextServer(gazetteText);

        if (!Array.isArray(parsedEntries) || parsedEntries.length === 0) {
            return res.status(400).json({
                error: 'No valid roll entries found. Expected format like "841985 (3.65)" or "841985, 3.65".',
            });
        }

        const studentsList = await getAllStudents();
        const studentByRoll = new Map<string, any>();
        for (const st of studentsList || []) {
            const rKey = normalizeDigits(st.rollNumber || '').trim().toLowerCase();
            if (rKey) studentByRoll.set(rKey, st);
        }

        const semDigit = (semester.match(/\d/) || ['1'])[0];
        const savedResults: any[] = [];
        const affected = new Set<string>();
        const publishDate = new Date().toISOString().split('T')[0];

        for (const entry of parsedEntries) {
            const roll = normalizeDigits(entry.rollNumber || '').trim();
            if (!roll) continue;
            const rollKey = roll.toLowerCase();
            const matchedStudent = studentByRoll.get(rollKey);
            const gpaVal = Number(entry.gpa) || 0;
            const status = entry.status || (gpaVal > 0 ? 'PASSED' : 'REFERRED');
            const refSubs: string[] = Array.isArray(entry.referredSubjects) ? entry.referredSubjects : [];

            const subjectResults =
                status === 'PASSED'
                    ? [
                        {
                            subjectCode: `BTEB-REG-${regulation}`,
                            subjectName: `${boardName} (${semester} Board Result — Passed)`,
                            credits: 4,
                            marksObtained: Math.round(Math.min(100, Math.max(40, gpaVal * 20))),
                            grade: gpaVal >= 4.0 ? 'A+' : gpaVal >= 3.75 ? 'A' : gpaVal >= 3.5 ? 'A-' : gpaVal >= 3.25 ? 'B+' : gpaVal >= 3.0 ? 'B' : gpaVal >= 2.5 ? 'C+' : 'D',
                            gradePoint: gpaVal,
                        },
                    ]
                    : refSubs.length > 0
                        ? refSubs.map((subText: string) => ({
                            subjectCode: subText.split('(')[0].trim() || 'REFERRED',
                            subjectName: `Board Referred / Incomplete (${subText})`,
                            credits: 3,
                            marksObtained: 0,
                            grade: status === 'WITHHELD' ? 'W/H' : 'F (Ref)',
                            gradePoint: 0,
                        }))
                        : [
                            {
                                subjectCode: `BTEB-REG-${regulation}`,
                                subjectName: `${boardName} (${semester} — ${status})`,
                                credits: 4,
                                marksObtained: 0,
                                grade: status === 'WITHHELD' ? 'W/H' : 'F',
                                gradePoint: 0,
                            },
                        ];

            const saved = await upsertResult({
                id: `res_${rollKey}_sem${semDigit}`,
                studentId: matchedStudent?.id || `roll-${roll}`,
                studentName: matchedStudent?.name || `Roll ${roll}`,
                rollNumber: roll,
                department: matchedStudent?.department || department,
                semester,
                subjectResults,
                gpa: gpaVal,
                publishedDate: publishDate,
            });
            savedResults.push(saved);
            affected.add(rollKey);
            if (matchedStudent?.id) affected.add(matchedStudent.id);
        }

        await syncStudentMetricsInDb(affected);

        await upsertNotification({
            id: `notif-${Date.now()}`,
            title: `বোর্ড ফলাফল প্রকাশিত (${semester})`,
            message: `${boardName} এর ${savedResults.length} জন শিক্ষার্থীর রোল ভিত্তিক ফলাফল সিঙ্ক করা হয়েছে।`,
            type: 'result',
            timestamp: 'Just now',
            read: false,
            linkTab: 'results_student',
            targetRole: 'STUDENT',
        });

        await logAction(
            req,
            'IMPORT_BOARD_RESULTS',
            `Imported ${savedResults.length} BTEB roll results for ${semester} (${department})`
        );

        res.json({
            importedCount: savedResults.length,
            semester,
            results: savedResults,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to import board gazette results' });
    }
});

app.get('/api/fees', requireAuth, async (req, res) => {
    try {
        res.json(await getAllFees());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch fees' });
    }
});

app.post('/api/fees', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const body = req.body || {};
        const studentsList = await getAllStudents();
        const normRoll = normalizeDigits(body.rollNumber || '').trim();
        const matchedStudent = (studentsList || []).find(
            (s: any) =>
                (body.studentId && s.id === body.studentId) ||
                (normRoll && normalizeDigits(s.rollNumber || '').trim().toLowerCase() === normRoll.toLowerCase())
        );
        const normSem = normalizeSemesterKey(body.semester || matchedStudent?.semester || '1st Semester');
        const feeType =
            String(body.feeType || body.title || '').toUpperCase().includes('FORM') ||
                String(body.title || '').includes('ফরম')
                ? 'formfillup'
                : 'semfee';
        const rollKey = (normRoll || matchedStudent?.rollNumber || body.studentId || 'gen').toLowerCase().replace(/[^a-z0-9]/g, '');
        const semMatch = normSem.match(/(\d)/);
        const semKey = semMatch ? `sem${semMatch[1]}` : 'sem1';
        const recordId = body.id || `fee_${rollKey}_${semKey}_${feeType}`;

        const status = ['PAID', 'PENDING', 'OVERDUE'].includes(String(body.status || '').toUpperCase())
            ? String(body.status).toUpperCase()
            : 'PENDING';

        const saved = await upsertFee({
            id: recordId,
            studentId: matchedStudent?.id || body.studentId || `roll-${normRoll || rollKey}`,
            studentName: matchedStudent?.name || body.studentName || (normRoll ? `Roll ${normRoll}` : 'Student'),
            rollNumber: matchedStudent?.rollNumber || normRoll || 'N/A',
            department: matchedStudent?.department || body.department || 'General',
            semester: normSem,
            title: String(body.title || (feeType === 'formfillup' ? 'Form Fill-up' : 'Semester Fee')).trim(),
            amount: Math.max(0, Number(body.amount) || 0),
            dueDate: String(body.dueDate || new Date().toISOString().split('T')[0]),
            status,
            paidDate: status === 'PAID' ? (body.paidDate || new Date().toISOString().split('T')[0]) : (body.paidDate || null),
            receiptNo:
                body.receiptNo ||
                (status === 'PAID' ? `VRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}` : null),
        });
        await logAction(req, 'CREATE_FEE', `Saved fee/form record (${saved.title}) for ${saved.studentName} (${saved.semester})`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save fee record' });
    }
});

app.post('/api/fees/bulk-assign', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const body = req.body || {};
        const semester = normalizeSemesterKey(body.semester || '1st Semester');
        const deptFilter = String(body.department || 'ALL').trim();
        const title = String(body.title || 'Semester Fee').trim();
        const amount = Math.max(0, Number(body.amount) || 0);
        const dueDate = String(body.dueDate || new Date().toISOString().split('T')[0]);
        const status = ['PAID', 'PENDING', 'OVERDUE'].includes(String(body.status || '').toUpperCase())
            ? String(body.status).toUpperCase()
            : 'PENDING';
        const feeType =
            title.toUpperCase().includes('FORM') || title.includes('ফরম') ? 'formfillup' : 'semfee';
        const semMatch = semester.match(/(\d)/);
        const semKey = semMatch ? `sem${semMatch[1]}` : 'sem1';

        const studentsList = await getAllStudents();
        const targets = (studentsList || []).filter((s: any) => {
            const sSem = normalizeSemesterKey(s.semester);
            if (sSem !== semester) return false;
            if (deptFilter && deptFilter !== 'ALL' && !deptFilter.includes('সকল')) {
                return String(s.department || '').toLowerCase() === deptFilter.toLowerCase();
            }
            return true;
        });

        const savedList: any[] = [];
        for (const st of targets) {
            const rollKey = normalizeDigits(st.rollNumber || st.id).toLowerCase().replace(/[^a-z0-9]/g, '');
            const saved = await upsertFee({
                id: `fee_${rollKey}_${semKey}_${feeType}`,
                studentId: st.id,
                studentName: st.name,
                rollNumber: st.rollNumber || 'N/A',
                department: st.department || 'General',
                semester,
                title,
                amount,
                dueDate,
                status,
                paidDate: status === 'PAID' ? new Date().toISOString().split('T')[0] : null,
                receiptNo: status === 'PAID' ? `VRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}` : null,
            });
            savedList.push(saved);
        }

        await logAction(req, 'BULK_ASSIGN_FEES', `Assigned "${title}" (${semester}) to ${savedList.length} student(s)`);
        res.json({ count: savedList.length, fees: savedList });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to bulk assign fee records' });
    }
});

app.post('/api/fees/self-submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const authUser = req.authUser!;
        const authUid = authUser.uid || authUser.id || '';
        const studentsList = await getAllStudents();
        const emailLower = (authUser.email || '').toLowerCase();
        const identLower = normalizeDigits(authUser.identifier || '').toLowerCase();
        const student = (studentsList || []).find(
            (s: any) =>
                (authUid && s.userId === authUid) ||
                (emailLower && String(s.email || '').toLowerCase() === emailLower) ||
                (identLower && normalizeDigits(s.rollNumber || '').toLowerCase() === identLower)
        );

        const studentId = student?.id || `std-${authUid}`;
        const studentName = student?.name || authUser.name || 'Student';
        const rollNumber = student?.rollNumber || authUser.identifier || 'N/A';
        const department = student?.department || authUser.department || 'General';
        const semester = normalizeSemesterKey(req.body?.semester || student?.semester || authUser.semester || '1st Semester');

        const category = String(req.body?.category || '').toUpperCase() === 'FORM_FILLUP' ? 'FORM_FILLUP' : 'SEMESTER_FEE';
        const title = category === 'FORM_FILLUP' ? 'Form Fill-up' : 'Semester Fee';
        const feeKey = category === 'FORM_FILLUP' ? 'formfillup' : 'semfee';
        const semMatch = semester.match(/(\d)/);
        const semKey = semMatch ? `sem${semMatch[1]}` : 'sem1';
        const rollKey = normalizeDigits(rollNumber || studentId).toLowerCase().replace(/[^a-z0-9]/g, '');
        const recordId = `fee_${rollKey}_${semKey}_${feeKey}`;

        const amount = Math.max(0, Number(req.body?.amount) || 0);
        const receiptRef = String(req.body?.receiptNo || req.body?.slipNo || '').trim();
        const submitDate = String(req.body?.paidDate || new Date().toISOString().split('T')[0]);

        const allFees = await getAllFees();
        const existing = allFees.find((f: any) => f.id === recordId);

        const nextStatus = existing?.status === 'PAID' ? 'PAID' : 'PENDING';
        const saved = await upsertFee({
            id: recordId,
            studentId,
            studentName,
            rollNumber,
            department,
            semester,
            title,
            amount: amount > 0 ? amount : (existing?.amount || 0),
            dueDate: existing?.dueDate || submitDate,
            status: nextStatus,
            paidDate: submitDate,
            receiptNo: receiptRef ? `SUBMITTED:${receiptRef}` : existing?.receiptNo || `SUBMITTED:${submitDate}`,
        });

        await logAction(req, 'STUDENT_FEE_SUBMIT', `Student ${studentName} (${rollNumber}) submitted ${title} proof for ${semester}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to submit fee/form fill-up confirmation' });
    }
});

app.patch('/api/fees/:id/pay', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const allFees = await getAllFees();
        const target = allFees.find((f: any) => f.id === req.params.id);
        if (!target) return res.status(404).json({ error: 'Fee record not found' });

        const authUser = req.authUser!;
        const authUid = authUser.uid || authUser.id || '';
        const isStaff = STAFF_ROLES.has(authUser.role as any);
        if (!isStaff) {
            const studentsList = await getAllStudents();
            const emailLower = (authUser.email || '').toLowerCase();
            const identLower = normalizeDigits(authUser.identifier || '').toLowerCase();
            const myStu = (studentsList || []).find(
                (s: any) =>
                    (authUid && s.userId === authUid) ||
                    (emailLower && String(s.email || '').toLowerCase() === emailLower) ||
                    (identLower && normalizeDigits(s.rollNumber || '').toLowerCase() === identLower)
            );
            const userRoll = normalizeDigits(myStu?.rollNumber || authUser.identifier || '').toLowerCase();
            const targetRoll = normalizeDigits(target.rollNumber || '').toLowerCase();
            const owns =
                (myStu?.id && target.studentId === myStu.id) ||
                (authUid && target.studentId === authUid) ||
                (authUid && target.studentId === `std-${authUid}`) ||
                (userRoll && targetRoll && userRoll === targetRoll);
            if (!owns) {
                return res.status(403).json({ error: 'Forbidden: you can only update your own fee record' });
            }
        }

        const customReceipt = typeof req.body?.receiptNo === 'string' ? req.body.receiptNo.trim() : '';
        const cleanExistingReceipt = String(target.receiptNo || '').replace(/^SUBMITTED:/, '').trim();
        const updated = await upsertFee({
            ...target,
            status: 'PAID',
            paidDate: new Date().toISOString().split('T')[0],
            receiptNo:
                customReceipt ||
                cleanExistingReceipt ||
                `VRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        });
        await logAction(req, 'FEE_PAYMENT', `Verified & cleared "${target.title}" for ${target.studentName} (${target.semester})`);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to process payment' });
    }
});

app.delete('/api/fees/:id', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        await deleteFeeRecord(req.params.id);
        await logAction(req, 'DELETE_FEE', `Deleted fee/form record ID ${req.params.id}`);
        res.json({ deleted: true, id: req.params.id });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to delete fee record' });
    }
});

// ==================== LEAVE REQUESTS API ====================
app.get('/api/leaves', requireAuth, async (req, res) => {
    try {
        res.json(await getAllLeaveRequests());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch leaves' });
    }
});

app.post('/api/leaves', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertLeaveRequest(req.body);
        await logAction(req, 'SUBMIT_LEAVE', `Leave application submitted by ${saved.applicantName}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to submit leave request' });
    }
});

app.patch('/api/leaves/:id/status', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const leaves = await getAllLeaveRequests();
        const target = leaves.find((l: any) => l.id === req.params.id);
        if (!target) return res.status(404).json({ error: 'Leave request not found' });
        const status = req.body?.status === 'APPROVED' ? 'APPROVED' : 'REJECTED';
        const updated = await upsertLeaveRequest({
            ...target,
            status,
            adminRemark: typeof req.body?.remark === 'string' ? req.body.remark : target.adminRemark,
        });
        await logAction(req, 'REVIEW_LEAVE', `Leave request ${req.params.id} set to ${status}`);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to update leave status' });
    }
});

// ==================== CHAT MESSAGES & NOTIFICATIONS API ====================
app.get('/api/messages', requireAuth, async (req, res) => {
    try {
        res.json(await getAllChatMessages());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch messages' });
    }
});

app.post('/api/messages', requireAuth, async (req, res) => {
    try {
        res.json(await upsertChatMessage(req.body));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to send message' });
    }
});

app.get('/api/notifications', requireAuth, async (req, res) => {
    try {
        res.json(await getAllNotifications());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch notifications' });
    }
});

app.post('/api/notifications/broadcast', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertNotification({
            id: `notif-${Date.now()}`,
            title: req.body?.title || 'Notification',
            message: req.body?.message || '',
            type: 'general',
            timestamp: 'Just now',
            read: false,
            targetRole: req.body?.targetRole || 'ALL',
        });
        await logAction(req, 'PUSH_NOTIFICATION', `Broadcasted notification: ${saved.title}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to send notification' });
    }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req, res) => {
    try {
        const list = await getAllNotifications();
        const target = list.find((n: any) => n.id === req.params.id);
        if (!target) return res.json({ success: true });
        res.json(await upsertNotification({ ...target, read: true }));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to mark notification read' });
    }
});

app.delete('/api/notifications', requireAuth, async (req, res) => {
    try {
        res.json(await clearAllNotificationsRecord());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to clear notifications' });
    }
});

// ==================== SYSTEM SETTINGS, LOGS, BACKUP & RESET ====================
app.get('/api/settings', requireAuth, async (req, res) => {
    try {
        const settings = await getSystemSettingsRecord();
        res.json(settings || {});
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch settings' });
    }
});

app.post('/api/settings', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertSystemSettings(req.body);
        await logAction(req, 'SETTINGS_UPDATE', 'System configuration modified by Administrator');
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save settings' });
    }
});

app.get('/api/logs', requireAuth, requireRole(LEADERSHIP_ROLES), async (req, res) => {
    try {
        res.json(await getAllSystemLogs());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch system logs' });
    }
});

app.get('/api/system/backup', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        const [
            usersList,
            teachersList,
            studentsList,
            departmentsList,
            subjectsList,
            routinesList,
            examSchedulesList,
            noticesList,
            assignmentsList,
            submissionsList,
            materialsList,
            attendanceList,
            resultsList,
            feesList,
            leavesList,
            eventsList,
            messagesList,
            notificationsList,
            logsList,
            settingsRecord,
        ] = await Promise.all([
            getAllUsers(false),
            getAllTeachers(),
            getAllStudents(),
            getAllDepartments(),
            getAllSubjects(),
            getAllRoutines(),
            getAllExamSchedules(),
            getAllNotices(),
            getAllAssignments(),
            getAllSubmissions(),
            getAllStudyMaterials(),
            getAllAttendance(),
            getAllResults(),
            getAllFees(),
            getAllLeaveRequests(),
            getAllEvents(),
            getAllChatMessages(),
            getAllNotifications(),
            getAllSystemLogs(),
            getSystemSettingsRecord(),
        ]);

        await logAction(req, 'DB_BACKUP', 'Downloaded database backup snapshot');

        res.json({
            exportedAt: new Date().toISOString(),
            database: getActiveDatabaseType(),
            data: {
                users: usersList,
                teachers: teachersList,
                students: studentsList,
                departments: departmentsList,
                subjects: subjectsList,
                routines: routinesList,
                examSchedules: examSchedulesList,
                notices: noticesList,
                assignments: assignmentsList,
                submissions: submissionsList,
                materials: materialsList,
                attendanceRecords: attendanceList,
                results: resultsList,
                fees: feesList,
                leaveRequests: leavesList,
                events: eventsList,
                messages: messagesList,
                notifications: notificationsList,
                systemLogs: logsList,
                systemSettings: settingsRecord,
            },
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to create backup' });
    }
});

app.post('/api/system/reset', requireAuth, requireRole(new Set(['ADMIN'])), async (req: AuthenticatedRequest, res) => {
    try {
        await resetAllDatabaseData();
        clearSessionCookie(req, res);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to reset database' });
    }
});

export default app;