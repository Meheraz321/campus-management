import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  UserRole,
  InstitutionType,
  Language,
  ColorMode,
  AccentColor,
  RegisteredUser,
  StudentProfile,
  TeacherProfile,
  Department,
  Subject,
  RoutineItem,
  ExamScheduleItem,
  AttendanceRecord,
  AttendanceDateSummary,
  AttendanceSaveResult,
  TeacherClassAssignment,
  AttendanceTarget,
  Assignment,
  AssignmentSubmission,
  StudyMaterial,
  Notice,
  EventItem,
  ResultRecord,
  FeeRecord,
  LeaveRequest,
  ChatMessage,
  NotificationItem,
  SystemLog
} from '../types';
import { getTranslation } from '../utils/translations';
import { extractDepartmentKey, extractSemesterNumber } from '../utils/academicUtils';
import { INITIAL_DEPARTMENTS, INITIAL_TEACHERS } from '../mockData';
import { getAllBtebSubjectsAsCampusSubjects } from '../utils/btebCurriculum';
import { apiFetch, setStoredAuthToken } from '../lib/api';
import {
  exportRegisteredUsersExcel,
  exportRegisteredUsersPDF,
  downloadRegistrationSlipPDF
} from '../utils/exportUtils';

const DEFAULT_EMPTY_STUDENT: StudentProfile = {
  id: 'std-empty',
  userId: 'u-std-empty',
  name: '',
  rollNumber: '',
  registrationNumber: '',
  department: 'Computer Science & Engineering',
  semester: '1st Semester',
  section: 'A',
  session: '2025-2026',
  email: '',
  phone: '',
  address: '',
  bloodGroup: '',
  avatar: '',
  cgpa: 0,
  attendancePercentage: 0,
  pendingFees: 0,
  guardianName: '',
  guardianPhone: ''
};

const DEFAULT_EMPTY_TEACHER: TeacherProfile = {
  id: 'tch-empty',
  userId: '',
  name: '',
  designation: 'Teacher / শিক্ষক',
  department: '',
  email: '',
  phone: '',
  avatar: '',
  qualification: '',
  subjects: [],
  officeRoom: '',
  experienceYears: 0,
  biography: '',
  officeHours: ''
};

const DEFAULT_EMPTY_ADMIN: TeacherProfile = {
  id: 'adm-empty',
  userId: '',
  name: '',
  designation: 'Master System Administrator & Controller',
  department: 'সিস্টেম প্রশাসন (IT & Control)',
  email: '',
  phone: '',
  avatar: '',
  qualification: '',
  subjects: [],
  officeRoom: '',
  experienceYears: 0,
  biography: '',
  officeHours: '',
  isAdmin: true
};

const DEFAULT_EMPTY_PRINCIPAL: TeacherProfile = {
  id: 'pri-empty',
  userId: '',
  name: '',
  designation: 'অধ্যক্ষ ও প্রধান নির্বাহী (Principal)',
  department: 'প্রশাসন (Administration)',
  email: '',
  phone: '',
  avatar: '',
  qualification: '',
  subjects: [],
  officeRoom: '',
  experienceYears: 0,
  biography: '',
  officeHours: '',
  isPrincipal: true,
  speechText: ''
};

const DEFAULT_EMPTY_HOD: TeacherProfile = {
  id: 'hod-empty',
  userId: '',
  name: '',
  designation: 'বিভাগীয় প্রধান (Head of Department)',
  department: '',
  email: '',
  phone: '',
  avatar: '',
  qualification: '',
  subjects: [],
  officeRoom: '',
  experienceYears: 0,
  biography: '',
  officeHours: '',
  isHOD: true
};

const DEFAULT_SYSTEM_SETTINGS = {
  institutionType: 'POLYTECHNIC' as InstitutionType,
  campusName: '',
  campusTagline: 'Higher Education & Technical Campus Management Portal',
  collegeCode: '',
  eiinNumber: '',
  officialEmail: 'info@institution.edu',
  contactPhone: '+880 1700-000000',
  campusAddress: '',
  academicYear: '2026',
  allowOnlineAdmission: true,
  allowStudentChat: true,
  allowOnlineFeePayment: true,
  allowResultPublishing: true,
  allowLeaveApplications: true,
  maintenanceMode: false
};

const INSTITUTION_TYPE_STORAGE_KEY = 'portal_institution_type';
const CUSTOM_INSTITUTION_STORAGE_KEY = 'portal_custom_institution';

function loadLocalInstitutionType(): InstitutionType {
  try {
    const saved = localStorage.getItem(INSTITUTION_TYPE_STORAGE_KEY);
    if (saved === 'UNIVERSITY' || saved === 'POLYTECHNIC') return saved;
  } catch { }
  return 'POLYTECHNIC';
}

