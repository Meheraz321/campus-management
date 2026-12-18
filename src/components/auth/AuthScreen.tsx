import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types';
import { PublicFacultyDirectory } from '../common/PublicFacultyDirectory';
import { BoardResultLookupPanel } from '../common/BoardResultLookupPanel';
import { auth, googleAuthProvider } from '../../lib/firebase.ts';
import { signInWithPopup, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import {
  GraduationCap,
  UserCheck,
  Shield,
  ShieldCheck,
  Lock,
  Mail,
  User as UserIcon,
  Building2,
  KeyRound,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Moon,
  Sun,
  Globe,
  School,
  Phone,
  Award,
  FileSpreadsheet,
  FileText,
  Download,
  Users,
  Sparkles
} from 'lucide-react';

export const AuthScreen: React.FC = () => {
  const {
    login,
    registerStudent,
    registerTeacher,
    registerAdmin,
    registerPrincipal,
    registerHOD,
    exportUsersExcel,
    exportUsersPDF,
    downloadSlipPDF,
    theme,
    toggleTheme,
    language,
    setLanguage,
    isBN,
    departments,
    loginWithGoogle
  } = useApp();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');
  const selectedRoleRef = useRef<UserRole>(selectedRole);
  useEffect(() => {
    selectedRoleRef.current = selectedRole;
  }, [selectedRole]);

  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [showPassword, setShowPassword] = useState(false);
  const [showPublicDirectory, setShowPublicDirectory] = useState(false);
  const [showPublicResults, setShowPublicResults] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string; userObj?: any; openInNewTabUrl?: string } | null>(null);

  const completeFirebaseUserLogin = async (firebaseUser: {
    getIdToken: () => Promise<string>;
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  }) => {
    const idToken = await firebaseUser.getIdToken();
    await loginWithGoogle({
      idToken,
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: firebaseUser.displayName,
      photoURL: firebaseUser.photoURL,
      role: selectedRoleRef.current
    });
  };

  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;
        setIsGoogleLoading(true);
        await completeFirebaseUserLogin(result.user);
      })
      .catch((err: any) => {
        if (!active) return;
        console.warn('Google redirect sign-in notice:', err?.code || err?.message);
        setFeedback({
          type: 'error',
          message:
            language === 'BN'
              ? 'গুগল সাইন-ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Google Sign-In could not be completed. Please try again.'
        });
      })
      .finally(() => {
        if (active) setIsGoogleLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    try {
      setIsGoogleLoading(true);
      const result = await signInWithPopup(auth, googleAuthProvider);
      if (result.user) {
        await completeFirebaseUserLogin(result.user);
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-blocked') {
        const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
        if (!isInIframe) {
          try {
            await signInWithRedirect(auth, googleAuthProvider);
            return;
          } catch (redirectErr: any) {
            console.warn('Google redirect fallback failed:', redirectErr?.code || redirectErr?.message);
          }
        }
        setFeedback({
          type: 'error',
          message:
            language === 'BN'
              ? 'ব্রাউজার গুগল সাইন-ইন পপ-আপ ব্লক করেছে। অনুগ্রহ করে অ্যাড্রেস বার থেকে এই সাইটের জন্য পপ-আপ অনুমতি দিন, নতুন ট্যাবে খুলুন, অথবা ইমেইল/রোল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
              : 'Your browser blocked the Google Sign-In popup. Allow pop-ups for this site in your browser bar, open in a new tab, or sign in with your email and password.',
          openInNewTabUrl: typeof window !== 'undefined' ? window.location.href : undefined
        });
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setFeedback({
          type: 'error',
          message:
            language === 'BN'
              ? 'গুগল সাইন-ইন উইন্ডোটি বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Google Sign-In popup was closed before completing sign-in. Please try again.'
        });
      } else if (code === 'auth/unauthorized-domain') {
        setFeedback({
          type: 'error',
          message:
            language === 'BN'
              ? 'এই ডোমেইনটি গুগল সাইন-ইনের জন্য অনুমোদিত নয়।'
              : 'This domain is not authorized for Google Sign-In.'
        });
      } else {
        console.warn('Google sign-in failed:', code || err?.message || err);
        setFeedback({
          type: 'error',
          message:
            language === 'BN'
              ? 'গুগল সাইন-ইন সম্পন্ন করা যায়নি।'
              : err?.message || 'Google Sign-In could not be completed.'
        });
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  const clearFormFields = () => {
    setIdentifier('');
    setPassword('');
    setFeedback(null);
  };

  // Registration state - Student
  const [regStudentName, setRegStudentName] = useState('');
  const [regRollNumber, setRegRollNumber] = useState('');
  const [regStudentEmail, setRegStudentEmail] = useState('');
  const [regStudentDept, setRegStudentDept] = useState(departments[0]?.name || 'Computer Science & Engineering');
  const [regSemester, setRegSemester] = useState('1st Semester');
  const [regSessionOption, setRegSessionOption] = useState('');
  const [regCustomSession, setRegCustomSession] = useState('');
  const [regStudentAvatar, setRegStudentAvatar] = useState('');
  const [regStudentPass, setRegStudentPass] = useState('');
  const [regStudentConfirmPass, setRegStudentConfirmPass] = useState('');

  // Registration state - Teacher
  const [regTeacherName, setRegTeacherName] = useState('');
  const [regTeacherEmail, setRegTeacherEmail] = useState('');
  const [regDesignation, setRegDesignation] = useState('Assistant Professor');
  const [regTeacherDept, setRegTeacherDept] = useState(departments[0]?.name || 'Computer Science & Engineering');
  const [regTeacherPhone, setRegTeacherPhone] = useState('');
  const [regTeacherAvatar, setRegTeacherAvatar] = useState('');
  const [regTeacherPass, setRegTeacherPass] = useState('');
  const [regTeacherConfirmPass, setRegTeacherConfirmPass] = useState('');

  // Registration state - HOD
  const [regHodName, setRegHodName] = useState('');
  const [regHodEmail, setRegHodEmail] = useState('');
  const [regHodDept, setRegHodDept] = useState(departments[0]?.name || 'Computer Science & Engineering');
  const [regHodAvatar, setRegHodAvatar] = useState('');
  const [regHodPass, setRegHodPass] = useState('');
  const [regHodConfirmPass, setRegHodConfirmPass] = useState('');

  // Registration state - Principal
  const [regPrincipalName, setRegPrincipalName] = useState('');
  const [regPrincipalEmail, setRegPrincipalEmail] = useState('');
  const [regPrincipalPhone, setRegPrincipalPhone] = useState('');
  const [regPrincipalAvatar, setRegPrincipalAvatar] = useState('');
  const [regPrincipalPass, setRegPrincipalPass] = useState('');
  const [regPrincipalConfirmPass, setRegPrincipalConfirmPass] = useState('');

  // Registration state - Admin
  const [regAdminName, setRegAdminName] = useState('');
  const [regAdminEmail, setRegAdminEmail] = useState('');
  const [regAdminKey, setRegAdminKey] = useState('');
  const [regAdminAvatar, setRegAdminAvatar] = useState('');
  const [regAdminPass, setRegAdminPass] = useState('');
  const [regAdminConfirmPass, setRegAdminConfirmPass] = useState('');

  const handleRoleChange = (role: UserRole) => {
    setSelectedRole(role);
    setFeedback(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await login(selectedRole, identifier, password);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
      } else {
        setFeedback({ type: 'error', message: res.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);

    try {
      if (selectedRole === 'STUDENT') {
        const resolvedSession = (regSessionOption === 'CUSTOM' ? regCustomSession : regSessionOption).trim();
        if (!resolvedSession) {
          setFeedback({
            type: 'error',
            message: isBN
              ? 'অনুগ্রহ করে আপনার শিক্ষাবর্ষ / সেশন নির্বাচন বা লিখুন (যেমন: 2023-2024)।'
              : 'Please select or enter your Academic Session (e.g. 2023-2024).'
          });
          return;
        }
        if (regStudentPass && regStudentPass !== regStudentConfirmPass) {
          setFeedback({ type: 'error', message: 'Passwords do not match!' });
          return;
        }
        const res = await registerStudent({
          name: regStudentName,
          rollNumber: regRollNumber,
          email: regStudentEmail,
          department: regStudentDept,
          semester: regSemester,
          session: resolvedSession,
          password: regStudentPass,
          avatar: regStudentAvatar
        });
        if (res.success) {
          setFeedback({
            type: 'success',
            message: res.message,
            userObj: {
              name: regStudentName,
              email: regStudentEmail,
              role: 'STUDENT',
              identifier: regRollNumber,
              department: regStudentDept,
              semester: regSemester,
              session: resolvedSession,
              registeredAt: new Date().toLocaleDateString()
            }
          });
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      } else if (selectedRole === 'TEACHER') {
        if (regTeacherPass && regTeacherPass !== regTeacherConfirmPass) {
          setFeedback({ type: 'error', message: 'Passwords do not match!' });
          return;
        }
        const res = await registerTeacher({
          name: regTeacherName,
          email: regTeacherEmail,
          designation: regDesignation,
          department: regTeacherDept,
          phone: regTeacherPhone,
          password: regTeacherPass,
          avatar: regTeacherAvatar
        });
        if (res.success) {
          setFeedback({
            type: 'success',
            message: res.message,
            userObj: {
              name: regTeacherName,
              email: regTeacherEmail,
              role: 'TEACHER',
              identifier: regTeacherEmail,
              department: regTeacherDept,
              designation: regDesignation,
              phone: regTeacherPhone,
              registeredAt: new Date().toLocaleDateString()
            }
          });
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      } else if (selectedRole === 'HOD') {
        if (regHodPass && regHodPass !== regHodConfirmPass) {
          setFeedback({ type: 'error', message: 'Passwords do not match!' });
          return;
        }
        const res = await registerHOD({
          name: regHodName,
          email: regHodEmail,
          department: regHodDept,
          password: regHodPass,
          avatar: regHodAvatar
        });
        if (res.success) {
          setFeedback({
            type: 'success',
            message: res.message,
            userObj: {
              name: regHodName,
              email: regHodEmail,
              role: 'HOD',
              identifier: regHodEmail,
              department: regHodDept,
              designation: 'Head of Department',
              registeredAt: new Date().toLocaleDateString()
            }
          });
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      } else if (selectedRole === 'PRINCIPAL') {
        if (regPrincipalPass && regPrincipalPass !== regPrincipalConfirmPass) {
          setFeedback({ type: 'error', message: 'Passwords do not match!' });
          return;
        }
        const res = await registerPrincipal({
          name: regPrincipalName,
          email: regPrincipalEmail,
          phone: regPrincipalPhone,
          password: regPrincipalPass,
          avatar: regPrincipalAvatar
        });
        if (res.success) {
          setFeedback({
            type: 'success',
            message: res.message,
            userObj: {
              name: regPrincipalName,
              email: regPrincipalEmail,
              role: 'PRINCIPAL',
              identifier: regPrincipalEmail,
              registeredAt: new Date().toLocaleDateString()
            }
          });
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      } else if (selectedRole === 'ADMIN') {
        if (regAdminPass && regAdminPass !== regAdminConfirmPass) {
          setFeedback({ type: 'error', message: 'Passwords do not match!' });
          return;
        }
        const res = await registerAdmin({
          name: regAdminName,
          email: regAdminEmail,
          adminKey: regAdminKey,
          password: regAdminPass,
          avatar: regAdminAvatar
        });
        if (res.success) {
          setFeedback({
            type: 'success',
            message: res.message,
            userObj: {
              name: regAdminName,
              email: regAdminEmail,
              role: 'ADMIN',
              identifier: regAdminEmail,
              registeredAt: new Date().toLocaleDateString()
            }
          });
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#050816] text-white flex flex-col justify-between font-sans">
      {/* Rich Midnight Indigo Ambient Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-48 left-1/4 h-[620px] w-[620px] -translate-x-1/2 rounded-full blur-[140px]"
          style={{ background: 'radial-gradient(circle, rgba(67, 56, 202, 0.34) 0%, rgba(30, 27, 75, 0.14) 55%, transparent 80%)' }}
        />
        <div
          className="absolute top-1/3 left-1/2 h-[540px] w-[540px] -translate-x-1/2 rounded-full blur-[150px]"
          style={{ background: 'radial-gradient(circle, rgba(99, 102, 241, 0.18) 0%, rgba(124, 58, 237, 0.1) 50%, transparent 78%)' }}
        />
        <div
          className="absolute -bottom-48 -right-32 h-[520px] w-[520px] rounded-full blur-[140px]"
          style={{ background: 'radial-gradient(circle, rgba(109, 40, 217, 0.24) 0%, transparent 70%)' }}
        />
      </div>

      {/* Top Bar Navigation */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-600/35 shrink-0">
            <School className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-white truncate">
                {isBN ? 'ক্যাম্পাস ম্যানেজমেন্ট পোর্টাল' : 'EduCampus Portal'}
              </h1>
              <span className="rounded-full bg-indigo-500/15 border border-indigo-400/25 px-2.5 py-0.5 text-[10px] font-bold text-indigo-300 shrink-0">
                V2.5 ERP
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {isBN ? 'সমন্বিত প্রাতিষ্ঠানিক ও একাডেমিক ম্যানেজমেন্ট সিস্টেম' : 'Integrated Academic Management System'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Public Board Result Search Button */}
          <button
            type="button"
            onClick={() => {
              const next = !showPublicResults;
              setShowPublicResults(next);
              if (next) setShowPublicDirectory(false);
            }}
            className="flex items-center gap-2 rounded-full border border-emerald-500/40 bg-[#0d1f26]/85 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/60 transition cursor-pointer whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              {showPublicResults
                ? (isBN ? 'লগইনে ফিরুন' : 'Back to Login')
                : (isBN ? 'বোর্ড রেজাল্ট খুঁজুন (BTEB)' : 'Board Result Check (BTEB)')}
            </span>
          </button>

          {/* Public Faculty Directory Button */}
          <button
            type="button"
            onClick={() => {
              const next = !showPublicDirectory;
              setShowPublicDirectory(next);
              if (next) setShowPublicResults(false);
            }}
            className="flex items-center gap-2 rounded-full border border-indigo-500/35 bg-[#101633]/85 px-4 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-900/60 transition cursor-pointer whitespace-nowrap"
          >
            <Users className="h-3.5 w-3.5 text-indigo-400" />
            <span>
              {showPublicDirectory
                ? (isBN ? 'লগইনে ফিরুন' : 'Back to Login')
                : (isBN ? 'ক্যাম্পাস শিক্ষক ডিরেক্টরি (পাবলিক)' : 'Campus Faculty Directory (Public)')}
            </span>
          </button>

          {/* Language Switcher */}
          <div className="flex items-center rounded-full border border-slate-700/70 bg-[#0d1326]/90 p-1">
            <button
              type="button"
              onClick={() => setLanguage('BN')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                language === 'BN'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="বাংলা ভাষা নির্বাচন করুন"
            >
              BD বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLanguage('EN')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                language === 'EN'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Select English Language"
            >
              GB English
            </button>
          </div>

          {/* Dark / Light Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700/70 bg-[#0d1326]/90 text-slate-300 hover:border-slate-600 hover:text-white transition cursor-pointer"
            title={isBN ? 'থিম পরিবর্তন' : 'Toggle Theme'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-400" />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto w-full">
        {showPublicResults ? (
          <div className="w-full max-w-5xl mx-auto">
            <BoardResultLookupPanel isGuestView onBackToAuth={() => setShowPublicResults(false)} />
          </div>
        ) : showPublicDirectory ? (
          <div className="w-full">
            <PublicFacultyDirectory isGuestView onBackToAuth={() => setShowPublicDirectory(false)} />
          </div>
        ) : (
          <div className="w-full max-w-3xl mx-auto flex flex-col items-center">
            {/* Hero Title */}
            <div className="text-center mb-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/10 border border-indigo-400/25 px-4 py-1 text-xs font-medium text-indigo-200 mb-3.5">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                <span>{isBN ? 'স্মার্ট অ্যাক্সেস কন্ট্রোল ও রোল ভিত্তিক অথেনটিকেশন' : 'Smart Access Control & Role Based Authentication'}</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {isBN ? 'ক্যাম্পাস ম্যানেজমেন্ট সিস্টেমে স্বাগতম' : 'Welcome to Campus Management System'}
              </h2>
              <p className="mt-2.5 text-xs sm:text-sm text-slate-400 max-w-xl mx-auto leading-relaxed">
                {isBN ? (
                  <>
                    লগইন বা নতুন অ্যাকাউন্ট নিবন্ধন করতে নিচে আপনার প্যানেল ভূমিকা নির্বাচন করুন।{' '}
                    <button
                      type="button"
                      onClick={() => setShowPublicResults(true)}
                      className="text-emerald-400 hover:text-emerald-300 underline font-semibold cursor-pointer"
                    >
                      বোর্ড রেজাল্ট চেক করুন
                    </button>
                    {' • '}
                    <button
                      type="button"
                      onClick={() => setShowPublicDirectory(true)}
                      className="text-indigo-400 hover:text-indigo-300 underline font-semibold cursor-pointer"
                    >
                      পাবলিক শিক্ষক ডিরেক্টরি দেখুন
                    </button>
                  </>
                ) : (
                  <>
                    Select your panel role below to log in or register your account.{' '}
                    <button
                      type="button"
                      onClick={() => setShowPublicResults(true)}
                      className="text-emerald-400 hover:text-emerald-300 underline font-semibold cursor-pointer"
                    >
                      Check Board Results (BTEB)
                    </button>
                    {' • '}
                    <button
                      type="button"
                      onClick={() => setShowPublicDirectory(true)}
                      className="text-indigo-400 hover:text-indigo-300 underline font-semibold cursor-pointer"
                    >
                      View Public Faculty Directory
                    </button>
                  </>
                )}
              </p>
            </div>

            {/* Role Auth Card */}
            <div className="w-full max-w-[580px] bg-[#080c18]/90 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-6 sm:p-7 shadow-2xl shadow-black/60">
              {/* Role Selection Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 bg-[#0e1424] border border-slate-800/80 rounded-2xl mb-6">
                <button
                  type="button"
                  onClick={() => handleRoleChange('STUDENT')}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    selectedRole === 'STUDENT'
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  <span>{language === 'BN' ? 'শিক্ষার্থী' : 'Student'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('TEACHER')}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    selectedRole === 'TEACHER'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{language === 'BN' ? 'শিক্ষক' : 'Teacher'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('HOD')}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    selectedRole === 'HOD'
                      ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-purple-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Award className="h-4 w-4" />
                  <span>{language === 'BN' ? 'বিভাগীয় প্রধান' : 'Head of Dept'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('PRINCIPAL')}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    selectedRole === 'PRINCIPAL'
                      ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Award className={`h-4 w-4 ${selectedRole === 'PRINCIPAL' ? 'text-slate-950' : 'text-amber-400'}`} />
                  <span>{language === 'BN' ? 'অধ্যক্ষ' : 'Principal'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('ADMIN')}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    selectedRole === 'ADMIN'
                      ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Shield className={`h-4 w-4 ${selectedRole === 'ADMIN' ? 'text-white' : 'text-rose-400'}`} />
                  <span>{language === 'BN' ? 'মাস্টার অ্যাডমিন' : 'Admin'}</span>
                </button>
              </div>

              {/* Mode Switcher: Login vs Register */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    {selectedRole === 'STUDENT' && <GraduationCap className="h-4 w-4 text-indigo-400" />}
                    {selectedRole === 'TEACHER' && <UserCheck className="h-4 w-4 text-emerald-400" />}
                    {selectedRole === 'HOD' && <Award className="h-4 w-4 text-purple-400" />}
                    {selectedRole === 'PRINCIPAL' && <Award className="h-4 w-4 text-amber-400" />}
                    {selectedRole === 'ADMIN' && <Shield className="h-4 w-4 text-rose-400" />}

                    {selectedRole === 'ADMIN' && (language === 'BN' ? 'অ্যাডমিন প্যানেল (কেন্দ্রীয় নিয়ন্ত্রণ)' : 'System Admin Panel')}
                    {selectedRole === 'PRINCIPAL' && (language === 'BN' ? 'অধ্যক্ষ প্যানেল (একাডেমিক ও প্রশাসন)' : 'Principal Executive Panel')}
                    {selectedRole === 'HOD' && (language === 'BN' ? 'বিভাগীয় প্রধান পোর্টাল' : 'Department Head Portal')}
                    {selectedRole === 'TEACHER' && (language === 'BN' ? 'শিক্ষক ও ফ্যাকাল্টি পোর্টাল' : 'Faculty & Instructor Portal')}
                    {selectedRole === 'STUDENT' && (language === 'BN' ? 'শিক্ষার্থী স্টাডি পোর্টাল' : 'Student Study Portal')}
                  </span>
                </div>

                {/* Mode tabs */}
                <div className="flex items-center gap-1 bg-[#0e1424] border border-slate-800 rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => { setAuthMode('LOGIN'); setFeedback(null); }}
                    className={`px-3.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                      authMode === 'LOGIN' ? 'bg-slate-800 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isBN ? 'লগইন' : 'Log In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('REGISTER'); setFeedback(null); }}
                    className={`px-3.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                      authMode === 'REGISTER' ? 'bg-slate-800 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isBN ? 'নিবন্ধন / রেজিস্ট্রেশন' : 'Register / Sign Up'}
                  </button>
                </div>
              </div>

          {/* Alert / Feedback message */}
          {feedback && (
            <div
              className={`mb-6 p-4 rounded-2xl border text-xs font-medium ${
                feedback.type === 'success'
                  ? 'bg-emerald-950/60 border-emerald-800/80 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-800/80 text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                )}
                <span className="font-semibold text-sm">{feedback.message}</span>
              </div>

              {feedback.type === 'error' && feedback.openInNewTabUrl && (
                <div className="mt-2.5">
                  <a
                    href={feedback.openInNewTabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-800/80 hover:bg-rose-700 text-white text-xs font-semibold transition"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>{isBN ? 'নতুন ট্যাবে খুলে গুগল লগইন করুন' : 'Open in New Tab for Google Sign-In'}</span>
                  </a>
                </div>
              )}

              {feedback.type === 'success' && feedback.userObj && (
                <div className="mt-3 pt-3 border-t border-emerald-800/50 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadSlipPDF(feedback.userObj)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold hover:bg-emerald-600 transition shadow"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isBN ? 'রেজিস্ট্রেশন স্লিপ ডাউনলোড (PDF)' : 'Download Registration Slip (PDF)'}
                  </button>
                  <button
                    type="button"
                    onClick={exportUsersExcel}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900/80 border border-emerald-700 text-emerald-200 font-semibold hover:bg-emerald-800 transition"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                    {isBN ? 'ডাটাবেজ এক্সেল এক্সপোর্ট (.xlsx)' : 'Export DB to Excel (.xlsx)'}
                  </button>
                  <button
                    type="button"
                    onClick={exportUsersPDF}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900/80 border border-emerald-700 text-emerald-200 font-semibold hover:bg-emerald-800 transition"
                  >
                    <FileText className="h-3.5 w-3.5 text-rose-400" />
                    {isBN ? 'ডাটাবেজ পিডিএফ এক্সপোর্ট' : 'Export DB to PDF'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* FORM AREA */}
          {authMode === 'LOGIN' ? (
            /* LOGIN FORM */
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {selectedRole === 'STUDENT'
                    ? (isBN ? 'শিক্ষার্থী রোল নম্বর অথবা ইমেইল' : 'Roll Number or Student Email')
                    : selectedRole === 'TEACHER'
                    ? (isBN ? 'শিক্ষক ফ্যাকাল্টি ইমেইল বা আইডি' : 'Faculty Email or ID')
                    : selectedRole === 'HOD'
                    ? (isBN ? 'বিভাগীয় প্রধানের অফিসিয়াল ইমেইল' : 'HOD Official Email')
                    : selectedRole === 'PRINCIPAL'
                    ? (isBN ? 'অধ্যক্ষ মহোদয়ের অফিসিয়াল ইমেইল' : 'Principal Official Email')
                    : (isBN ? 'মাস্টার অ্যাডমিন ইমেইল / সিকিউরিটি কোড' : 'Master Admin Email or System Key')}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    {selectedRole === 'STUDENT' ? (
                      <GraduationCap className="h-4 w-4 text-indigo-400" />
                    ) : selectedRole === 'TEACHER' ? (
                      <UserCheck className="h-4 w-4 text-emerald-400" />
                    ) : selectedRole === 'HOD' ? (
                      <Award className="h-4 w-4 text-purple-400" />
                    ) : selectedRole === 'PRINCIPAL' ? (
                      <Award className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Shield className="h-4 w-4 text-rose-400" />
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={e => setIdentifier(e.target.value)}
                    placeholder={
                      selectedRole === 'STUDENT'
                        ? (isBN ? 'আপনার রোল / আইডি অথবা ইমেইল লিখুন' : 'Enter Student ID, Roll, or Email')
                        : selectedRole === 'TEACHER'
                        ? (isBN ? 'শিক্ষকের ইমেইল এড্রেস লিখুন' : 'Enter faculty email address')
                        : selectedRole === 'HOD'
                        ? (isBN ? 'বিভাগীয় প্রধানের ইমেইল লিখুন' : 'Enter HOD official email')
                        : selectedRole === 'PRINCIPAL'
                        ? 'principal@campus.edu'
                        : 'admin@campus.edu'
                    }
                    className="w-full rounded-xl border border-slate-700/80 bg-[#0e1526] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">{isBN ? 'পাসওয়ার্ড' : 'Password'}</label>
                  <button
                    type="button"
                    onClick={() =>
                      setFeedback({
                        type: 'success',
                        message:
                          isBN
                            ? 'পাসওয়ার্ড ভুলে গেলে আপনার প্রতিষ্ঠানের মাস্টার অ্যাডমিনের সাথে যোগাযোগ করে পাসওয়ার্ড রিসেট করে নিন।'
                            : 'Please contact your campus administrator to reset your account password.'
                      })
                    }
                    className="text-[11px] font-medium text-indigo-400 hover:underline cursor-pointer"
                  >
                    {isBN ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-800 bg-[#0e1526] pl-10 pr-10 py-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-300 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 accent-indigo-600 h-4 w-4"
                  />
                  <span>{isBN ? 'এই ডিভাইসে আমাকে লগইন রাখুন' : 'Keep me logged in on this device'}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-sm font-bold text-white transition shadow-lg mt-2 disabled:opacity-60 cursor-pointer ${
                  selectedRole === 'STUDENT'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 shadow-indigo-600/30'
                    : selectedRole === 'TEACHER'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-600/30'
                    : selectedRole === 'HOD'
                    ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 shadow-purple-600/30'
                    : selectedRole === 'PRINCIPAL'
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/30'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
                }`}
              >
                <span>
                  {selectedRole === 'ADMIN'
                    ? (language === 'BN' ? 'মাস্টার অ্যাডমিন প্যানেলে প্রবেশ করুন' : 'Enter Master Admin Panel')
                    : selectedRole === 'PRINCIPAL'
                    ? (language === 'BN' ? 'অধ্যক্ষ প্যানেলে প্রবেশ করুন' : 'Enter Principal Panel')
                    : selectedRole === 'HOD'
                    ? (language === 'BN' ? 'বিভাগীয় প্রধান পোর্টালে প্রবেশ করুন' : 'Enter Head of Dept Portal')
                    : selectedRole === 'TEACHER'
                    ? (language === 'BN' ? 'শিক্ষক পোর্টালে প্রবেশ করুন' : 'Enter Teacher Portal')
                    : (language === 'BN' ? 'শিক্ষার্থী পোর্টালে প্রবেশ করুন' : 'Enter Student Portal')}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="relative my-4 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-800/90" />
                </div>
                <span className="relative bg-[#080c18] px-3 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  {language === 'BN' ? 'অথবা ক্লাউড লগইন' : 'OR CLOUD LOGIN'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold text-white border border-slate-700/80 bg-[#0e1424] hover:bg-slate-800/90 transition cursor-pointer"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>
                  {isGoogleLoading
                    ? (language === 'BN' ? 'সাইন-ইন হচ্ছে...' : 'Signing in...')
                    : (language === 'BN' ? 'Google দিয়ে সাইন-ইন করুন' : 'Sign In with Google')}
                </span>
              </button>
            </form>
          ) : (
            /* REGISTER FORM */
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              {/* STUDENT REGISTRATION */}
              {selectedRole === 'STUDENT' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Full Student Name</label>
                      <div className="relative">
                        <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          required
                          value={regStudentName}
                          onChange={e => setRegStudentName(e.target.value)}
                          placeholder="শিক্ষার্থীর পুরো নাম লিখুন"
                          className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Roll / Student ID</label>
                      <div className="relative">
                        <Award className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          required
                          value={regRollNumber}
                          onChange={e => setRegRollNumber(e.target.value)}
                          placeholder="রোল বা আইডি নম্বর"
                          className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Department</label>
                      <select
                        value={regStudentDept}
                        onChange={e => setRegStudentDept(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        {departments.map(d => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        {isBN ? 'সেমিস্টার' : 'Semester'}
                      </label>
                      <select
                        value={regSemester}
                        onChange={e => setRegSemester(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="1st Semester">1st Semester</option>
                        <option value="2nd Semester">2nd Semester</option>
                        <option value="3rd Semester">3rd Semester</option>
                        <option value="4th Semester">4th Semester</option>
                        <option value="5th Semester">5th Semester</option>
                        <option value="6th Semester">6th Semester</option>
                        <option value="7th Semester">7th Semester</option>
                        <option value="8th Semester">8th Semester</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {isBN ? 'শিক্ষাবর্ষ / সেশন (Academic Session)' : 'Academic Session (Batch Year)'}
                    </label>
                    <div className={regSessionOption === 'CUSTOM' ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : ''}>
                      <select
                        required
                        value={regSessionOption}
                        onChange={e => setRegSessionOption(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="" disabled>
                          {isBN ? '-- সেশন নির্বাচন করুন (যেমন: 2023-2024) --' : '-- Select Your Session (e.g. 2023-2024) --'}
                        </option>
                        <option value="2026-2027">2026-2027</option>
                        <option value="2025-2026">2025-2026</option>
                        <option value="2024-2025">2024-2025</option>
                        <option value="2023-2024">2023-2024</option>
                        <option value="2022-2023">2022-2023</option>
                        <option value="2021-2022">2021-2022</option>
                        <option value="2020-2021">2020-2021</option>
                        <option value="2019-2020">2019-2020</option>
                        <option value="2018-2019">2018-2019</option>
                        <option value="CUSTOM">
                          {isBN ? 'অন্যান্য সেশন লিখুন (Custom)...' : 'Other / Custom Session...'}
                        </option>
                      </select>

                      {regSessionOption === 'CUSTOM' && (
                        <input
                          type="text"
                          required
                          value={regCustomSession}
                          onChange={e => setRegCustomSession(e.target.value)}
                          placeholder={isBN ? 'যেমন: 2023-2024 বা 2017-2018' : 'e.g. 2023-2024'}
                          className="w-full rounded-xl border border-indigo-500/60 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Student Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="email"
                        required
                        value={regStudentEmail}
                        onChange={e => setRegStudentEmail(e.target.value)}
                        placeholder="e.g. student@campus.edu"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                      <input
                        type="password"
                        required
                        value={regStudentPass}
                        onChange={e => setRegStudentPass(e.target.value)}
                        placeholder="Create password"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                      <input
                        type="password"
                        required
                        value={regStudentConfirmPass}
                        onChange={e => setRegStudentConfirmPass(e.target.value)}
                        placeholder="Confirm password"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* TEACHER REGISTRATION */}
              {selectedRole === 'TEACHER' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Faculty Name</label>
                      <div className="relative">
                        <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          required
                          value={regTeacherName}
                          onChange={e => setRegTeacherName(e.target.value)}
                          placeholder="শিক্ষকের পুরো নাম লিখুন"
                          className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Designation</label>
                      <select
                        value={regDesignation}
                        onChange={e => setRegDesignation(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="Professor & Head">Professor & Head</option>
                        <option value="Associate Professor">Associate Professor</option>
                        <option value="Assistant Professor">Assistant Professor</option>
                        <option value="Senior Lecturer">Senior Lecturer</option>
                        <option value="Lecturer">Lecturer</option>
                        <option value="Junior Instructor">Junior Instructor</option>
                        <option value="Instructor">Instructor</option>
                        <option value="Chief Instructor">Chief Instructor</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Academic Department</label>
                      <select
                        value={regTeacherDept}
                        onChange={e => setRegTeacherDept(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        {departments.map(d => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Phone Number</label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          value={regTeacherPhone}
                          onChange={e => setRegTeacherPhone(e.target.value)}
                          placeholder="মোবাইল নম্বর লিখুন"
                          className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Academic Email</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="email"
                        required
                        value={regTeacherEmail}
                        onChange={e => setRegTeacherEmail(e.target.value)}
                        placeholder="শিক্ষকের ইমেইল এড্রেস লিখুন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                      <input
                        type="password"
                        required
                        value={regTeacherPass}
                        onChange={e => setRegTeacherPass(e.target.value)}
                        placeholder="পাসওয়ার্ড দিন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                      <input
                        type="password"
                        required
                        value={regTeacherConfirmPass}
                        onChange={e => setRegTeacherConfirmPass(e.target.value)}
                        placeholder="পাসওয়ার্ড নিশ্চিত করুন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* HOD REGISTRATION */}
              {selectedRole === 'HOD' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Head of Department (HOD) Name</label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        required
                        value={regHodName}
                        onChange={e => setRegHodName(e.target.value)}
                        placeholder="বিভাগীয় প্রধানের নাম লিখুন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Department</label>
                      <select
                        value={regHodDept}
                        onChange={e => setRegHodDept(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      >
                        {departments.map(d => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">HOD Email Address</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                        <input
                          type="email"
                          required
                          value={regHodEmail}
                          onChange={e => setRegHodEmail(e.target.value)}
                          placeholder="ইমেইল এড্রেস লিখুন"
                          className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                      <input
                        type="password"
                        required
                        value={regHodPass}
                        onChange={e => setRegHodPass(e.target.value)}
                        placeholder="পাসওয়ার্ড দিন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                      <input
                        type="password"
                        required
                        value={regHodConfirmPass}
                        onChange={e => setRegHodConfirmPass(e.target.value)}
                        placeholder="পাসওয়ার্ড নিশ্চিত করুন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* PRINCIPAL REGISTRATION */}
              {selectedRole === 'PRINCIPAL' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {language === 'BN' ? 'অধ্যক্ষ মহোদয়ের নাম' : 'Principal Full Name'}
                    </label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        required
                        value={regPrincipalName}
                        onChange={e => setRegPrincipalName(e.target.value)}
                        placeholder="e.g. Prof. Dr. M. A. Rahman"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {language === 'BN' ? 'অফিসিয়াল প্রশাসনিক ইমেইল' : 'Official Executive Email'}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="email"
                        required
                        value={regPrincipalEmail}
                        onChange={e => setRegPrincipalEmail(e.target.value)}
                        placeholder="principal@campus.edu"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {language === 'BN' ? 'অফিসিয়াল যোগাযোগ নম্বর' : 'Official Contact Number'}
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="tel"
                        value={regPrincipalPhone}
                        onChange={e => setRegPrincipalPhone(e.target.value)}
                        placeholder="+880 1711-000000"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{language === 'BN' ? 'পাসওয়ার্ড' : 'Password'}</label>
                      <input
                        type="password"
                        required
                        value={regPrincipalPass}
                        onChange={e => setRegPrincipalPass(e.target.value)}
                        placeholder="পাসওয়ার্ড দিন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{language === 'BN' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}</label>
                      <input
                        type="password"
                        required
                        value={regPrincipalConfirmPass}
                        onChange={e => setRegPrincipalConfirmPass(e.target.value)}
                        placeholder="পাসওয়ার্ড নিশ্চিত করুন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* ADMIN REGISTRATION */}
              {selectedRole === 'ADMIN' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {language === 'BN' ? 'মাস্টার সিস্টেম অ্যাডমিন নাম' : 'Master System Admin Name'}
                    </label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        required
                        value={regAdminName}
                        onChange={e => setRegAdminName(e.target.value)}
                        placeholder="e.g. Master SysAdmin"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {language === 'BN' ? 'অ্যাডমিন সিকিউরিটি ইমেইল' : 'Master Admin Email'}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="email"
                        required
                        value={regAdminEmail}
                        onChange={e => setRegAdminEmail(e.target.value)}
                        placeholder="admin@campus.edu"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {language === 'BN' ? 'মাস্টার এনক্রিপশন / অথরাইজেশন কী' : 'Master Authorization Key'}
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        required
                        value={regAdminKey}
                        onChange={e => setRegAdminKey(e.target.value)}
                        placeholder="e.g. ADMIN123 or ROOT2026"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{language === 'BN' ? 'পাসওয়ার্ড' : 'Password'}</label>
                      <input
                        type="password"
                        required
                        value={regAdminPass}
                        onChange={e => setRegAdminPass(e.target.value)}
                        placeholder="পাসওয়ার্ড দিন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{language === 'BN' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}</label>
                      <input
                        type="password"
                        required
                        value={regAdminConfirmPass}
                        onChange={e => setRegAdminConfirmPass(e.target.value)}
                        placeholder="পাসওয়ার্ড নিশ্চিত করুন"
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold text-white transition shadow-lg mt-3 bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30 disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? (language === 'BN' ? 'সংরক্ষণ হচ্ছে...' : 'Saving to Database...')
                    : (language === 'BN' ? 'অ্যাকাউন্ট নিবন্ধন সম্পন্ন করুন' : 'Register Account & Enter Campus App')}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Academic Support & Form Reset */}
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              {language === 'BN'
                ? 'প্রাতিষ্ঠানিক অ্যাকাউন্ট সহায়তার জন্য একাডেমিক শাখায় যোগাযোগ করুন'
                : 'Contact the Academic Office for account activation or support'}
            </span>
            {(identifier || password) && (
              <button
                type="button"
                onClick={clearFormFields}
                className="text-indigo-400 hover:text-indigo-300 underline font-semibold transition text-xs shrink-0 cursor-pointer"
              >
                {language === 'BN' ? 'ফর্ম ক্লিয়ার করুন' : 'Clear Form'}
              </button>
            )}
          </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 py-4 text-center text-xs text-slate-500 border-t border-slate-900 bg-slate-950/80">
        {isBN
          ? '© ২০২৬ ক্যাম্পাস ম্যানেজমেন্ট পোর্টাল · সমন্বিত প্রাতিষ্ঠানিক সিস্টেম'
          : '© 2026 EduCampus Portal · Integrated Academic Management System'}
      </footer>
    </div>
  );
};
