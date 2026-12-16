import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { initMongoDb, getActiveDatabaseType, getMongoNotice } from './db/mongo.js';
import {
    verifyPassword,
    isPasswordHashed,
    sanitizeUser,
    signSessionToken,
    getSessionFromRequest,
    setSessionCookie,
    clearSessionCookie,
} from './db/auth.js';
// import { adminAuth } from './lib/firebase-admin.js';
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
    getAllFees,
    upsertFee,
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
    return {
        ...t,
        avatar: fixedAvatar,
        department: fixedDept,
        departmentCode: t.departmentCode && t.departmentCode !== 'Null' ? t.departmentCode : base.departmentCode,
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

async function getGoogleTokenVerifier() {
    const mod = await import('./lib/firebase-admin.js');
    return mod.verifyGoogleIdToken;
}

interface AuthenticatedRequest extends Request {
    authUser?: any;
    sessionRole?: string;
}

const VALID_ROLES = new Set(['ADMIN', 'PRINCIPAL', 'HOD', 'TEACHER', 'STUDENT']);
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
    return str.replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

function getClientIp(req: Request): string {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
    return req.ip || '127.0.0.1';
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
        registeredAt: clean.registeredAt
            ? new Date(clean.registeredAt).toISOString().replace('T', ' ').substring(0, 19)
            : new Date().toISOString().replace('T', ' ').substring(0, 19),
        studentId: linkedStudent?.id,
        teacherId: linkedTeacher?.id,
    };
}

function requireSameOriginOrAjax(req: Request, res: Response, next: NextFunction) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

    const xRequestedWith = req.headers['x-requested-with'];
    if (xRequestedWith === 'XMLHttpRequest') return next();

    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && host) {
        try {
            const originUrl = new URL(origin);
            if (originUrl.host === host) return next();
        } catch {
            // fall through to 403
        }
    }
    return res.status(403).json({ error: 'Forbidden: Invalid request origin header' });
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