function loadLocalCustomInstitution(): Partial<typeof DEFAULT_SYSTEM_SETTINGS> {
  try {
    const raw = localStorage.getItem(CUSTOM_INSTITUTION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const STALE_LOCAL_STORAGE_KEYS = [
  'academia_auth_session',
  'academia_registered_users',
  'academia_students',
  'academia_teachers',
  'academia_departments',
  'academia_subjects',
  'academia_routines',
  'academia_exam_schedules',
  'academia_notices',
  'academia_assignments',
  'academia_submissions',
  'academia_materials',
  'academia_attendance',
  'academia_results',
  'academia_fees',
  'academia_leave_requests',
  'academia_events',
  'academia_messages',
  'academia_notifications',
  'academia_system_logs',
  'academia_system_settings',
  'academia_current_student',
  'academia_current_teacher',
  'academia_principal_user',
  'academia_admin_user',
  'academia_hod_user',
  'academia_study_bookmarks',
  'academia_study_scratchpad'
];

function getDefaultTabForRole(r: UserRole): string {
  switch (r) {
    case 'ADMIN':
      return 'dashboard_admin';
    case 'PRINCIPAL':
      return 'dashboard_principal';
    case 'HOD':
      return 'dashboard_hod';
    case 'TEACHER':
      return 'dashboard_teacher';
    default:
      return 'dashboard_student';
  }
}

const STATIC_TEACHER_MAP = new Map<string, TeacherProfile>(
  INITIAL_TEACHERS.map(t => [t.id, t])
);

function mergeTeachersWithStaticDefaults(incoming: TeacherProfile[]): TeacherProfile[] {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return INITIAL_TEACHERS;
  }
  return incoming.map(t => {
    const base = STATIC_TEACHER_MAP.get(t.id);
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
  });
}

interface AppContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  isAuthenticated: boolean;
  isAuthChecking: boolean;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  theme: 'light' | 'dark';
  colorMode: ColorMode;
  setColorMode: (mode: ColorMode) => void;
  toggleTheme: () => void;
  accentColor: AccentColor;
  setAccentColor: (accent: AccentColor) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  isBN: boolean;
  l: (bn: string, en: string) => string;
  t: (key: string) => string;

  registeredUsers: RegisteredUser[];

  // Auth actions
  login: (selectedRole: UserRole, identifier: string, pass: string) => Promise<{ success: boolean; message: string }>;
  loginWithGoogle: (googleUser: { idToken: string; uid: string; email: string | null; displayName: string | null; photoURL: string | null; role?: UserRole }) => Promise<void>;
  completeMobileGoogleExchange: (params: { code: string; state: string; codeVerifier: string }) => Promise<void>;
  registerStudent: (data: { name: string; rollNumber: string; email: string; department: string; semester: string; session?: string; password: string; avatar?: string }) => Promise<{ success: boolean; message: string }>;
  registerTeacher: (data: { name: string; email: string; designation: string; department: string; phone: string; password: string; avatar?: string }) => Promise<{ success: boolean; message: string }>;
  registerAdmin: (data: { name: string; email: string; adminKey: string; password: string; avatar?: string }) => Promise<{ success: boolean; message: string }>;
  registerPrincipal: (data: { name: string; email: string; phone: string; password: string; avatar?: string }) => Promise<{ success: boolean; message: string }>;
  registerHOD: (data: { name: string; email: string; department: string; password: string; avatar?: string }) => Promise<{ success: boolean; message: string }>;
  deleteRegisteredUser: (id: string) => void;
  updateUserRole: (userId: string, newRole: UserRole) => void;
  toggleUserStatus: (userId: string) => void;
  resetUserPassword: (userId: string, newPass: string) => void;
  exportUsersExcel: () => void;
  exportUsersPDF: () => void;
  downloadSlipPDF: (user: any) => void;
  logout: () => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;

  // Institution Mode & Master Settings
  institutionType: InstitutionType;
  setInstitutionType: (type: InstitutionType) => void;
  applyInstitutionProfile: (profile: Partial<typeof DEFAULT_SYSTEM_SETTINGS>) => void;
  resetInstitutionProfile: () => void;
  systemSettings: typeof DEFAULT_SYSTEM_SETTINGS;
  updateSystemSettings: (newSettings: Partial<typeof DEFAULT_SYSTEM_SETTINGS>) => void;
  toggleFeature: (featureKey: keyof typeof DEFAULT_SYSTEM_SETTINGS) => void;
  resetToDemoData: () => Promise<void>;

  // Entities
  departments: Department[];
  teachers: TeacherProfile[];
  students: StudentProfile[];
  subjects: Subject[];
  teacherAssignments: TeacherClassAssignment[];
  routines: RoutineItem[];
  examSchedules: ExamScheduleItem[];
  notices: Notice[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  materials: StudyMaterial[];
  attendanceRecords: AttendanceRecord[];
  results: ResultRecord[];
  fees: FeeRecord[];
  leaveRequests: LeaveRequest[];
  events: EventItem[];
  messages: ChatMessage[];
  notifications: NotificationItem[];
  systemLogs: SystemLog[];

  // Active Profiles
  currentStudent: StudentProfile;
  currentTeacher: TeacherProfile;
  principalUser: TeacherProfile;
  adminUser: TeacherProfile;
  hodUser: TeacherProfile;

  // Actions
  addStudent: (student: Omit<StudentProfile, 'id'>) => void;
  updateStudent: (student: StudentProfile) => void;
  deleteStudent: (id: string) => void;

  addTeacher: (teacher: Omit<TeacherProfile, 'id'>) => void;
  updateTeacher: (teacher: TeacherProfile) => void;
  deleteTeacher: (id: string) => void;

  addNotice: (notice: Omit<Notice, 'id' | 'publishDate'>) => void;
  deleteNotice: (id: string) => void;

  addAssignment: (assignment: Omit<Assignment, 'id' | 'createdAt'>) => Promise<void>;
  deleteAssignment: (id: string) => Promise<void>;
  submitAssignment: (assignmentId: string, fileName: string, fileSize?: string, fileUrl?: string) => Promise<void>;
  gradeSubmission: (submissionId: string, marks: number, feedback: string) => Promise<void>;

  addMaterial: (material: Omit<StudyMaterial, 'id' | 'uploadedAt'>) => void;
  deleteMaterial: (id: string) => void;

  addAttendance: (records: Omit<AttendanceRecord, 'id'>[]) => Promise<AttendanceSaveResult>;
  fetchAttendanceRecords: (filters?: {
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
  }) => Promise<AttendanceRecord[]>;
  fetchAttendanceDates: (filters: {
    department?: string;
    semester?: string;
    subjectCode?: string;
    subjectName?: string;
    subjectKey?: string;
    section?: string;
  }) => Promise<AttendanceDateSummary[]>;
  pendingAttendanceTarget: AttendanceTarget | null;
  openAttendanceForClass: (target: AttendanceTarget) => void;
  clearPendingAttendanceTarget: () => void;
  fetchTeacherAllocations: (filters?: {
    department?: string;
    semester?: string;
    teacherId?: string;
    shift?: string;
    section?: string;
    group?: string;
    isConfirmed?: string;
    search?: string;
  }) => Promise<TeacherClassAssignment[]>;
  saveTeacherAssignment: (payload: Omit<TeacherClassAssignment, 'id' | 'updatedAt'>) => Promise<TeacherClassAssignment>;
  updateTeacherAssignment: (id: string, payload: Partial<Omit<TeacherClassAssignment, 'id' | 'updatedAt'>>) => Promise<TeacherClassAssignment>;
  toggleConfirmTeacherAssignment: (id: string, isConfirmed: boolean) => Promise<TeacherClassAssignment>;
  deleteTeacherAssignment: (id: string) => Promise<void>;
  addLeaveRequest: (request: Omit<LeaveRequest, 'id' | 'status' | 'appliedDate'>) => void;
  updateLeaveStatus: (id: string, status: 'APPROVED' | 'REJECTED', remark?: string) => void;

  sendChatMessage: (receiverId: string, messageText: string) => void;
  markNotificationRead: (id: string) => void;
  clearAllNotifications: () => void;
  sendPushNotification: (title: string, message: string, targetRole: 'ALL' | 'STUDENT' | 'TEACHER') => void;

  payFee: (feeId: string, receiptNo?: string) => Promise<void>;
  upsertFeeRecord: (payload: {
    id?: string;
    studentId?: string;
    studentName?: string;
    rollNumber?: string;
    department?: string;
    semester: string;
    title: string;
    feeType?: 'SEMESTER_FEE' | 'FORM_FILLUP';
    amount: number;
    dueDate: string;
    status: 'PAID' | 'PENDING' | 'OVERDUE';
    paidDate?: string;
    receiptNo?: string;
  }) => Promise<FeeRecord>;
  bulkAssignFeeRecords: (payload: {
    semester: string;
    department: string;
    title: string;
    amount: number;
    dueDate: string;
    status: 'PAID' | 'PENDING' | 'OVERDUE';
  }) => Promise<{ count: number }>;
  submitOwnFeeProof: (payload: {
    category: 'SEMESTER_FEE' | 'FORM_FILLUP';
    semester: string;
    amount: number;
    receiptNo: string;
    paidDate?: string;
  }) => Promise<FeeRecord>;
  deleteFeeRecordItem: (id: string) => Promise<void>;
  addRoutineItem: (item: Omit<RoutineItem, 'id'>) => Promise<void>;
  deleteRoutineItem: (id: string) => Promise<void>;
  addSubject: (item: Omit<Subject, 'id'>) => Promise<Subject>;
  deleteSubject: (id: string) => Promise<void>;
  addExamScheduleItem: (item: Omit<ExamScheduleItem, 'id'>) => Promise<void>;
  deleteExamScheduleItem: (id: string) => Promise<void>;
  publishResult: (payload: {
    studentId?: string;
    studentName: string;
    rollNumber: string;
    department: string;
    semester: string;
    subjectResults?: ResultRecord['subjectResults'];
    gpa?: number;
    replaceSubjects?: boolean;
  }) => Promise<ResultRecord>;
  deleteResult: (id: string) => Promise<void>;
  lookupBoardResultByRoll: (
    rollNumber: string,
    semester?: string,
    regulation?: string
  ) => Promise<{
    rollNumber: string;
    regulation: string;
    semester: string;
    found: boolean;
    results: ResultRecord[];
    portalUrl: string;
    portalReachable: boolean;
    requiresCaptcha: boolean;
  }>;
  fetchBtebCurriculums: () => Promise<Array<{ curriculumCode: string; curriculumName: string; totalSemesters: number }>>;
  fetchBtebCaptcha: () => Promise<{ image: string; question?: string | null; token: string; expiresIn?: number }>;
  searchLiveBtebResult: (payload: {
    rollNo: string;
    regNo: string;
    semester: string;
    examYear: string;
    curriculumCode: string;
    captchaToken: string;
    captchaAnswer: string;
  }) => Promise<{
    found: boolean;
    code?: string;
    message?: string;
    source?: string;
    rollNumber?: string;
    regNo?: string;
    officialData?: any;
    results?: ResultRecord[];
  }>;
  importBoardGazetteResults: (payload: {
    gazetteText: string;
    semester: string;
    department: string;
    regulation?: string;
    boardName?: string;
  }) => Promise<{ importedCount: number; semester: string; results: ResultRecord[] }>;
  updateUserProfile: (data: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    department?: string;
    semester?: string;
    session?: string;
    designation?: string;
    qualification?: string;
    officeRoom?: string;
    officeHours?: string;
    biography?: string;
    avatar?: string;
    guardianName?: string;
    guardianPhone?: string;
    bloodGroup?: string;
    rollNumber?: string;
    registrationNumber?: string;
  }) => void;

  // UI Controls
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  isQRModalOpen: boolean;
  setIsQRModalOpen: (open: boolean) => void;
  isNotifOpen: boolean;
  setIsNotifOpen: (open: boolean) => void;

  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<UserRole>('STUDENT');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<string>('dashboard_student');
  const currentUserUidRef = useRef<string | null>(null);

  // UI Preferences (only UI settings use localStorage)
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('academia_language');
      if (saved === 'BN' || saved === 'EN') return saved;
      return 'BN';
    } catch {
      return 'BN';
    }
  });

  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    try {
      const saved = localStorage.getItem('academia_color_mode');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
      return 'light';
    } catch {
      return 'light';
    }
  });

  const [accentColor, setAccentColor] = useState<AccentColor>(() => {
    try {
      const saved = localStorage.getItem('academia_accent_color');
      if (saved && ['indigo', 'emerald', 'blue', 'purple', 'amber'].includes(saved)) {
        return saved as AccentColor;
      }
      return 'indigo';
    } catch {
      return 'indigo';
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const savedMode = localStorage.getItem('academia_color_mode');
      if (savedMode === 'dark') return 'dark';
      if (savedMode === 'system') {
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      return 'light';
    } catch {
      return 'light';
    }
  });

  // Live Database State (Zero mock defaults)
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [departments, setDepartments] = useState<Department[]>(INITIAL_DEPARTMENTS);
  const [teachers, setTeachers] = useState<TeacherProfile[]>(INITIAL_TEACHERS);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>(() =>
    getAllBtebSubjectsAsCampusSubjects(INITIAL_DEPARTMENTS)
  );
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherClassAssignment[]>([]);
  const [pendingAttendanceTarget, setPendingAttendanceTarget] = useState<AttendanceTarget | null>(null);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [examSchedules, setExamSchedules] = useState<ExamScheduleItem[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [results, setResults] = useState<ResultRecord[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [systemLogs, setSystemLogs] = useState<SystemLog[]>([]);

  const [currentStudent, setCurrentStudent] = useState<StudentProfile>(DEFAULT_EMPTY_STUDENT);
  const [currentTeacher, setCurrentTeacher] = useState<TeacherProfile>(DEFAULT_EMPTY_TEACHER);
  const [principalUser, setPrincipalUser] = useState<TeacherProfile>(DEFAULT_EMPTY_PRINCIPAL);
  const [adminUser, setAdminUser] = useState<TeacherProfile>(DEFAULT_EMPTY_ADMIN);
  const [hodUser, setHodUser] = useState<TeacherProfile>(DEFAULT_EMPTY_HOD);
  const [institutionType, setInstitutionTypeState] = useState<InstitutionType>(() => loadLocalInstitutionType());
  const [systemSettings, setSystemSettings] = useState(() => ({
    ...DEFAULT_SYSTEM_SETTINGS,
    institutionType: loadLocalInstitutionType(),
    ...loadLocalCustomInstitution()
  }));

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Clean up any legacy domain/auth localStorage keys once on mount
  useEffect(() => {
    try {
      for (const key of STALE_LOCAL_STORAGE_KEYS) {
        localStorage.removeItem(key);
      }
    } catch { }
  }, []);

  // Sync dark theme & color mode to HTML root
  useEffect(() => {
    const getSystemDark = () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    const applyTheme = () => {
      const resolvedTheme: 'light' | 'dark' =
        colorMode === 'dark' ? 'dark' : colorMode === 'light' ? 'light' : getSystemDark() ? 'dark' : 'light';
      setTheme(resolvedTheme);
      document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
      document.documentElement.style.colorScheme = resolvedTheme;
      document.documentElement.setAttribute('data-color-mode', colorMode);
    };

    applyTheme();
    try { localStorage.setItem('academia_color_mode', colorMode); } catch { }

    if (colorMode === 'system' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => applyTheme();
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleChange);
        return () => mediaQuery.removeListener(handleChange);
      }
    }
  }, [colorMode]);

  useEffect(() => {
    try {
      localStorage.setItem('academia_language', language);
      document.documentElement.lang = language === 'BN' ? 'bn' : 'en';
    } catch { }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('academia_accent_color', accentColor);
      document.documentElement.setAttribute('data-accent', accentColor);
    } catch { }
  }, [accentColor]);

  const toggleTheme = () => {
    setColorMode(theme === 'dark' ? 'light' : 'dark');
  };

  const isBN = language === 'BN';
  const l = (bn: string, en: string) => (language === 'BN' ? bn : en);
  const t = (key: string) => getTranslation(key, language);

  const syncActiveProfilesFromUser = useCallback(
    (user: RegisteredUser, studentsList: StudentProfile[], teachersList: TeacherProfile[]) => {
      if (!user) return;
      const emailLower = (user.email || '').toLowerCase();
      const identLower = (user.identifier || '').toLowerCase();

      if (user.role === 'STUDENT') {
        const st = studentsList.find(
          s =>
            s.userId === user.id ||
            (emailLower && s.email && s.email.toLowerCase() === emailLower) ||
            (identLower && s.rollNumber && s.rollNumber.toLowerCase() === identLower)
        );
        if (st) {
          setCurrentStudent(st);
        } else {
          setCurrentStudent({
            ...DEFAULT_EMPTY_STUDENT,
            id: user.studentId || `std-${user.id}`,
            userId: user.id,
            name: user.name,
            email: user.email,
            rollNumber: user.identifier || '',
            department: user.department || DEFAULT_EMPTY_STUDENT.department,
            semester: user.semester || '1st Semester',
            session: user.session || DEFAULT_EMPTY_STUDENT.session,
            phone: user.phone || '',
            avatar: user.avatar || '',
          });
        }
      } else if (user.role === 'TEACHER') {
        const tc = teachersList.find(
          t => t.userId === user.id || (emailLower && t.email && t.email.toLowerCase() === emailLower)
        );
        if (tc) {
          setCurrentTeacher(tc);
        } else {
          setCurrentTeacher({
            ...DEFAULT_EMPTY_TEACHER,
            id: user.teacherId || `tch-${user.id}`,
            userId: user.id,
            name: user.name,
            email: user.email,
            designation: user.designation || 'Lecturer / শিক্ষক',
            department: user.department || '',
            phone: user.phone || '',
            avatar: user.avatar || '',
          });
        }
      } else if (user.role === 'HOD') {
        const tc = teachersList.find(
          t => t.userId === user.id || (emailLower && t.email && t.email.toLowerCase() === emailLower)
        );
        setHodUser(
          tc || {
            ...DEFAULT_EMPTY_HOD,
            id: user.teacherId || `tch-hod-${user.id}`,
            userId: user.id,
            name: user.name,
            email: user.email,
            department: user.department || '',
            designation: user.designation || `বিভাগীয় প্রধান (${user.department || 'Department'})`,
            phone: user.phone || '',
            avatar: user.avatar || '',
          }
        );
      } else if (user.role === 'PRINCIPAL') {
        const tc = teachersList.find(
          t => t.userId === user.id || (emailLower && t.email && t.email.toLowerCase() === emailLower)
        );
        setPrincipalUser(
          tc || {
            ...DEFAULT_EMPTY_PRINCIPAL,
            id: user.teacherId || `tch-pri-${user.id}`,
            userId: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone || '',
            avatar: user.avatar || '',
          }
        );
      } else if (user.role === 'ADMIN') {
        setAdminUser({
          ...DEFAULT_EMPTY_ADMIN,
          id: `tch-adm-${user.id}`,
          userId: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || '',
          avatar: user.avatar || '',
        });
      }

      // Also keep public principal/hod references synced if available in teachers list
      const anyPrincipal = teachersList.find(t => t.isPrincipal);
      if (anyPrincipal && user.role !== 'PRINCIPAL') {
        setPrincipalUser(prev => (prev.id === 'pri-empty' || !prev.name ? anyPrincipal : prev));
      }
      const anyHod = teachersList.find(t => t.isHOD);
      if (anyHod && user.role !== 'HOD') {
        setHodUser(prev => (prev.id === 'hod-empty' || !prev.name ? anyHod : prev));
      }
    },
    []
  );

  const refreshWorkspaceData = useCallback(async () => {
    try {
      const data = await apiFetch<any>('/api/bootstrap');
      if (Array.isArray(data.registeredUsers)) setRegisteredUsers(data.registeredUsers);
      const mergedTeachers = Array.isArray(data.teachers) && data.teachers.length > 0
        ? mergeTeachersWithStaticDefaults(data.teachers)
        : INITIAL_TEACHERS;
      if (Array.isArray(data.teachers) && data.teachers.length > 0) setTeachers(mergedTeachers);
      if (Array.isArray(data.students)) setStudents(data.students);
      if (Array.isArray(data.departments) && data.departments.length > 0) setDepartments(data.departments);
      if (Array.isArray(data.subjects) && data.subjects.length > 0) {
        setSubjects(data.subjects);
      } else {
        setSubjects(getAllBtebSubjectsAsCampusSubjects(data.departments || INITIAL_DEPARTMENTS));
      }
      if (Array.isArray(data.teacherAssignments)) setTeacherAssignments(data.teacherAssignments);
      if (Array.isArray(data.routines)) setRoutines(data.routines);
      if (Array.isArray(data.examSchedules)) setExamSchedules(data.examSchedules);
      if (Array.isArray(data.notices)) setNotices(data.notices);
      if (Array.isArray(data.assignments)) setAssignments(data.assignments);
      if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
      if (Array.isArray(data.materials)) setMaterials(data.materials);
      if (Array.isArray(data.attendanceRecords)) setAttendanceRecords(data.attendanceRecords);
      if (Array.isArray(data.results)) setResults(data.results);
      if (Array.isArray(data.fees)) setFees(data.fees);
      if (Array.isArray(data.leaveRequests)) setLeaveRequests(data.leaveRequests);
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.messages)) setMessages(data.messages);
      if (Array.isArray(data.notifications)) setNotifications(data.notifications);
      if (Array.isArray(data.systemLogs)) setSystemLogs(data.systemLogs);
      if (data.systemSettings && Object.keys(data.systemSettings).length > 0) {
        const localOverrides = loadLocalCustomInstitution();
        setSystemSettings(prev => ({ ...prev, ...data.systemSettings, ...localOverrides }));
      }
      if (data.currentUser) {
        currentUserUidRef.current = data.currentUser.id;
        setRole(data.currentUser.role);
        syncActiveProfilesFromUser(data.currentUser, data.students || [], mergedTeachers);
      }
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        setStoredAuthToken(null);
        setIsAuthenticated(false);
        currentUserUidRef.current = null;
      } else {
        console.warn('Could not sync workspace data:', err?.message || err);
      }
    }
  }, [syncActiveProfilesFromUser]);

  // Initial session check + public faculty directory preload on mount
  useEffect(() => {
    let mounted = true;
    const bootstrapSession = async () => {
      try {
        const [meRes, dirRes] = await Promise.allSettled([
          apiFetch<{ authenticated: boolean; user: RegisteredUser | null }>('/api/auth/me'),
          apiFetch<{ teachers: TeacherProfile[]; staffUsers: any[]; systemSettings: any }>('/api/public/directory')
        ]);

        if (!mounted) return;

        if (dirRes.status === 'fulfilled' && dirRes.value) {
          if (Array.isArray(dirRes.value.teachers) && dirRes.value.teachers.length > 0) {
            setTeachers(mergeTeachersWithStaticDefaults(dirRes.value.teachers));
          }
          if (dirRes.value.systemSettings) {
            const localOverrides = loadLocalCustomInstitution();
            setSystemSettings(prev => ({ ...prev, ...dirRes.value.systemSettings, ...localOverrides }));
          }
        }

        if (meRes.status === 'fulfilled' && meRes.value?.authenticated && meRes.value.user) {
          const authUser = meRes.value.user;
          currentUserUidRef.current = authUser.id;
          setRole(authUser.role);
          setActiveTab(getDefaultTabForRole(authUser.role));
          setIsAuthenticated(true);
          await refreshWorkspaceData();
        } else {
          if (
            meRes.status === 'fulfilled' ||
            meRes.reason?.status === 401 ||
            meRes.reason?.status === 403
          ) {
            setStoredAuthToken(null);
          }
          setIsAuthenticated(false);
        }
      } catch {
        if (mounted) {
          setStoredAuthToken(null);
          setIsAuthenticated(false);
        }
      } finally {
        if (mounted) setIsAuthChecking(false);
      }
    };

    bootstrapSession();
    return () => {
      mounted = false;
    };
  }, [refreshWorkspaceData]);

  // Live cross-user synchronization while authenticated (8s polling + window focus)
  useEffect(() => {
    if (!isAuthenticated) return;

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshWorkspaceData();
      }
    }, 8000);

    const handleFocus = () => {
      refreshWorkspaceData();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isAuthenticated, refreshWorkspaceData]);

  // ==================== AUTH ACTIONS ====================
  const login = async (
    selectedRole: UserRole,
    identifier: string,
    pass: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!identifier || !identifier.trim()) {
      return {
        success: false,
        message:
          language === 'BN'
            ? 'অনুগ্রহ করে আপনার রোল নম্বর অথবা ইমেইল এড্রেস লিখুন।'
            : 'Please enter your Roll Number or Email address.'
      };
    }
    if (!pass || !pass.trim()) {
      return {
        success: false,
        message:
          language === 'BN'
            ? 'অনুগ্রহ করে পাসওয়ার্ড প্রদান করুন।'
            : 'Please enter your password.'
      };
    }

    try {
      const res = await apiFetch<{ authenticated: boolean; token?: string; user: RegisteredUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          role: selectedRole,
          identifier: identifier.trim(),
          password: pass.trim()
        })
      });

      if (res.authenticated && res.user) {
        if (res.token) setStoredAuthToken(res.token);
        currentUserUidRef.current = res.user.id;
        setRole(res.user.role);
        setActiveTab(getDefaultTabForRole(res.user.role));
        syncActiveProfilesFromUser(res.user, students, teachers);
        setIsAuthenticated(true);
        await refreshWorkspaceData();
        return {
          success: true,
          message:
            language === 'BN'
              ? `স্বাগতম ${res.user.name}! লগইন সফল হয়েছে।`
              : `Welcome ${res.user.name}! Login successful.`
        };
      }
      return {
        success: false,
        message:
          (res as any)?.message ||
          (res as any)?.error ||
          (language === 'BN' ? 'লগইন সম্পন্ন করা যায়নি।' : 'Could not complete login.'),
      };
    } catch (err: any) {
      if (err?.code === 'ACCOUNT_SUSPENDED') {
        return {
          success: false,
          message:
            language === 'BN'
              ? 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে। প্রশাসনের সাথে যোগাযোগ করুন।'
              : 'Your account has been suspended. Please contact the administrator.'
        };
      }
      if (err?.code === 'INVALID_PASSWORD') {
        return {
          success: false,
          message:
            language === 'BN'
              ? 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।'
              : 'Invalid password! Please check your credentials and try again.'
        };
      }
      return {
        success: false,
        message:
          language === 'BN'
            ? `"${identifier}" নামে কোনো নিবন্ধিত অ্যাকাউন্ট পাওয়া যায়নি অথবা তথ্য সঠিক নয়।`
            : err?.message || `No registered account found for "${identifier}".`
      };
    }
  };

  const loginWithGoogle = async (googleUser: {
    idToken: string;
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
    role?: UserRole;
  }) => {
    const res = await apiFetch<{ authenticated: boolean; token?: string; user: RegisteredUser }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        idToken: googleUser.idToken,
        uid: googleUser.uid,
        email: googleUser.email,
        displayName: googleUser.displayName,
        photoURL: googleUser.photoURL,
        role: googleUser.role
      })
    });

    if (res.authenticated && res.user) {
      if (res.token) setStoredAuthToken(res.token);
      currentUserUidRef.current = res.user.id;
      setRole(res.user.role);
      setActiveTab(getDefaultTabForRole(res.user.role));
      syncActiveProfilesFromUser(res.user, students, teachers);
      setIsAuthenticated(true);
      await refreshWorkspaceData();
    }
  };

  const completeMobileGoogleExchange = async (params: {
    code: string;
    state: string;
    codeVerifier: string;
  }) => {
    const res = await apiFetch<{ authenticated: boolean; token?: string; user: RegisteredUser }>(
      '/api/auth/mobile-google-exchange',
      {
        method: 'POST',
        body: JSON.stringify({
          code: params.code,
          state: params.state,
          codeVerifier: params.codeVerifier
        })
      }
    );

    if (res.authenticated && res.user) {
      if (res.token) setStoredAuthToken(res.token);
      currentUserUidRef.current = res.user.id;
      setRole(res.user.role);
      setActiveTab(getDefaultTabForRole(res.user.role));
      syncActiveProfilesFromUser(res.user, students, teachers);
      setIsAuthenticated(true);
      await refreshWorkspaceData();
    }
  };

  const registerViaApi = async (
    payload: Record<string, any>,
    successMessageBn: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await apiFetch<{ authenticated: boolean; token?: string; user: RegisteredUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (res.authenticated && res.user) {
        if (res.token) setStoredAuthToken(res.token);
        currentUserUidRef.current = res.user.id;
        setRole(res.user.role);
        setActiveTab(getDefaultTabForRole(res.user.role));
        syncActiveProfilesFromUser(res.user, students, teachers);
        setIsAuthenticated(true);
        await refreshWorkspaceData();
        return { success: true, message: successMessageBn };
      }
      return {
        success: false,
        message: language === 'BN' ? 'রেজিস্ট্রেশন সম্পন্ন করা যায়নি।' : 'Registration could not be completed.'
      };
    } catch (err: any) {
      if (err?.code === 'DUPLICATE_USER') {
        return {
          success: false,
          message:
            language === 'BN'
              ? 'এই ইমেইল বা রোল নম্বর দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি করা আছে!'
              : 'An account with this email or roll number already exists!'
        };
      }
      return { success: false, message: err?.message || 'Registration failed.' };
    }
  };

  const registerStudent = async (data: {
    name: string;
    rollNumber: string;
    email: string;
    department: string;
    semester: string;
    session?: string;
    password: string;
    avatar?: string;
  }) => {
    if (!data.name || !data.rollNumber || !data.email || !data.password) {
      return {
        success: false,
        message: language === 'BN' ? 'অনুগ্রহ করে সকল প্রয়োজনীয় তথ্য পূরণ করুন।' : 'Please fill in all required fields.'
      };
    }
    return registerViaApi(
      {
        role: 'STUDENT',
        name: data.name,
        rollNumber: data.rollNumber,
        email: data.email,
        department: data.department,
        semester: data.semester,
        session: data.session,
        password: data.password,
        avatar: data.avatar
      },
      language === 'BN'
        ? `শিক্ষার্থী অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে! স্বাগতম ${data.name}।`
        : `Student account created successfully! Welcome, ${data.name}.`
    );
  };

  const registerTeacher = async (data: {
    name: string;
    email: string;
    designation: string;
    department: string;
    phone: string;
    password: string;
    avatar?: string;
  }) => {
    if (!data.name || !data.email || !data.password) {
      return {
        success: false,
        message: language === 'BN' ? 'অনুগ্রহ করে সকল প্রয়োজনীয় তথ্য পূরণ করুন।' : 'Please fill in all required fields.'
      };
    }
    return registerViaApi(
      {
        role: 'TEACHER',
        name: data.name,
        email: data.email,
        designation: data.designation,
        department: data.department,
        phone: data.phone,
        password: data.password,
        avatar: data.avatar
      },
      language === 'BN'
        ? `শিক্ষক অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে! স্বাগতম ${data.name}।`
        : `Teacher account created successfully! Welcome, ${data.name}.`
    );
  };

  const registerAdmin = async (data: {
    name: string;
    email: string;
    adminKey: string;
    password: string;
    avatar?: string;
  }) => {
    if (!data.name || !data.email || !data.password) {
      return {
        success: false,
        message: language === 'BN' ? 'অনুগ্রহ করে নাম, ইমেইল ও পাসওয়ার্ড প্রদান করুন।' : 'Please provide name, email, and password.'
      };
    }
    return registerViaApi(
      {
        role: 'ADMIN',
        name: data.name,
        email: data.email,
        adminKey: data.adminKey,
        password: data.password,
        avatar: data.avatar
      },
      language === 'BN'
        ? 'মাস্টার অ্যাডমিন অ্যাকাউন্ট তৈরি সম্পন্ন হয়েছে!'
        : 'Master Admin account created successfully!'
    );
  };

  const registerPrincipal = async (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    avatar?: string;
  }) => {
    if (!data.name || !data.email || !data.password) {
      return {
        success: false,
        message: language === 'BN' ? 'অনুগ্রহ করে নাম, ইমেইল ও পাসওয়ার্ড প্রদান করুন।' : 'Please provide name, email, and password.'
      };
    }
    return registerViaApi(
      {
        role: 'PRINCIPAL',
        name: data.name,
        email: data.email,
        phone: data.phone,
        password: data.password,
        avatar: data.avatar
      },
      language === 'BN'
        ? 'অধ্যক্ষ অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!'
        : 'Principal account created successfully!'
    );
  };

  const registerHOD = async (data: {
    name: string;
    email: string;
    department: string;
    password: string;
    avatar?: string;
  }) => {
    if (!data.name || !data.email || !data.password) {
      return {
        success: false,
        message: language === 'BN' ? 'অনুগ্রহ করে সকল তথ্য পূরণ করুন।' : 'Please fill in all required fields.'
      };
    }
    return registerViaApi(
      {
        role: 'HOD',
        name: data.name,
        email: data.email,
        department: data.department,
        password: data.password,
        avatar: data.avatar
      },
      language === 'BN'
        ? `বিভাগীয় প্রধান (HOD) অ্যাকাউন্ট তৈরি হয়েছে! স্বাগতম ${data.name}।`
        : `Department Head (HOD) account created! Welcome, ${data.name}.`
    );
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch { }
    setStoredAuthToken(null);
    currentUserUidRef.current = null;
    setIsAuthenticated(false);
    setCurrentStudent(DEFAULT_EMPTY_STUDENT);
    setCurrentTeacher(DEFAULT_EMPTY_TEACHER);
    setPrincipalUser(DEFAULT_EMPTY_PRINCIPAL);
    setAdminUser(DEFAULT_EMPTY_ADMIN);
    setHodUser(DEFAULT_EMPTY_HOD);
  };

  // ==================== SYSTEM SETTINGS & USER MANAGEMENT ====================
  const setInstitutionType = (type: InstitutionType) => {
    setInstitutionTypeState(type);
    setSystemSettings(prev => ({ ...prev, institutionType: type }));
    try {
      localStorage.setItem(INSTITUTION_TYPE_STORAGE_KEY, type);
    } catch { }
  };

  const updateSystemSettings = (newSettings: Partial<typeof DEFAULT_SYSTEM_SETTINGS>) => {
    setSystemSettings(prev => ({ ...prev, ...newSettings }));
    const { institutionType: nextType, ...dbSafeSettings } = newSettings;
    if (nextType) {
      setInstitutionType(nextType);
    }
    if (Object.keys(dbSafeSettings).length > 0) {
      apiFetch('/api/settings', {
        method: 'POST',
        body: JSON.stringify(dbSafeSettings)
      })
        .then(() => refreshWorkspaceData())
        .catch(e => console.warn('DB settings sync error:', e));
    }
  };

  const applyInstitutionProfile = (profile: Partial<typeof DEFAULT_SYSTEM_SETTINGS>) => {
    const nextType = profile.institutionType || institutionType;
    if (profile.institutionType) {
      setInstitutionType(profile.institutionType);
    }
    const cleanProfile: Partial<typeof DEFAULT_SYSTEM_SETTINGS> = {
      ...profile,
      institutionType: nextType
    };
    try {
      const existing = loadLocalCustomInstitution();
      localStorage.setItem(
        CUSTOM_INSTITUTION_STORAGE_KEY,
        JSON.stringify({ ...existing, ...cleanProfile })
      );
    } catch { }
    setSystemSettings(prev => ({ ...prev, ...cleanProfile }));
    if (isAuthenticated && role === 'ADMIN') {
      const { institutionType: _ignored, ...dbFields } = cleanProfile;
      if (Object.keys(dbFields).length > 0) {
        apiFetch('/api/settings', {
          method: 'POST',
          body: JSON.stringify(dbFields)
        }).catch(e => console.warn('DB settings sync error:', e));
      }
    }
  };

  const resetInstitutionProfile = () => {
    try {
      localStorage.removeItem(CUSTOM_INSTITUTION_STORAGE_KEY);
    } catch { }
    setSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, institutionType });
  };

  const toggleFeature = (featureKey: keyof typeof DEFAULT_SYSTEM_SETTINGS) => {
    const nextVal = !systemSettings[featureKey];
    updateSystemSettings({ [featureKey]: nextVal });
  };

  const updateUserRole = (userId: string, newRole: UserRole) => {
    setRegisteredUsers(prev => prev.map(u => (u.id === userId ? { ...u, role: newRole } : u)));
    apiFetch(`/api/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: newRole })
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB role update error:', e));
  };

  const toggleUserStatus = (userId: string) => {
    setRegisteredUsers(prev =>
      prev.map(u =>
        u.id === userId ? { ...u, status: u.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' } : u
      )
    );
    apiFetch(`/api/users/${encodeURIComponent(userId)}/status`, { method: 'PATCH' })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB status update error:', e));
  };

  const resetUserPassword = (userId: string, newPass: string) => {
    apiFetch(`/api/users/${encodeURIComponent(userId)}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password: newPass })
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB password reset error:', e));
  };

  const resetToDemoData = async () => {
    try {
      await apiFetch('/api/system/reset', { method: 'POST' });
    } catch (e) {
      console.warn('Reset error:', e);
    }
    setRegisteredUsers([]);
    setStudents([]);
    setTeachers([]);
    setNotices([]);
    setRoutines([]);
    setAssignments([]);
    setSubmissions([]);
    setMaterials([]);
    setAttendanceRecords([]);
    setResults([]);
    setFees([]);
    setLeaveRequests([]);
    setEvents([]);
    setMessages([]);
    setNotifications([]);
    setSystemLogs([]);
    setAdminUser(DEFAULT_EMPTY_ADMIN);
    setPrincipalUser(DEFAULT_EMPTY_PRINCIPAL);
    setHodUser(DEFAULT_EMPTY_HOD);
    setCurrentStudent(DEFAULT_EMPTY_STUDENT);
    setCurrentTeacher(DEFAULT_EMPTY_TEACHER);
    setStoredAuthToken(null);
    setIsAuthenticated(false);
    setSystemSettings(DEFAULT_SYSTEM_SETTINGS);
  };

  const exportUsersExcel = () => exportRegisteredUsersExcel(registeredUsers);
  const exportUsersPDF = () => exportRegisteredUsersPDF(registeredUsers);
  const downloadSlipPDF = (userObj: any) => downloadRegistrationSlipPDF(userObj);

  const deleteRegisteredUser = (id: string) => {
    const target = registeredUsers.find(u => u.id === id);
    setRegisteredUsers(prev => prev.filter(u => u.id !== id));

    apiFetch(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(e => console.warn(e));

    if (target) {
      if (target.role === 'TEACHER' || target.teacherId) {
        setTeachers(prev => prev.filter(t => t.userId !== id && t.email.toLowerCase() !== target.email.toLowerCase()));
        if (target.teacherId) {
          apiFetch(`/api/teachers/${encodeURIComponent(target.teacherId)}`, { method: 'DELETE' }).catch(e =>
            console.warn(e)
          );
        }
      }
      if (target.role === 'STUDENT' || target.studentId) {
        setStudents(prev => prev.filter(s => s.userId !== id && s.email.toLowerCase() !== target.email.toLowerCase()));
        if (target.studentId) {
          apiFetch(`/api/students/${encodeURIComponent(target.studentId)}`, { method: 'DELETE' }).catch(e =>
            console.warn(e)
          );
        }
      }
    }
  };

  // ==================== STUDENT CRUD ====================
  const addStudent = (stData: Omit<StudentProfile, 'id'>) => {
    const nowTs = Date.now();
    const newId = `std-${nowTs}`;
    const newUserId = stData.userId || `u-std-${nowTs}`;
    const newStudent: StudentProfile = {
      ...stData,
      id: newId,
      userId: newUserId
    };
    setStudents(prev => [newStudent, ...prev]);

    apiFetch('/api/students', {
      method: 'POST',
      body: JSON.stringify(newStudent)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB student save error:', e));
  };

  const updateStudent = (updated: StudentProfile) => {
    setStudents(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    apiFetch('/api/students', {
      method: 'POST',
      body: JSON.stringify(updated)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB student update error:', e));
  };

  const deleteStudent = (id: string) => {
    const target = students.find(s => s.id === id);
    setStudents(prev => prev.filter(s => s.id !== id));
    apiFetch(`/api/students/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(e => console.warn(e));
    if (target?.userId) {
      apiFetch(`/api/users/${encodeURIComponent(target.userId)}`, { method: 'DELETE' })
        .then(() => refreshWorkspaceData())
        .catch(e => console.warn(e));
    }
  };

  // ==================== TEACHER CRUD ====================
  const addTeacher = (tchData: Omit<TeacherProfile, 'id'> & { password?: string }) => {
    const nowTs = Date.now();
    const newId = `tch-${nowTs}`;
    const newUserId = tchData.userId || `u-tch-${nowTs}`;
    const newTeacher: TeacherProfile = {
      ...tchData,
      id: newId,
      userId: newUserId
    };
    setTeachers(prev => [newTeacher, ...prev]);

    if (newTeacher.isPrincipal) setPrincipalUser(newTeacher);
    if (newTeacher.isHOD) setHodUser(newTeacher);

    apiFetch('/api/teachers', {
      method: 'POST',
      body: JSON.stringify(newTeacher)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB teacher save error:', e));
  };

  const updateTeacher = (updated: TeacherProfile & { password?: string }) => {
    setTeachers(prev => prev.map(t => (t.id === updated.id ? updated : t)));
    if (updated.isPrincipal || updated.id === principalUser.id) {
      setPrincipalUser(prev => ({ ...prev, ...updated }));
    }
    if (updated.isHOD || updated.id === hodUser.id) {
      setHodUser(prev => ({ ...prev, ...updated }));
    }

    apiFetch('/api/teachers', {
      method: 'POST',
      body: JSON.stringify(updated)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB teacher update error:', e));
  };

  const deleteTeacher = (id: string) => {
    const target = teachers.find(t => t.id === id);
    setTeachers(prev => prev.filter(t => t.id !== id));
    apiFetch(`/api/teachers/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(e => console.warn(e));
    if (target?.userId) {
      apiFetch(`/api/users/${encodeURIComponent(target.userId)}`, { method: 'DELETE' })
        .then(() => refreshWorkspaceData())
        .catch(e => console.warn(e));
    }
  };

  // ==================== NOTICES ====================
  const addNotice = (ntc: Omit<Notice, 'id' | 'publishDate'>) => {
    const newNotice: Notice = {
      ...ntc,
      id: `ntc-${Date.now()}`,
      publishDate: new Date().toISOString().split('T')[0]
    };
    setNotices(prev => [newNotice, ...prev]);
    apiFetch('/api/notices', {
      method: 'POST',
      body: JSON.stringify(newNotice)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB notice save error:', e));
  };

  const deleteNotice = (id: string) => {
    setNotices(prev => prev.filter(n => n.id !== id));
    apiFetch(`/api/notices/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(e => console.warn(e));
  };

  // ==================== ASSIGNMENTS & SUBMISSIONS ====================
  const addAssignment = async (asg: Omit<Assignment, 'id' | 'createdAt'>) => {
    const newAsg: Assignment = {
      ...asg,
      id: `asg-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setAssignments(prev => [newAsg, ...prev]);
    try {
      await apiFetch('/api/assignments', {
        method: 'POST',
        body: JSON.stringify(newAsg)
      });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB assignment save error:', e);
      throw e;
    }
  };

  const deleteAssignment = async (id: string) => {
    setAssignments(prev => prev.filter(a => a.id !== id));
    setSubmissions(prev => prev.filter(s => s.assignmentId !== id));
    try {
      await apiFetch(`/api/assignments/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB assignment delete error:', e);
      throw e;
    }
  };

  const submitAssignment = async (
    assignmentId: string,
    fileName: string,
    fileSize?: string,
    fileUrl?: string
  ) => {
    const newSubmission: AssignmentSubmission = {
      id: `subm-${Date.now()}`,
      assignmentId,
      studentId: currentStudent.id,
      studentName: currentStudent.name,
      rollNumber: currentStudent.rollNumber,
      submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      fileName,
      fileSize: fileSize || 'Attached File',
      fileUrl: fileUrl || '#',
      status: 'SUBMITTED'
    };
    setSubmissions(prev => [newSubmission, ...prev]);
    try {
      await apiFetch('/api/submissions', {
        method: 'POST',
        body: JSON.stringify(newSubmission)
      });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB submission save error:', e);
      throw e;
    }
  };

  const gradeSubmission = async (submissionId: string, marks: number, feedback: string) => {
    setSubmissions(prev =>
      prev.map(sub =>
        sub.id === submissionId
          ? { ...sub, marksObtained: marks, teacherFeedback: feedback, status: 'GRADED' }
          : sub
      )
    );
    try {
      await apiFetch(`/api/submissions/${encodeURIComponent(submissionId)}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ marksObtained: marks, teacherFeedback: feedback })
      });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB grade submission error:', e);
      throw e;
    }
  };

  // ==================== STUDY MATERIALS ====================
  const addMaterial = (matData: Omit<StudyMaterial, 'id' | 'uploadedAt'>) => {
    const newMat: StudyMaterial = {
      ...matData,
      id: `mat-${Date.now()}`,
      uploadedAt: new Date().toISOString().split('T')[0]
    };
    setMaterials(prev => [newMat, ...prev]);
    apiFetch('/api/materials', {
      method: 'POST',
      body: JSON.stringify(newMat)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB material save error:', e));
  };

  const deleteMaterial = (id: string) => {
    setMaterials(prev => prev.filter(m => m.id !== id));
    apiFetch(`/api/materials/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(e => console.warn(e));
  };

  // ==================== TEACHER CLASS ASSIGNMENTS ====================
  const openAttendanceForClass = (target: AttendanceTarget) => {
    setPendingAttendanceTarget(target);
    const nextTab = role === 'ADMIN' ? 'attendance_admin' : 'attendance_teacher';
    setActiveTab(nextTab);
  };

  const clearPendingAttendanceTarget = () => {
    setPendingAttendanceTarget(null);
  };

  const fetchTeacherAllocations = async (filters?: {
    department?: string;
    semester?: string;
    teacherId?: string;
    shift?: string;
    section?: string;
    group?: string;
    isConfirmed?: string;
    search?: string;
  }): Promise<TeacherClassAssignment[]> => {
    const params = new URLSearchParams();
    if (filters?.department && filters.department !== 'ALL') params.set('department', filters.department);
    if (filters?.semester && filters.semester !== 'ALL') params.set('semester', filters.semester);
    if (filters?.teacherId) params.set('teacherId', filters.teacherId);
    if (filters?.shift && filters.shift !== 'ALL') params.set('shift', filters.shift);
    if (filters?.section && filters.section !== 'ALL') params.set('section', filters.section);
    if (filters?.group && filters.group !== 'ALL') params.set('group', filters.group);
    if (filters?.isConfirmed) params.set('isConfirmed', filters.isConfirmed);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    const list = await apiFetch<TeacherClassAssignment[]>(
      `/api/teacher-assignments${qs ? `?${qs}` : ''}`
    );
    if (!qs) {
      setTeacherAssignments(Array.isArray(list) ? list : []);
    }
    return Array.isArray(list) ? list : [];
  };

  const saveTeacherAssignment = async (
    payload: Omit<TeacherClassAssignment, 'id' | 'updatedAt'>
  ): Promise<TeacherClassAssignment> => {
    const saved = await apiFetch<TeacherClassAssignment>('/api/teacher-assignments', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setTeacherAssignments(prev => {
      const rest = prev.filter(item => item.id !== saved.id);
      return [saved, ...rest];
    });
    return saved;
  };

  const updateTeacherAssignment = async (
    id: string,
    payload: Partial<Omit<TeacherClassAssignment, 'id' | 'updatedAt'>>
  ): Promise<TeacherClassAssignment> => {
    const saved = await apiFetch<TeacherClassAssignment>(
      `/api/teacher-assignments/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload)
      }
    );
    setTeacherAssignments(prev => prev.map(item => (item.id === id ? saved : item)));
    return saved;
  };

  const toggleConfirmTeacherAssignment = async (
    id: string,
    isConfirmed: boolean
  ): Promise<TeacherClassAssignment> => {
    const saved = await apiFetch<TeacherClassAssignment>(
      `/api/teacher-assignments/${encodeURIComponent(id)}/confirm`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isConfirmed })
      }
    );
    setTeacherAssignments(prev => prev.map(item => (item.id === id ? saved : item)));
    return saved;
  };

  const deleteTeacherAssignment = async (id: string): Promise<void> => {
    await apiFetch(`/api/teacher-assignments/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    setTeacherAssignments(prev => prev.filter(item => item.id !== id));
  };

  // ==================== ATTENDANCE ====================
  const fetchAttendanceRecords = useCallback(async (filters?: {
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
  }): Promise<AttendanceRecord[]> => {
    const params = new URLSearchParams();
    if (filters?.department && filters.department !== 'ALL') params.set('department', filters.department);
    if (filters?.semester && filters.semester !== 'ALL') params.set('semester', filters.semester);
    if (filters?.subjectCode) params.set('subjectCode', filters.subjectCode);
    if (filters?.subjectName) params.set('subjectName', filters.subjectName);
    if (filters?.subjectKey) params.set('subjectKey', filters.subjectKey);
    if (filters?.section && filters.section !== 'ALL') params.set('section', filters.section);
    if (filters?.date) params.set('date', filters.date);
    if (filters?.fromDate) params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params.set('toDate', filters.toDate);
    if (filters?.teacherId) params.set('teacherId', filters.teacherId);
    const qs = params.toString();
    const list = await apiFetch<AttendanceRecord[]>(`/api/attendance${qs ? `?${qs}` : ''}`);
    const safeList = Array.isArray(list) ? list : [];
    if (!qs) {
      setAttendanceRecords(safeList);
    }
    return safeList;
  }, []);

  const fetchAttendanceDates = useCallback(async (filters: {
    department?: string;
    semester?: string;
    subjectCode?: string;
    subjectName?: string;
    subjectKey?: string;
    section?: string;
  }): Promise<AttendanceDateSummary[]> => {
    const params = new URLSearchParams();
    if (filters.department && filters.department !== 'ALL') params.set('department', filters.department);
    if (filters.semester && filters.semester !== 'ALL') params.set('semester', filters.semester);
    if (filters.subjectCode) params.set('subjectCode', filters.subjectCode);
    if (filters.subjectName) params.set('subjectName', filters.subjectName);
    if (filters.subjectKey) params.set('subjectKey', filters.subjectKey);
    if (filters.section && filters.section !== 'ALL') params.set('section', filters.section);
    const qs = params.toString();
    const list = await apiFetch<AttendanceDateSummary[]>(`/api/attendance/dates${qs ? `?${qs}` : ''}`);
    return Array.isArray(list) ? list : [];
  }, []);

  const addAttendance = useCallback(async (records: Omit<AttendanceRecord, 'id'>[]): Promise<AttendanceSaveResult> => {
    const res = await apiFetch<AttendanceSaveResult | AttendanceRecord[]>('/api/attendance', {
      method: 'POST',
      body: JSON.stringify(records)
    });

    const savedRecords: AttendanceRecord[] = Array.isArray(res)
      ? res
      : Array.isArray(res?.records)
        ? res.records
        : [];
    const createdCount = Array.isArray(res) ? savedRecords.length : Number(res?.createdCount ?? 0);
    const updatedCount = Array.isArray(res) ? 0 : Number(res?.updatedCount ?? 0);

    const savedKeys = new Set(savedRecords.map(r => r.attendanceKey || r.id));
    const savedIds = new Set(savedRecords.map(r => r.id));
    setAttendanceRecords(prev => [
      ...savedRecords,
      ...prev.filter(item => !savedIds.has(item.id) && !(item.attendanceKey && savedKeys.has(item.attendanceKey)))
    ]);

    refreshWorkspaceData().catch(e => console.warn('Workspace refresh after attendance error:', e));

    return {
      records: savedRecords,
      total: savedRecords.length,
      createdCount,
      updatedCount,
    };
  }, [refreshWorkspaceData]);

  // ==================== LEAVE REQUESTS ====================
  const addLeaveRequest = (req: Omit<LeaveRequest, 'id' | 'status' | 'appliedDate'>) => {
    const newReq: LeaveRequest = {
      ...req,
      id: `lv-${Date.now()}`,
      status: 'PENDING',
      appliedDate: new Date().toISOString().split('T')[0]
    };
    setLeaveRequests(prev => [newReq, ...prev]);
    apiFetch('/api/leaves', {
      method: 'POST',
      body: JSON.stringify(newReq)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB leave submit error:', e));
  };

  const updateLeaveStatus = (id: string, status: 'APPROVED' | 'REJECTED', remark?: string) => {
    setLeaveRequests(prev =>
      prev.map(l => (l.id === id ? { ...l, status, adminRemark: remark } : l))
    );
    apiFetch(`/api/leaves/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, remark })
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB leave status error:', e));
  };

  // ==================== CHAT & NOTIFICATIONS ====================
  const sendChatMessage = (receiverId: string, messageText: string) => {
    const sender =
      role === 'ADMIN'
        ? adminUser
        : role === 'PRINCIPAL'
          ? principalUser
          : role === 'HOD'
            ? hodUser
            : role === 'TEACHER'
              ? currentTeacher
              : currentStudent;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: sender.id,
      senderName: sender.name,
      senderAvatar: sender.avatar,
      senderRole: role,
      receiverId,
      message: messageText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: true
    };
    setMessages(prev => [...prev, newMsg]);
    apiFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify(newMsg)
    }).catch(e => console.warn('DB chat save error:', e));
  };

  const markNotificationRead = (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }).catch(e => console.warn(e));
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    apiFetch('/api/notifications', { method: 'DELETE' }).catch(e => console.warn(e));
  };

  const sendPushNotification = (title: string, message: string, targetRole: 'ALL' | 'STUDENT' | 'TEACHER') => {
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      title,
      message: `[Broadcast - ${targetRole}] ${message}`,
      type: 'general',
      timestamp: 'Just now',
      read: false
    };
    setNotifications(prev => [newNotif, ...prev]);
    apiFetch('/api/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify({ title, message: newNotif.message, targetRole })
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB broadcast error:', e));
  };

  // ==================== FEES, ROUTINES & SELF PROFILE ====================
  const payFee = async (feeId: string, receiptNo?: string) => {
    setFees(prev =>
      prev.map(f =>
        f.id === feeId
          ? {
            ...f,
            status: 'PAID',
            paidDate: new Date().toISOString().split('T')[0],
            receiptNo: receiptNo || f.receiptNo || `VRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
          }
          : f
      )
    );
    await apiFetch(`/api/fees/${encodeURIComponent(feeId)}/pay`, {
      method: 'PATCH',
      body: JSON.stringify(receiptNo ? { receiptNo } : {})
    });
    await refreshWorkspaceData();
  };

  const upsertFeeRecord = async (payload: {
    id?: string;
    studentId?: string;
    studentName?: string;
    rollNumber?: string;
    department?: string;
    semester: string;
    title: string;
    feeType?: 'SEMESTER_FEE' | 'FORM_FILLUP';
    amount: number;
    dueDate: string;
    status: 'PAID' | 'PENDING' | 'OVERDUE';
    paidDate?: string;
    receiptNo?: string;
  }) => {
    const saved = await apiFetch<FeeRecord>('/api/fees', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    await refreshWorkspaceData();
    return saved;
  };

  const bulkAssignFeeRecords = async (payload: {
    semester: string;
    department: string;
    title: string;
    amount: number;
    dueDate: string;
    status: 'PAID' | 'PENDING' | 'OVERDUE';
  }) => {
    const res = await apiFetch<{ count: number; fees: FeeRecord[] }>('/api/fees/bulk-assign', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    await refreshWorkspaceData();
    return { count: res.count };
  };

  const submitOwnFeeProof = async (payload: {
    category: 'SEMESTER_FEE' | 'FORM_FILLUP';
    semester: string;
    amount: number;
    receiptNo: string;
    paidDate?: string;
  }) => {
    const saved = await apiFetch<FeeRecord>('/api/fees/self-submit', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    await refreshWorkspaceData();
    return saved;
  };

  const deleteFeeRecordItem = async (id: string) => {
    setFees(prev => prev.filter(f => f.id !== id));
    await apiFetch(`/api/fees/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshWorkspaceData();
  };

  const addRoutineItem = async (item: Omit<RoutineItem, 'id'>) => {
    const newItem: RoutineItem = {
      ...item,
      id: `rt-${Date.now()}`
    };
    setRoutines(prev => [...prev, newItem]);
    try {
      await apiFetch('/api/routines', {
        method: 'POST',
        body: JSON.stringify(newItem)
      });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB routine save error:', e);
      throw e;
    }
  };

  const deleteRoutineItem = async (id: string) => {
    setRoutines(prev => prev.filter(r => r.id !== id));
    try {
      await apiFetch(`/api/routines/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB routine delete error:', e);
      throw e;
    }
  };

  const addSubject = async (item: Omit<Subject, 'id'>): Promise<Subject> => {
    const newItem: Subject = {
      ...item,
      id: `sub-${Date.now()}`
    };
    setSubjects(prev => [...prev, newItem]);
    const saved = await apiFetch<Subject>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(newItem)
    });
    await refreshWorkspaceData();
    return saved;
  };

  const deleteSubject = async (id: string) => {
    setSubjects(prev => prev.filter(s => s.id !== id));
    await apiFetch(`/api/subjects/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshWorkspaceData();
  };

  const addExamScheduleItem = async (item: Omit<ExamScheduleItem, 'id'>) => {
    const newExam: ExamScheduleItem = {
      ...item,
      id: `exm-${Date.now()}`
    };
    setExamSchedules(prev => [newExam, ...prev]);
    try {
      await apiFetch('/api/exam-schedules', {
        method: 'POST',
        body: JSON.stringify({
          ...newExam,
          examDate: newExam.date
        })
      });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB exam schedule save error:', e);
      throw e;
    }
  };

  const deleteExamScheduleItem = async (id: string) => {
    setExamSchedules(prev => prev.filter(ex => ex.id !== id));
    try {
      await apiFetch(`/api/exam-schedules/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB exam schedule delete error:', e);
      throw e;
    }
  };

  const publishResult = async (payload: {
    studentId?: string;
    studentName: string;
    rollNumber: string;
    department: string;
    semester: string;
    subjectResults?: ResultRecord['subjectResults'];
    gpa?: number;
    replaceSubjects?: boolean;
  }): Promise<ResultRecord> => {
    const saved = await apiFetch<ResultRecord>('/api/results', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    await refreshWorkspaceData();
    return saved;
  };

  const deleteResult = async (id: string) => {
    setResults(prev => prev.filter(r => r.id !== id));
    try {
      await apiFetch(`/api/results/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshWorkspaceData();
    } catch (e) {
      console.warn('DB result delete error:', e);
      throw e;
    }
  };

  const lookupBoardResultByRoll = useCallback(
    async (rollNumber: string, semester?: string, regulation?: string) => {
      return apiFetch<{
        rollNumber: string;
        regulation: string;
        semester: string;
        found: boolean;
        results: ResultRecord[];
        portalUrl: string;
        portalReachable: boolean;
        requiresCaptcha: boolean;
      }>('/api/board-results/fetch', {
        method: 'POST',
        body: JSON.stringify({ rollNumber, semester, regulation })
      });
    },
    []
  );

  const fetchBtebCurriculums = useCallback(async () => {
    return apiFetch<Array<{ curriculumCode: string; curriculumName: string; totalSemesters: number }>>(
      '/api/board-results/curriculums'
    );
  }, []);

  const fetchBtebCaptcha = useCallback(async () => {
    return apiFetch<{ image: string; question?: string | null; token: string; expiresIn?: number }>(
      '/api/board-results/captcha'
    );
  }, []);

  const searchLiveBtebResult = useCallback(
    async (payload: {
      rollNo: string;
      regNo: string;
      semester: string;
      examYear: string;
      curriculumCode: string;
      captchaToken: string;
      captchaAnswer: string;
    }) => {
      const res = await apiFetch<{
        found: boolean;
        code?: string;
        message?: string;
        source?: string;
        rollNumber?: string;
        regNo?: string;
        officialData?: any;
        results?: ResultRecord[];
      }>('/api/board-results/live-search', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (res.found && isAuthenticated) {
        await refreshWorkspaceData();
      }
      return res;
    },
    [isAuthenticated, refreshWorkspaceData]
  );

  const importBoardGazetteResults = async (payload: {
    gazetteText: string;
    semester: string;
    department: string;
    regulation?: string;
    boardName?: string;
  }) => {
    const res = await apiFetch<{ importedCount: number; semester: string; results: ResultRecord[] }>(
      '/api/board-results/import-gazette',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
    await refreshWorkspaceData();
    return res;
  };

  const updateUserProfile = (data: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    department?: string;
    semester?: string;
    session?: string;
    designation?: string;
    qualification?: string;
    officeRoom?: string;
    officeHours?: string;
    biography?: string;
    avatar?: string;
    guardianName?: string;
    guardianPhone?: string;
    bloodGroup?: string;
    rollNumber?: string;
    registrationNumber?: string;
  }) => {
    if (role === 'STUDENT') {
      const updatedStudent: StudentProfile = { ...currentStudent, ...data };
      setCurrentStudent(updatedStudent);
      setStudents(prev => prev.map(s => (s.id === updatedStudent.id ? updatedStudent : s)));
    } else if (role === 'TEACHER') {
      const updatedTeacher: TeacherProfile = { ...currentTeacher, ...data };
      setCurrentTeacher(updatedTeacher);
      setTeachers(prev => prev.map(t => (t.id === updatedTeacher.id ? updatedTeacher : t)));
    } else if (role === 'HOD') {
      setHodUser(prev => ({ ...prev, ...data }));
    } else if (role === 'PRINCIPAL') {
      setPrincipalUser(prev => ({ ...prev, ...data }));
    } else if (role === 'ADMIN') {
      setAdminUser(prev => ({ ...prev, ...data }));
    }

    apiFetch('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(data)
    })
      .then(() => refreshWorkspaceData())
      .catch(e => console.warn('DB profile update error:', e));
  };

  return (
    <AppContext.Provider
      value={{
        role,
        setRole,
        isAuthenticated,
        isAuthChecking,
        activeTab,
        setActiveTab,
        theme,
        toggleTheme,
        language,
        setLanguage,
        registeredUsers,
        login,
        loginWithGoogle,
        completeMobileGoogleExchange,
        registerStudent,
        registerTeacher,
        registerAdmin,
        registerPrincipal,
        registerHOD,
        deleteRegisteredUser,
        updateUserRole,
        toggleUserStatus,
        resetUserPassword,
        exportUsersExcel,
        exportUsersPDF,
        downloadSlipPDF,
        logout,
        refreshWorkspaceData,
        institutionType,
        setInstitutionType,
        applyInstitutionProfile,
        resetInstitutionProfile,
        systemSettings,
        updateSystemSettings,
        toggleFeature,
        resetToDemoData,
        departments,
        teachers,
        students,
        subjects,
        teacherAssignments,
        routines,
        examSchedules,
        notices,
        assignments,
        submissions,
        materials,
        attendanceRecords,
        results,
        fees,
        leaveRequests,
        events,
        messages,
        notifications,
        systemLogs,
        currentStudent,
        currentTeacher,
        principalUser,
        adminUser,
        hodUser,
        addStudent,
        updateStudent,
        deleteStudent,
        addTeacher,
        updateTeacher,
        deleteTeacher,
        addNotice,
        deleteNotice,
        addAssignment,
        deleteAssignment,
        submitAssignment,
        gradeSubmission,
        addMaterial,
        deleteMaterial,
        addAttendance,
        fetchAttendanceRecords,
        fetchAttendanceDates,
        pendingAttendanceTarget,
        openAttendanceForClass,
        clearPendingAttendanceTarget,
        fetchTeacherAllocations,
        saveTeacherAssignment,
        updateTeacherAssignment,
        toggleConfirmTeacherAssignment,
        deleteTeacherAssignment,
        addLeaveRequest,
        updateLeaveStatus,
        sendChatMessage,
        markNotificationRead,
        clearAllNotifications,
        sendPushNotification,
        payFee,
        upsertFeeRecord,
        bulkAssignFeeRecords,
        submitOwnFeeProof,
        deleteFeeRecordItem,
        addRoutineItem,
        deleteRoutineItem,
        addSubject,
        deleteSubject,
        addExamScheduleItem,
        deleteExamScheduleItem,
        publishResult,
        deleteResult,
        lookupBoardResultByRoll,
        fetchBtebCurriculums,
        fetchBtebCaptcha,
        searchLiveBtebResult,
        importBoardGazetteResults,
        updateUserProfile,
        isSearchOpen,
        setIsSearchOpen,
        isQRModalOpen,
        setIsQRModalOpen,
        isNotifOpen,
        setIsNotifOpen,
        colorMode,
        setColorMode,
        accentColor,
        setAccentColor,
        isBN,
        l,
        t,
        searchQuery,
        setSearchQuery
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