// Public Faculty Directory (Sanitized read-only preview for login page)
app.get('/api/public/directory', async (req, res) => {
    try {
        let [teachersList, usersList, settings] = await Promise.all([
            getAllTeachers(),
            getAllUsers(false),
            getSystemSettingsRecord(),
        ]);

        // If teachers collection is empty, sync static faculty once and fetch again
        if (!Array.isArray(teachersList) || teachersList.length === 0) {
            await syncStaticFacultyToDatabase(true);
            teachersList = await getAllTeachers();
        }

        const resolvedTeachers =
            Array.isArray(teachersList) && teachersList.length > 0
                ? teachersList.map(normalizeTeacherWithStatic)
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

        const publicStaffUsers = (usersList || [])
            .filter((u: any) => u.role === 'TEACHER' || u.role === 'HOD' || u.role === 'PRINCIPAL')
            .map((u: any) => ({
                id: u.uid,
                name: u.name,
                email: u.email,
                role: u.role,
                department: u.department,
                designation: u.designation,
                phone: u.phone,
                avatar: u.avatar,
            }));

        res.json({
            teachers: publicFaculty,
            staffUsers: publicStaffUsers,
            systemSettings: settings || null,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to load public directory' });
    }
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
        const [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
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

        const token = signSessionToken(matchedUser.uid, matchedUser.role);
        setSessionCookie(req, res, token);

        await logAction(req, 'USER_LOGIN', `${matchedUser.role} logged in: ${matchedUser.name}`, `${matchedUser.name} (${matchedUser.role})`);

        const [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.json({
            authenticated: true,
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
            await upsertStudent({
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
                session: '2025-2026',
                cgpa: 0,
                phone,
                address: '',
                guardianName: '',
                guardianPhone: '',
                bloodGroup: '',
                attendancePercentage: 100,
                pendingFees: 0,
            });
        } else if (role === 'TEACHER' || role === 'HOD' || role === 'PRINCIPAL') {
            await upsertTeacher({
                id: `tch-${rolePrefix}-${nowTs}`,
                userId: uid,
                name,
                email,
                avatar,
                designation: resolvedDesig || 'Lecturer / শিক্ষক',
                department: resolvedDept,
                phone,
                mobilePhone: phone,
                officeRoom: role === 'PRINCIPAL' ? 'অধ্যক্ষ কার্যালয় (কক্ষ ১০১)' : role === 'HOD' ? 'বিভাগীয় প্রধানের কক্ষ' : 'শিক্ষক মিলনায়তন',
                qualification: '',
                experienceYears: role === 'PRINCIPAL' ? 15 : role === 'HOD' ? 8 : 1,
                biography: '',
                officeHours: '09:00 AM - 04:00 PM',
                subjects: [],
                isPrincipal: role === 'PRINCIPAL',
                isHOD: role === 'HOD',
                isAdmin: false,
            });
        }

        const token = signSessionToken(savedUser.uid, savedUser.role);
        setSessionCookie(req, res, token);

        await logAction(req, 'USER_REGISTER', `New ${role} registered: ${name} (${identifier})`, `${name} (${role})`);

        const [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.status(201).json({
            authenticated: true,
            user: formatUserForFrontend(savedUser, studentsList, teachersList),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Registration failed' });
    }
});

app.post('/api/auth/google', async (req: AuthenticatedRequest, res) => {
    try {
        const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
        if (!idToken) {
            return res.status(400).json({ error: 'Firebase ID token is required for Google Sign-In' });
        }

        let decoded: { uid: string; email?: string; name?: string; picture?: string };
        try {
            const verifyGoogleIdToken = await getGoogleTokenVerifier();
            decoded = await verifyGoogleIdToken(idToken);
        } catch {
            return res.status(401).json({ error: 'Invalid or expired Google sign-in token' });
        }

        const email = (decoded.email || '').toLowerCase();
        if (!email) {
            return res.status(400).json({ error: 'Google account did not return an email address' });
        }

        let dbUser = await findUserByEmailOrIdentifier(email);
        if (!dbUser) {
            const assignedRole = email.includes('admin') ? 'ADMIN' : email.includes('teacher') ? 'TEACHER' : 'STUDENT';
            dbUser = await upsertUser({
                uid: decoded.uid,
                name: decoded.name || email.split('@')[0],
                email,
                role: assignedRole,
                identifier: email,
                department: 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি',
                semester: assignedRole === 'STUDENT' ? '1st Semester' : undefined,
                avatar: decoded.picture || '',
                status: 'ACTIVE',
            });

            if (assignedRole === 'STUDENT') {
                await upsertStudent({
                    id: `std-${Date.now()}`,
                    userId: decoded.uid,
                    name: dbUser.name,
                    email,
                    avatar: decoded.picture || '',
                    rollNumber: email,
                    registrationNumber: `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`,
                    department: 'কম্পিউটার সাইন্স এণ্ড টেকনোলজি',
                    semester: '1st Semester',
                    section: 'A',
                    session: '2025-2026',
                    cgpa: 0,
                    attendancePercentage: 100,
                    pendingFees: 0,
                });
            }
            await logAction(req, 'GOOGLE_SIGNUP', `Google account registered: ${dbUser.name} (${email})`, `${dbUser.name} (${dbUser.role})`);
        } else {
            if (dbUser.status === 'SUSPENDED') {
                return res.status(403).json({ error: 'Account suspended' });
            }
            await logAction(req, 'GOOGLE_LOGIN', `Google login: ${dbUser.name} (${email})`, `${dbUser.name} (${dbUser.role})`);
        }

        const token = signSessionToken(dbUser.uid, dbUser.role);
        setSessionCookie(req, res, token);

        const [studentsList, teachersList] = await Promise.all([getAllStudents(), getAllTeachers()]);
        return res.json({
            authenticated: true,
            user: formatUserForFrontend(dbUser, studentsList, teachersList),
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || 'Google Sign-In failed' });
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
            const existingStudent = studentsList.find((s: any) => s.userId === uid || s.id === body.id);
            if (existingStudent) {
                await upsertStudent({
                    ...existingStudent,
                    name: updatedUser.name,
                    email: updatedUser.email,
                    phone: updatedUser.phone,
                    address: typeof body.address === 'string' ? body.address : existingStudent.address,
                    department: updatedUser.department || existingStudent.department,
                    semester: updatedUser.semester || existingStudent.semester,
                    rollNumber: typeof body.rollNumber === 'string' ? body.rollNumber : existingStudent.rollNumber,
                    avatar: updatedUser.avatar || existingStudent.avatar,
                    guardianName: typeof body.guardianName === 'string' ? body.guardianName : existingStudent.guardianName,
                    guardianPhone: typeof body.guardianPhone === 'string' ? body.guardianPhone : existingStudent.guardianPhone,
                });
            }
        } else if (role === 'TEACHER' || role === 'HOD' || role === 'PRINCIPAL') {
            const teachersList = await getAllTeachers();
            const existingTeacher = teachersList.find((t: any) => t.userId === uid || t.id === body.id);
            if (existingTeacher) {
                await upsertTeacher({
                    ...existingTeacher,
                    name: updatedUser.name,
                    email: updatedUser.email,
                    phone: updatedUser.phone,
                    mobilePhone: updatedUser.phone,
                    department: updatedUser.department || existingTeacher.department,
                    designation: updatedUser.designation || existingTeacher.designation,
                    qualification: typeof body.qualification === 'string' ? body.qualification : existingTeacher.qualification,
                    officeRoom: typeof body.officeRoom === 'string' ? body.officeRoom : existingTeacher.officeRoom,
                    officeHours: typeof body.officeHours === 'string' ? body.officeHours : existingTeacher.officeHours,
                    biography: typeof body.biography === 'string' ? body.biography : existingTeacher.biography,
                    avatar: updatedUser.avatar || existingTeacher.avatar,
                });
            }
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
        const saved = await upsertTeacher(body);

        const assignedRole = saved.isPrincipal ? 'PRINCIPAL' : saved.isHOD ? 'HOD' : 'TEACHER';
        const userUid = saved.userId || `u-tch-${Date.now()}`;
        const existingUser = await getUserByUid(userUid, false);

        if (body.password || !existingUser) {
            await upsertUser({
                uid: userUid,
                name: saved.name,
                email: saved.email,
                password: typeof body.password === 'string' && body.password.trim() ? body.password.trim() : 'teacher123',
                role: assignedRole,
                identifier: saved.email,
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
                email: saved.email,
                role: assignedRole,
                identifier: saved.email,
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
        const saved = await upsertRoutine(req.body);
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

app.post('/api/exam-schedules', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
    try {
        res.json(await upsertExamSchedule(req.body));
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save exam schedule' });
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
app.get('/api/attendance', requireAuth, async (req, res) => {
    try {
        res.json(await getAllAttendance());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch attendance' });
    }
});

app.post('/api/attendance', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const records = Array.isArray(req.body) ? req.body : [req.body];
        const saved = await saveAttendanceRecords(records);
        await logAction(req, 'MARK_ATTENDANCE', `Marked attendance for ${saved.length} students`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save attendance' });
    }
});

// ==================== RESULTS & FEES API ====================
app.get('/api/results', requireAuth, async (req, res) => {
    try {
        res.json(await getAllResults());
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to fetch results' });
    }
});

app.post('/api/results', requireAuth, requireRole(STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    try {
        const saved = await upsertResult(req.body);
        await logAction(req, 'PUBLISH_RESULT', `Published result for ${saved.studentName}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save result' });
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
        const saved = await upsertFee(req.body);
        await logAction(req, 'CREATE_FEE', `Created fee record for ${saved.studentName}`);
        res.json(saved);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to save fee' });
    }
});

app.patch('/api/fees/:id/pay', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
        const allFees = await getAllFees();
        const target = allFees.find((f: any) => f.id === req.params.id);
        if (!target) return res.status(404).json({ error: 'Fee record not found' });
        const updated = await upsertFee({
            ...target,
            status: 'PAID',
            paidDate: new Date().toISOString().split('T')[0],
            receiptNo: `RCP-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        });
        await logAction(req, 'FEE_PAYMENT', `Fee payment processed for receipt ID ${req.params.id}`);
        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: error.message || 'Failed to process payment' });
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