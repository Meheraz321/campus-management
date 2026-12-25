import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types';
import { PublicFacultyDirectory } from '../common/PublicFacultyDirectory';
import { BtebNoticeBoard } from '../common/BtebNoticeBoard';
import { OnlineResultPortal } from '../common/OnlineResultPortal';
import { auth, googleAuthProvider, activeFirebaseProjectId } from '../../lib/firebase.ts';
import { apiFetch } from '../../lib/api';
import {
  isNativeApp,
  hasNativeAuthBridge,
  openExternalBrowser,
  saveNativePkceSession,
  consumeNativePkceSession,
  consumePendingNativeAuthCallback
} from '../../lib/nativeAndroid';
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
  Sparkles,
  Bell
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
    loginWithGoogle,
    completeMobileGoogleExchange
  } = useApp();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');
  const selectedRoleRef = useRef<UserRole>(selectedRole);
  useEffect(() => {
    selectedRoleRef.current = selectedRole;
  }, [selectedRole]);

  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [showPassword, setShowPassword] = useState(false);
  const [showPublicDirectory, setShowPublicDirectory] = useState(false);
  const [showPublicResults, setShowPublicResults] = useState(false);
  const [showPublicNotices, setShowPublicNotices] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    userObj?: any;
    openInNewTabUrl?: string;
    unauthorizedDomain?: string;
    firebaseConsoleUrl?: string;
  } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Ignore clipboard failure in restricted browsers
    }
  };

  const formatGoogleAuthError = (err: any): {
    message: string;
    openInNewTabUrl?: string;
    unauthorizedDomain?: string;
    firebaseConsoleUrl?: string;
  } => {
    const code = typeof err?.code === 'string' ? err.code : '';
    const isBn = languageRef.current === 'BN';
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        message: isBn
          ? 'গুগল সাইন-ইন উইন্ডোটি বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Google Sign-In popup was closed before completing sign-in. Please try again.'
      };
    }
    if (code === 'auth/unauthorized-domain') {
      const consoleUrl = `https://console.firebase.google.com/project/${activeFirebaseProjectId}/authentication/settings`;
      return {
        message: isBn
          ? `এই ডোমেইন (${currentHost || 'unknown'}) Firebase প্রজেক্ট (${activeFirebaseProjectId})-এ Authorized domains তালিকায় নেই। নিচের বাটন থেকে ডোমেইনটি কপি করে Firebase Console-এ যোগ করুন, অথবা Vercel-এ আপনার নিজের Firebase প্রজেক্টের VITE_FIREBASE_* ভ্যারিয়েবল সেট করুন।`
          : `This domain (${currentHost || 'unknown'}) is not in Authorized domains for Firebase project (${activeFirebaseProjectId}). Copy the domain below and add it in Firebase Console, or configure your own Firebase project via VITE_FIREBASE_* env vars on Vercel.`,
        unauthorizedDomain: currentHost || undefined,
        firebaseConsoleUrl: consoleUrl
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        message: isBn
          ? 'Firebase Console-এ Google Sign-In চালু (Enable) করা নেই। Authentication → Sign-in method থেকে Google চালু করুন।'
          : 'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.'
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        message: isBn
          ? 'ইন্টারনেট বা Firebase সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
          : 'Network error while connecting to Google/Firebase. Please check your internet connection and try again.'
      };
    }
    if (code === 'auth/web-storage-unsupported') {
      return {
        message: isBn
          ? 'আপনার ব্রাউজার বা অ্যাপ স্টোরেজ সাপোর্ট করছে না, তাই গুগল রিডাইরেক্ট সাইন-ইন সম্ভব নয়। ইমেইল/রোল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Browser storage is blocked or unsupported for Google redirect sign-in. Please sign in with your email/roll and password.'
      };
    }
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      return {
        message: isBn
          ? 'ব্রাউজার গুগল সাইন-ইন পপ-আপ ব্লক করেছে। অনুগ্রহ করে অ্যাড্রেস বার থেকে এই সাইটের জন্য পপ-আপ অনুমতি দিন, নতুন ট্যাবে খুলুন, অথবা ইমেইল/রোল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Your browser blocked the Google Sign-In popup. Allow pop-ups for this site, open in a new tab, or sign in with your email and password.',
        openInNewTabUrl: typeof window !== 'undefined' ? window.location.href : undefined
      };
    }

    const detail = err?.message || code || '';
    return {
      message: isBn
        ? `গুগল সাইন-ইন সম্পন্ন করা যায়নি${detail ? `: ${detail}` : '।'}`
        : detail || 'Google Sign-In could not be completed.'
    };
  };

  const MOBILE_AUTH_STORAGE_KEY = 'academia_mobile_auth_req';
  const MOBILE_ALLOWED_ROLES = new Set(['STUDENT', 'TEACHER', 'HOD', 'PRINCIPAL']);
  const MOBILE_STATE_REGEX = /^[A-Za-z0-9._-]{8,256}$/;
  const MOBILE_CHALLENGE_REGEX = /^[A-Za-z0-9_-]{43,128}$/;

  interface MobileAuthRequest {
    state: string;
    codeChallenge: string;
    role: string;
  }

  const readMobileAuthFromUrlOrStorage = (): MobileAuthRequest | null => {
    if (typeof window === 'undefined' || isNativeApp()) return null;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mobile_auth') === 'google') {
        const state = (params.get('state') || '').trim();
        const codeChallenge = (params.get('code_challenge') || '').trim();
        const rawRole = (params.get('role') || 'STUDENT').trim().toUpperCase();
        const role = MOBILE_ALLOWED_ROLES.has(rawRole) ? rawRole : 'STUDENT';
        if (MOBILE_STATE_REGEX.test(state) && MOBILE_CHALLENGE_REGEX.test(codeChallenge)) {
          const reqObj: MobileAuthRequest = { state, codeChallenge, role };
          sessionStorage.setItem(MOBILE_AUTH_STORAGE_KEY, JSON.stringify(reqObj));
          window.history.replaceState({}, document.title, window.location.pathname);
          return reqObj;
        }
      }
      const saved = sessionStorage.getItem(MOBILE_AUTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<MobileAuthRequest>;
        if (
          parsed.state &&
          parsed.codeChallenge &&
          MOBILE_STATE_REGEX.test(parsed.state) &&
          MOBILE_CHALLENGE_REGEX.test(parsed.codeChallenge)
        ) {
          const role = MOBILE_ALLOWED_ROLES.has((parsed.role || '').toUpperCase())
            ? (parsed.role || 'STUDENT').toUpperCase()
            : 'STUDENT';
          return { state: parsed.state, codeChallenge: parsed.codeChallenge, role };
        }
      }
    } catch {
      // Ignore storage / URL parsing failures
    }
    return null;
  };

  const toBase64Url = (bytes: Uint8Array): string => {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  const generatePkcePair = async (): Promise<{ codeVerifier: string; codeChallenge: string; state: string }> => {
    const verifierBytes = new Uint8Array(48);
    const stateBytes = new Uint8Array(24);
    crypto.getRandomValues(verifierBytes);
    crypto.getRandomValues(stateBytes);
    const codeVerifier = toBase64Url(verifierBytes);
    const state = toBase64Url(stateBytes);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
    const codeChallenge = toBase64Url(new Uint8Array(digest));
    return { codeVerifier, codeChallenge, state };
  };

  const [mobileAuthReq, setMobileAuthReq] = useState<MobileAuthRequest | null>(() => readMobileAuthFromUrlOrStorage());
  const mobileAuthReqRef = useRef<MobileAuthRequest | null>(mobileAuthReq);
  useEffect(() => {
    mobileAuthReqRef.current = mobileAuthReq;
  }, [mobileAuthReq]);

  const [mobileDeepLinkUrl, setMobileDeepLinkUrl] = useState<string | null>(null);
  const [waitingForBrowserAuth, setWaitingForBrowserAuth] = useState(false);
  const isExchangingMobileAuthRef = useRef(false);

  const issueMobileHandoffAndReturnToApp = async (
    firebaseUser: { getIdToken: () => Promise<string> },
    reqObj: MobileAuthRequest
  ) => {
    const idToken = await firebaseUser.getIdToken();
    const res = await apiFetch<{ code: string; state: string }>('/api/auth/mobile-google-code', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        state: reqObj.state,
        codeChallenge: reqObj.codeChallenge,
        role: reqObj.role
      })
    });
    if (!res?.code || !res?.state) {
      throw new Error(
        languageRef.current === 'BN'
          ? 'অ্যাপে ফেরার ভেরিফিকেশন কোড তৈরি করা যায়নি।'
          : 'Could not generate verification code to return to the app.'
      );
    }
    try {
      sessionStorage.removeItem(MOBILE_AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
    const callbackUrl = `com.educampus.portal://auth-callback?${new URLSearchParams({
      code: res.code,
      state: res.state
    }).toString()}`;
    setMobileDeepLinkUrl(callbackUrl);
    setFeedback({
      type: 'success',
      message:
        languageRef.current === 'BN'
          ? 'Google সাইন-ইন সম্পন্ন হয়েছে! আপনাকে EduCampus অ্যাপে ফিরিয়ে নেওয়া হচ্ছে...'
          : 'Google Sign-In verified! Returning you to the EduCampus app...'
    });
    window.location.href = callbackUrl;
  };

  const completeFirebaseUserLogin = async (firebaseUser: {
    getIdToken: () => Promise<string>;
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  }) => {
    const activeMobileReq = mobileAuthReqRef.current;
    if (activeMobileReq) {
      await issueMobileHandoffAndReturnToApp(firebaseUser, activeMobileReq);
      return;
    }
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

  // Handle Chrome redirect result (both regular web login & APK handoff fallback)
  useEffect(() => {
    if (isNativeApp()) return;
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
        const formatted = formatGoogleAuthError(err);
        setFeedback({
          type: 'error',
          message: formatted.message,
          openInNewTabUrl: formatted.openInNewTabUrl,
          unauthorizedDomain: formatted.unauthorizedDomain,
          firebaseConsoleUrl: formatted.firebaseConsoleUrl
        });
      })
      .finally(() => {
        if (active) setIsGoogleLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Handle Android APK deep-link callback from Chrome after Google Sign-In
  useEffect(() => {
    if (!isNativeApp()) return;

    const processPendingCallback = async () => {
      if (isExchangingMobileAuthRef.current) return;
      const callback = consumePendingNativeAuthCallback();
      if (!callback) return;

      isExchangingMobileAuthRef.current = true;
      setWaitingForBrowserAuth(false);
      setIsGoogleLoading(true);
      setFeedback(null);

      try {
        if (callback.error) {
          throw new Error(
            languageRef.current === 'BN'
              ? `গুগল সাইন-ইন বাতিল বা ব্যর্থ হয়েছে (${callback.error})।`
              : `Google Sign-In was cancelled or failed (${callback.error}).`
          );
        }

        const pkce = consumeNativePkceSession();
        if (!pkce || !callback.code || !callback.state || callback.state !== pkce.state) {
          throw new Error(
            languageRef.current === 'BN'
              ? 'সাইন-ইন সেশনটি মেয়াদোত্তীর্ণ বা মেলেনি। অনুগ্রহ করে আবার Google দিয়ে সাইন-ইন করুন।'
              : 'Sign-in session expired or did not match. Please tap Sign In with Google again.'
          );
        }

        await completeMobileGoogleExchange({
          code: callback.code,
          state: callback.state,
          codeVerifier: pkce.codeVerifier
        });
      } catch (err: any) {
        setFeedback({
          type: 'error',
          message:
            err?.message ||
            (languageRef.current === 'BN'
              ? 'অ্যাপে গুগল সাইন-ইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
              : 'Could not complete Google Sign-In in the app. Please try again.')
        });
      } finally {
        isExchangingMobileAuthRef.current = false;
        setIsGoogleLoading(false);
      }
    };

    processPendingCallback();

    const onNativeCallback = () => {
      processPendingCallback();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        processPendingCallback();
      }
    };

    window.addEventListener('nativeGoogleAuthCallback', onNativeCallback);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('nativeGoogleAuthCallback', onNativeCallback);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [completeMobileGoogleExchange]);

  const handleGoogleSignIn = async () => {
    setFeedback(null);

    // Inside Android APK: launch Chrome system browser with PKCE S256 + deep-link return
    if (isNativeApp()) {
      if (hasNativeAuthBridge()) {
        try {
          setIsGoogleLoading(true);
          const { codeVerifier, codeChallenge, state } = await generatePkcePair();
          const roleToRequest = MOBILE_ALLOWED_ROLES.has(selectedRoleRef.current)
            ? selectedRoleRef.current
            : 'STUDENT';
          const saved = saveNativePkceSession(codeVerifier, state, roleToRequest);
          if (!saved) {
            throw new Error(
              languageRef.current === 'BN'
                ? 'নিরাপদ সাইন-ইন সেশন সংরক্ষণ করা যায়নি।'
                : 'Could not initialize secure sign-in session.'
            );
          }

          const authUrl = `https://campus-management-flax.vercel.app/?${new URLSearchParams({
            mobile_auth: 'google',
            role: roleToRequest,
            state,
            code_challenge: codeChallenge
          }).toString()}`;

          const opened = openExternalBrowser(authUrl);
          if (!opened) {
            throw new Error(
              languageRef.current === 'BN'
                ? 'ফোনে Chrome বা ব্রাউজার খোলা যায়নি।'
                : 'Could not open Chrome or your default browser on this device.'
            );
          }

          setWaitingForBrowserAuth(true);
          setFeedback({
            type: 'success',
            message:
              languageRef.current === 'BN'
                ? 'Chrome ব্রাউজার খোলা হয়েছে। সেখানে Google অ্যাকাউন্ট দিয়ে সাইন-ইন করলেই স্বয়ংক্রিয়ভাবে এই অ্যাপে লগইন হয়ে যাবে।'
                : 'Chrome has been opened. Complete Google Sign-In there and you will return to this app automatically.'
          });
        } catch (err: any) {
          setFeedback({
            type: 'error',
            message:
              err?.message ||
              (languageRef.current === 'BN'
                ? 'Google সাইন-ইন শুরু করা যায়নি। আবার চেষ্টা করুন।'
                : 'Could not start Google Sign-In. Please try again.')
          });
        } finally {
          setIsGoogleLoading(false);
        }
        return;
      }

      // Older APK build without NativeAndroidAuth bridge
      setFeedback({
        type: 'error',
        message:
          languageRef.current === 'BN'
            ? 'এই পুরনো APK ভার্সনে সরাসরি অ্যাপে ফেরার Google Sign-In ব্রিজ নেই। Android Studio থেকে নতুন APK বিল্ড করে ইনস্টল করুন, অথবা নিচের বাটন থেকে ব্রাউজারে লগইন করুন।'
            : 'This older APK build does not include the native browser sign-in bridge yet. Rebuild and install the updated APK from Android Studio to sign in with Google seamlessly.',
        openInNewTabUrl: 'https://campus-management-flax.vercel.app'
      });
      return;
    }

    try {
      setIsGoogleLoading(true);
      const result = await signInWithPopup(auth, googleAuthProvider);
      if (result.user) {
        await completeFirebaseUserLogin(result.user);
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
        if (!isInIframe) {
          try {
            if (mobileAuthReqRef.current) {
              sessionStorage.setItem(MOBILE_AUTH_STORAGE_KEY, JSON.stringify(mobileAuthReqRef.current));
            }
            await signInWithRedirect(auth, googleAuthProvider);
            return;
          } catch (redirectErr: any) {
            console.warn('Google redirect fallback failed:', redirectErr?.code || redirectErr?.message);
            const formatted = formatGoogleAuthError(redirectErr);
            setFeedback({
              type: 'error',
              message: formatted.message,
              openInNewTabUrl: formatted.openInNewTabUrl,
              unauthorizedDomain: formatted.unauthorizedDomain,
              firebaseConsoleUrl: formatted.firebaseConsoleUrl
            });
            return;
          }
        }
      }
      console.warn('Google sign-in failed:', code || err?.message || err);
      const formatted = formatGoogleAuthError(err);
      setFeedback({
        type: 'error',
        message: formatted.message,
        openInNewTabUrl: formatted.openInNewTabUrl,
        unauthorizedDomain: formatted.unauthorizedDomain,
        firebaseConsoleUrl: formatted.firebaseConsoleUrl
      });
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

  if (mobileAuthReq && !isNativeApp()) {
    const cancelAndReturn = () => {
      try {
        sessionStorage.removeItem(MOBILE_AUTH_STORAGE_KEY);
      } catch {
        // Ignore
      }
      const errUrl = `com.educampus.portal://auth-callback?${new URLSearchParams({
        error: 'cancelled',
        state: mobileAuthReq.state
      }).toString()}`;
      setMobileAuthReq(null);
      window.location.href = errUrl;
    };

    return (
      <div className="relative min-h-screen w-full overflow-x-hidden academic-canvas text-slate-900 dark:text-slate-100 flex items-center justify-center p-5 font-sans">
        <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#0B1222]/95 p-7 text-[#F8FAFC] shadow-[0_32px_72px_-20px_rgba(0,0,0,0.88)] backdrop-blur-2xl">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
            style={{ background: 'linear-gradient(90deg, #FF9500 0%, #C026D3 52%, #22D3EE 100%)' }}
          />
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl sgpi-btn-gradient shadow-lg mb-4">
              <School className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              {isBN ? 'EduCampus অ্যাপে Google সাইন-ইন' : 'EduCampus App — Google Sign-In'}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isBN
                ? 'নিরাপদভাবে Google অ্যাকাউন্ট যাচাই করুন। সাইন-ইন সম্পন্ন হলেই আপনি স্বয়ংক্রিয়ভাবে Android অ্যাপে ফিরে যাবেন।'
                : 'Verify your Google account securely in Chrome. Once finished, you will return to the Android app automatically.'}
            </p>
          </div>

          {feedback && (
            <div
              className={`mt-5 rounded-xl border p-3.5 text-xs sm:text-sm ${
                feedback.type === 'success'
                  ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-200'
                  : 'border-rose-700/60 bg-rose-950/50 text-rose-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                )}
                <span className="font-medium leading-relaxed">{feedback.message}</span>
              </div>
              {feedback.type === 'error' && feedback.unauthorizedDomain && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyDomain(feedback.unauthorizedDomain!)}
                    className="px-3 py-1.5 rounded-lg bg-rose-900/80 border border-rose-700/80 text-white text-xs font-semibold cursor-pointer"
                  >
                    {copiedDomain
                      ? isBN ? 'কপি হয়েছে!' : 'Copied!'
                      : isBN ? `কপি: ${feedback.unauthorizedDomain}` : `Copy: ${feedback.unauthorizedDomain}`}
                  </button>
                  {feedback.firebaseConsoleUrl && (
                    <a
                      href={feedback.firebaseConsoleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                    >
                      {isBN ? 'Firebase Console খুলুন' : 'Open Firebase Console'}
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-6 space-y-3">
            {mobileDeepLinkUrl ? (
              <a
                href={mobileDeepLinkUrl}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 shadow-lg hover:opacity-95 transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isBN ? 'EduCampus অ্যাপে ফিরে যান' : 'Return to EduCampus App'}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading}
                className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-xl text-sm font-bold text-white border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.14] transition cursor-pointer disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>
                  {isGoogleLoading
                    ? isBN ? 'যাচাই হচ্ছে...' : 'Verifying...'
                    : isBN ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={cancelAndReturn}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
            >
              {isBN ? 'বাতিল করে অ্যাপে ফিরুন' : 'Cancel & Return to App'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden academic-canvas text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans transition-colors duration-200">
      {/* Subtle Ambient Orange, Purple & Cyan Backdrop Lighting */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="edu-float absolute -top-44 left-[12%] h-[580px] w-[580px] -translate-x-1/2 rounded-full blur-[135px] opacity-25 dark:opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(255, 149, 0, 0.52) 0%, transparent 68%)' }}
        />
        <div
          className="edu-float-reverse absolute top-[28%] -right-24 h-[560px] w-[560px] rounded-full blur-[145px] opacity-20 dark:opacity-38"
          style={{ background: 'radial-gradient(circle, rgba(147, 51, 234, 0.62) 0%, transparent 70%)' }}
        />
        <div
          className="edu-float absolute -bottom-48 left-[48%] h-[460px] w-[460px] rounded-full blur-[140px] opacity-15 dark:opacity-26"
          style={{ background: 'radial-gradient(circle, rgba(34, 211, 238, 0.38) 0%, transparent 70%)', animationDelay: '-6s' }}
        />
      </div>

      {/* Floating Glass Institutional Top Bar */}
      <header className="relative z-20 sticky top-0 border-b border-slate-200/75 bg-white/80 backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#0B1222]/82 shadow-sm dark:shadow-[0_14px_38px_-14px_rgba(0,0,0,0.75)]">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-55 dark:opacity-75"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,149,0,0.5) 28%, rgba(168,85,247,0.6) 55%, rgba(34,211,238,0.45) 82%, transparent 100%)',
          }}
        />
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 px-5 sm:px-8 py-3">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setShowPublicResults(false);
              setShowPublicDirectory(false);
              setShowPublicNotices(false);
            }}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 max-w-full cursor-pointer text-left group"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl sgpi-btn-gradient text-white shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-[0_8px_20px_-6px_rgba(255,149,0,0.45)]">
              <School className="h-5 w-5" />
            </div>
            <span className="text-xs sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] leading-tight truncate sm:whitespace-nowrap sm:shrink-0">
              {isBN ? 'শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট' : 'Shariatpur Government Polytechnic Institute'}
            </span>
          </button>

          {/* Clean Single-Line Text Navigation */}
          <nav className="flex flex-wrap items-center gap-5 sm:gap-7 text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              data-active={showPublicResults}
              onClick={() => {
                const next = !showPublicResults;
                setShowPublicResults(next);
                if (next) {
                  setShowPublicDirectory(false);
                  setShowPublicNotices(false);
                }
              }}
              className={`edu-nav-link whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showPublicResults ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isBN ? 'বোর্ড রেজাল্ট' : 'Board Results'}
            </button>

            <button
              type="button"
              data-active={showPublicNotices}
              onClick={() => {
                const next = !showPublicNotices;
                setShowPublicNotices(next);
                if (next) {
                  setShowPublicResults(false);
                  setShowPublicDirectory(false);
                }
              }}
              className={`edu-nav-link whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showPublicNotices ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isBN ? 'BTEB নোটিশ' : 'BTEB Notices'}
            </button>

            <button
              type="button"
              data-active={showPublicDirectory}
              onClick={() => {
                const next = !showPublicDirectory;
                setShowPublicDirectory(next);
                if (next) {
                  setShowPublicResults(false);
                  setShowPublicNotices(false);
                }
              }}
              className={`edu-nav-link whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showPublicDirectory ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isBN ? 'শিক্ষক ডিরেক্টরি' : 'Faculty'}
            </button>
          </nav>

          {/* Compact Language + Theme Action Zone */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-xl border border-slate-200/85 bg-slate-100/80 p-0.5 backdrop-blur-md dark:border-white/[0.09] dark:bg-[#070B16]/75">
              <button
                type="button"
                onClick={() => setLanguage('BN')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  language === 'BN'
                    ? 'sgpi-btn-gradient text-white shadow-sm'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLanguage('EN')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  language === 'EN'
                    ? 'sgpi-btn-gradient text-white shadow-sm'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="group flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/85 bg-white/85 text-slate-600 hover:border-orange-400/50 dark:border-white/[0.09] dark:bg-white/[0.045] dark:text-[#94A3B8] dark:hover:border-orange-400/45 dark:hover:text-white transition-all cursor-pointer"
              title={isBN ? 'থিম পরিবর্তন' : 'Toggle Theme'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#FF9500] transition-transform duration-300 group-hover:rotate-45" />
              ) : (
                <Moon className="h-4 w-4 text-purple-600 transition-transform duration-300 group-hover:-rotate-12" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-8 lg:py-10 max-w-7xl mx-auto w-full">
        {showPublicResults ? (
          <div className="edu-enter w-full max-w-5xl mx-auto">
            <OnlineResultPortal isGuestView onBackToAuth={() => setShowPublicResults(false)} />
          </div>
        ) : showPublicNotices ? (
          <div className="edu-enter w-full">
            <BtebNoticeBoard isGuestView onBackToAuth={() => setShowPublicNotices(false)} />
          </div>
        ) : showPublicDirectory ? (
          <div className="edu-enter w-full">
            <PublicFacultyDirectory isGuestView onBackToAuth={() => setShowPublicDirectory(false)} />
          </div>
        ) : (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
            {/* Left Cinematic Campus Showcase Column */}
            <div className="edu-enter lg:col-span-7 relative overflow-hidden rounded-[28px] border border-slate-200/80 dark:border-white/[0.11] shadow-2xl shadow-slate-900/20 dark:shadow-[0_32px_70px_-22px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.10)] min-h-[420px] sm:min-h-[490px] lg:min-h-[640px] flex flex-col justify-end bg-[#070B16] group">
              <img
                src="/assets/aistudio/image_46362825.png"
                alt="Shariatpur Government Polytechnic Institute Main Gate"
                referrerPolicy="no-referrer"
                className="ken-burns-bg absolute inset-0 h-full w-full object-cover object-[center_26%] saturate-[1.02] transition-opacity duration-500"
              />
              {/* Cinematic multi-stop dark scrim */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(7,11,22,0.10) 0%, rgba(7,11,22,0.20) 32%, rgba(7,11,22,0.78) 63%, rgba(7,11,22,0.97) 100%)',
                }}
              />
              {/* Elegant ambient orange / purple / cyan rim lighting */}
              <div
                className="pointer-events-none absolute inset-0 opacity-60"
                style={{
                  background:
                    'radial-gradient(75% 52% at 6% 100%, rgba(255,149,0,0.26) 0%, transparent 65%), radial-gradient(68% 55% at 96% 96%, rgba(147,51,234,0.32) 0%, transparent 65%), radial-gradient(50% 40% at 85% 6%, rgba(34,211,238,0.14) 0%, transparent 62%)',
                }}
              />
              {/* Top subtle glass rim line */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-70"
                style={{
                  background: 'linear-gradient(90deg, rgba(255,149,0,0.65) 0%, rgba(168,85,247,0.6) 55%, rgba(34,211,238,0.4) 100%)',
                }}
              />

              <div className="relative z-10 p-6 sm:p-9 lg:p-10 text-white space-y-5">
                <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-white/15 bg-[#0B1222]/55 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-slate-100/95 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  <span>{isBN ? 'বাংলাদেশ কারিগরি শিক্ষা বোর্ড অধিভুক্ত' : 'Affiliated with BTEB'}</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span>{isBN ? 'প্রবিধান-২০২২' : 'Probidhan-2022'}</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span className="text-[#22D3EE]">{isBN ? 'ডিজিটাল ক্যাম্পাস' : 'Digital Campus'}</span>
                </div>

                <h2
                  className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold leading-[1.1] tracking-[-0.03em] max-w-xl text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]"
                  style={{ textWrap: 'balance' }}
                >
                  {isBN
                    ? 'শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট'
                    : 'Shariatpur Government Polytechnic Institute'}
                </h2>

                <p className="text-sm sm:text-[15px] text-slate-200/90 max-w-lg leading-relaxed">
                  {isBN
                    ? 'হাজিরা, মিডটার্ম, ক্লাস টেস্ট, কুইজ, গ্রেডশিট, টেবুলেশন শিট, মেরিট লিস্ট ও লাইভ BTEB নোটিশ — আধুনিক ও সমন্বিত শিক্ষা ব্যবস্থাপনায়।'
                    : 'Attendance, midterm exams, class tests, quizzes, grade sheets, tabulation sheets, merit lists, and live BTEB notices in one unified academic workspace.'}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPublicResults(true)}
                    className="group/cta sgpi-btn-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="h-4 w-4 transition-transform duration-200 group-hover/cta:rotate-12" />
                    <span>{isBN ? 'ফলাফল যাচাই করুন' : 'Check Results'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPublicNotices(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.09] backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:border-[#22D3EE]/50 hover:bg-white/[0.16] cursor-pointer whitespace-nowrap"
                  >
                    <Bell className="h-4 w-4 text-[#22D3EE]" />
                    <span>{isBN ? 'লাইভ নোটিশ বোর্ড' : 'Live Notices'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPublicDirectory(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.09] backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:border-[#A855F7]/50 hover:bg-white/[0.16] cursor-pointer whitespace-nowrap"
                  >
                    <Users className="h-4 w-4 text-[#A855F7]" />
                    <span>{isBN ? 'শিক্ষকবৃন্দ' : 'Faculty List'}</span>
                  </button>
                </div>

                {/* Refined Glass Academic Statistics Strip */}
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-2 max-w-md tabular-nums">
                  <div className="rounded-2xl border border-white/[0.12] bg-[#0B1222]/58 px-3.5 py-2.5 backdrop-blur-md">
                    <div className="text-lg sm:text-xl font-extrabold text-white tracking-tight">4 Years</div>
                    <div className="text-[10.5px] font-medium text-slate-300/90 mt-0.5">{isBN ? 'ডিপ্লোমা প্রোগ্রাম' : 'Diploma Program'}</div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.12] bg-[#0B1222]/58 px-3.5 py-2.5 backdrop-blur-md">
                    <div className="text-lg sm:text-xl font-extrabold text-white tracking-tight">8 Sem.</div>
                    <div className="text-[10.5px] font-medium text-slate-300/90 mt-0.5">{isBN ? 'সেমিস্টার ট্র্যাকিং' : 'Full Tracking'}</div>
                  </div>
                  <div className="rounded-2xl border border-emerald-400/25 bg-[#0B1222]/58 px-3.5 py-2.5 backdrop-blur-md">
                    <div className="flex items-center gap-1.5 text-lg sm:text-xl font-extrabold text-emerald-300 tracking-tight">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                      Live
                    </div>
                    <div className="text-[10.5px] font-medium text-slate-300/90 mt-0.5">{isBN ? 'BTEB নোটিশ সিঙ্ক' : 'Board Notice Sync'}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Floating Glass Authentication Card */}
            <div className="edu-enter lg:col-span-5 flex flex-col justify-center" style={{ animationDelay: '90ms' }}>
              <div className="relative w-full overflow-hidden rounded-[28px] border border-white/[0.11] bg-[#0B1222]/86 p-6 sm:p-7 text-[#F8FAFC] shadow-[0_32px_72px_-20px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-2xl">
                {/* Top Luminous Gradient Edge */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-[3px] opacity-90"
                  style={{
                    background: 'linear-gradient(90deg, #FF9500 0%, #C026D3 52%, #22D3EE 100%)',
                  }}
                />
                {/* Soft internal top-right glow */}
                <div
                  className="pointer-events-none absolute -top-24 -right-24 h-52 w-52 rounded-full blur-3xl opacity-30"
                  style={{ background: 'radial-gradient(circle, rgba(147,51,234,0.8) 0%, transparent 72%)' }}
                />

                <div className="relative z-10">
                <div className="mb-5">
                  <h3 className="text-xl font-extrabold tracking-tight text-white">
                    {isBN ? 'পোর্টালে প্রবেশ করুন' : 'Sign in to Campus Portal'}
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    {isBN ? 'আপনার ভূমিকা নির্বাচন করে লগইন বা নিবন্ধন করুন।' : 'Select your role below to sign in or register.'}
                  </p>
                </div>
              {/* Role Selection Tabs */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1.5 bg-[#070B16]/82 border border-white/[0.08] rounded-2xl mb-5 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => handleRoleChange('STUDENT')}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[10.5px] font-bold transition-all duration-200 cursor-pointer ${
                    selectedRole === 'STUDENT'
                      ? 'sgpi-btn-gradient text-white scale-[1.02]'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  <span className="truncate">{language === 'BN' ? 'শিক্ষার্থী' : 'Student'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('TEACHER')}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[10.5px] font-bold transition-all duration-200 cursor-pointer ${
                    selectedRole === 'TEACHER'
                      ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_8px_20px_-6px_rgba(16,185,129,0.55)] scale-[1.02]'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <UserCheck className="h-4 w-4" />
                  <span className="truncate">{language === 'BN' ? 'শিক্ষক' : 'Teacher'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('HOD')}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[10.5px] font-bold transition-all duration-200 cursor-pointer ${
                    selectedRole === 'HOD'
                      ? 'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-[0_8px_20px_-6px_rgba(168,85,247,0.55)] scale-[1.02]'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <Award className="h-4 w-4" />
                  <span className="truncate">{language === 'BN' ? 'বিভাগীয় প্রধান' : 'Head of Dept'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('PRINCIPAL')}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[10.5px] font-bold transition-all duration-200 cursor-pointer ${
                    selectedRole === 'PRINCIPAL'
                      ? 'bg-gradient-to-br from-amber-400 to-[#FF9500] text-slate-950 shadow-[0_8px_20px_-6px_rgba(255,149,0,0.55)] scale-[1.02]'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <Award className={`h-4 w-4 ${selectedRole === 'PRINCIPAL' ? 'text-slate-950' : 'text-amber-400'}`} />
                  <span className="truncate">{language === 'BN' ? 'অধ্যক্ষ' : 'Principal'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRoleChange('ADMIN')}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[10.5px] font-bold transition-all duration-200 cursor-pointer ${
                    selectedRole === 'ADMIN'
                      ? 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-[0_8px_20px_-6px_rgba(244,63,94,0.55)] scale-[1.02]'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <Shield className={`h-4 w-4 ${selectedRole === 'ADMIN' ? 'text-white' : 'text-rose-400'}`} />
                  <span className="truncate">{language === 'BN' ? 'মাস্টার অ্যাডমিন' : 'Admin'}</span>
                </button>
              </div>

              {/* Mode Switcher: Login vs Register */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 truncate">
                    {selectedRole === 'STUDENT' && <GraduationCap className="h-4 w-4 text-[#FF9500] shrink-0" />}
                    {selectedRole === 'TEACHER' && <UserCheck className="h-4 w-4 text-emerald-400 shrink-0" />}
                    {selectedRole === 'HOD' && <Award className="h-4 w-4 text-[#A855F7] shrink-0" />}
                    {selectedRole === 'PRINCIPAL' && <Award className="h-4 w-4 text-amber-400 shrink-0" />}
                    {selectedRole === 'ADMIN' && <Shield className="h-4 w-4 text-rose-400 shrink-0" />}

                    <span className="truncate">
                      {selectedRole === 'ADMIN' && (language === 'BN' ? 'অ্যাডমিন প্যানেল (কেন্দ্রীয় নিয়ন্ত্রণ)' : 'System Admin Panel')}
                      {selectedRole === 'PRINCIPAL' && (language === 'BN' ? 'অধ্যক্ষ প্যানেল (একাডেমিক ও প্রশাসন)' : 'Principal Executive Panel')}
                      {selectedRole === 'HOD' && (language === 'BN' ? 'বিভাগীয় প্রধান পোর্টাল' : 'Department Head Portal')}
                      {selectedRole === 'TEACHER' && (language === 'BN' ? 'শিক্ষক ও ফ্যাকাল্টি পোর্টাল' : 'Faculty & Instructor Portal')}
                      {selectedRole === 'STUDENT' && (language === 'BN' ? 'শিক্ষার্থী স্টাডি পোর্টাল' : 'Student Study Portal')}
                    </span>
                  </span>
                </div>

                {/* Mode tabs */}
                <div className="flex items-center gap-1 bg-[#070B16]/85 border border-white/[0.08] rounded-xl p-1 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => { setAuthMode('LOGIN'); setFeedback(null); }}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      authMode === 'LOGIN'
                        ? 'bg-white/[0.14] text-white shadow-inner border border-white/[0.10]'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {isBN ? 'লগইন' : 'Log In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('REGISTER'); setFeedback(null); }}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      authMode === 'REGISTER'
                        ? 'bg-white/[0.14] text-white shadow-inner border border-white/[0.10]'
                        : 'text-[#94A3B8] hover:text-white'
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

              {feedback.type === 'error' && (feedback.openInNewTabUrl || feedback.unauthorizedDomain) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {feedback.unauthorizedDomain && (
                    <button
                      type="button"
                      onClick={() => handleCopyDomain(feedback.unauthorizedDomain!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-900/80 border border-rose-700/80 hover:bg-rose-800 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      <span>
                        {copiedDomain
                          ? isBN
                            ? 'কপি হয়েছে!'
                            : 'Copied!'
                          : isBN
                          ? `ডোমেইন কপি করুন: ${feedback.unauthorizedDomain}`
                          : `Copy Domain: ${feedback.unauthorizedDomain}`}
                      </span>
                    </button>
                  )}
                  {feedback.firebaseConsoleUrl && (
                    <a
                      href={feedback.firebaseConsoleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold transition"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>
                        {isBN
                          ? 'Firebase Authorized Domains খুলুন'
                          : 'Open Firebase Authorized Domains'}
                      </span>
                    </a>
                  )}
                  {feedback.openInNewTabUrl && (
                    <a
                      href={feedback.openInNewTabUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-800/80 hover:bg-rose-700 text-white text-xs font-semibold transition"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>
                        {isNativeApp()
                          ? isBN
                            ? 'Chrome ব্রাউজারে ওয়েব পোর্টাল খুলুন'
                            : 'Open Web Portal in Chrome'
                          : isBN
                          ? 'নতুন ট্যাবে খুলে গুগল লগইন করুন'
                          : 'Open in New Tab for Google Sign-In'}
                      </span>
                    </a>
                  )}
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
            <form key={`login-${selectedRole}`} onSubmit={handleLoginSubmit} className="edu-enter space-y-4">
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
                    className="w-full rounded-xl border border-white/[0.11] bg-[#070B16]/78 pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/25"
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
                    className="text-[11px] font-semibold text-[#A855F7] hover:text-[#FF9500] transition-colors cursor-pointer"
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
                    className="w-full rounded-xl border border-white/[0.11] bg-[#070B16]/78 pl-10 pr-10 py-3 text-sm text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-[#FF9500] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-[#94A3B8] hover:text-slate-200 transition-colors">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="rounded border-white/20 bg-[#070B16] accent-[#FF9500] h-4 w-4 cursor-pointer"
                  />
                  <span>{isBN ? 'এই ডিভাইসে আমাকে লগইন রাখুন' : 'Keep me logged in on this device'}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`group w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-sm font-bold text-white transition-all duration-200 mt-2 disabled:opacity-70 cursor-pointer ${
                  selectedRole === 'STUDENT'
                    ? 'sgpi-btn-gradient'
                    : selectedRole === 'TEACHER'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-[0_12px_28px_-8px_rgba(16,185,129,0.5)]'
                    : selectedRole === 'HOD'
                    ? 'sgpi-btn-gradient'
                    : selectedRole === 'PRINCIPAL'
                    ? 'bg-gradient-to-r from-[#FF9500] to-amber-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-[0_12px_28px_-8px_rgba(255,149,0,0.5)]'
                    : 'bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 shadow-[0_12px_28px_-8px_rgba(244,63,94,0.5)]'
                }`}
              >
                {isSubmitting && (
                  <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                )}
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
                {!isSubmitting && (
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                )}
              </button>

              <div className="relative my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/[0.14] to-white/[0.14]" />
                <span className="text-[10px] text-[#94A3B8] uppercase tracking-[0.16em] font-bold shrink-0">
                  {language === 'BN' ? 'অথবা ক্লাউড লগইন' : 'OR CLOUD LOGIN'}
                </span>
                <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/[0.14] to-white/[0.14]" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold text-white border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.10] hover:border-white/[0.22] hover:shadow-[0_10px_24px_-12px_rgba(255,255,255,0.18)] transition-all duration-200 cursor-pointer disabled:opacity-60"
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
                    : waitingForBrowserAuth
                    ? (language === 'BN' ? 'Chrome-এ আবার খুলুন' : 'Re-open Google Sign-In in Chrome')
                    : (language === 'BN' ? 'Google দিয়ে সাইন-ইন করুন' : 'Sign In with Google')}
                </span>
              </button>
            </form>
          ) : (
            /* REGISTER FORM */
            <form key={`register-${selectedRole}`} onSubmit={handleRegisterSubmit} className="edu-enter space-y-3.5">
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
                          placeholder={isBN ? 'শিক্ষার্থীর পুরো নাম লিখুন' : 'Enter student full name'}
                          className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                          placeholder={isBN ? 'রোল বা আইডি নম্বর' : 'Roll or student ID number'}
                          className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                          placeholder={isBN ? 'শিক্ষকের পুরো নাম লিখুন' : 'Enter faculty full name'}
                          className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Designation</label>
                      <select
                        value={regDesignation}
                        onChange={e => setRegDesignation(e.target.value)}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                          placeholder={isBN ? 'মোবাইল নম্বর লিখুন' : 'Enter mobile number'}
                          className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        placeholder={isBN ? 'শিক্ষকের ইমেইল এড্রেস লিখুন' : 'Enter faculty email address'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        placeholder={isBN ? 'পাসওয়ার্ড দিন' : 'Create password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                      <input
                        type="password"
                        required
                        value={regTeacherConfirmPass}
                        onChange={e => setRegTeacherConfirmPass(e.target.value)}
                        placeholder={isBN ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        placeholder={isBN ? 'বিভাগীয় প্রধানের নাম লিখুন' : 'Enter Head of Department name'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Department</label>
                      <select
                        value={regHodDept}
                        onChange={e => setRegHodDept(e.target.value)}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                          placeholder={isBN ? 'ইমেইল এড্রেস লিখুন' : 'Enter email address'}
                          className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        placeholder={isBN ? 'পাসওয়ার্ড দিন' : 'Create password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                      <input
                        type="password"
                        required
                        value={regHodConfirmPass}
                        onChange={e => setRegHodConfirmPass(e.target.value)}
                        placeholder={isBN ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        placeholder={isBN ? 'পাসওয়ার্ড দিন' : 'Create password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{language === 'BN' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}</label>
                      <input
                        type="password"
                        required
                        value={regPrincipalConfirmPass}
                        onChange={e => setRegPrincipalConfirmPass(e.target.value)}
                        placeholder={isBN ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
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
                        placeholder={isBN ? 'পাসওয়ার্ড দিন' : 'Create password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">{language === 'BN' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}</label>
                      <input
                        type="password"
                        required
                        value={regAdminConfirmPass}
                        onChange={e => setRegAdminConfirmPass(e.target.value)}
                        placeholder={isBN ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm password'}
                        className="w-full rounded-xl border border-white/[0.10] bg-[#070B16]/78 px-3 py-2 text-xs text-white transition-all duration-200 focus:border-[#FF9500]/70 focus:bg-[#070B16]/95 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/20"
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="group sgpi-btn-gradient w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-xs sm:text-sm font-bold text-white transition-all duration-200 mt-3 disabled:opacity-65 cursor-pointer"
              >
                {isSubmitting && (
                  <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                )}
                <span>
                  {isSubmitting
                    ? (language === 'BN' ? 'সংরক্ষণ হচ্ছে...' : 'Saving to Database...')
                    : (language === 'BN' ? 'অ্যাকাউন্ট নিবন্ধন সম্পন্ন করুন' : 'Register Account & Enter Campus App')}
                </span>
                {!isSubmitting && (
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                )}
              </button>
            </form>
          )}

          {/* Academic Support & Form Reset */}
          <div className="mt-6 pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#94A3B8]">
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
                className="text-[#FF9500] hover:text-[#A855F7] underline font-semibold transition-colors text-xs shrink-0 cursor-pointer"
              >
                {language === 'BN' ? 'ফর্ম ক্লিয়ার করুন' : 'Clear Form'}
              </button>
            )}
          </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Clean Institutional Footer with Prominent Creator Credit */}
      <footer className="relative z-10 py-5 px-4 border-t border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-[#0c1425]/78 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
          <div className="text-xs text-slate-500 dark:text-[#94A3B8]">
            {isBN
              ? '© ২০২৬ শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট · সমন্বিত শিক্ষা ব্যবস্থাপনা'
              : '© 2026 Shariatpur Government Polytechnic Institute · Integrated Academic Portal'}
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 dark:border-white/[0.12] bg-orange-500/10 dark:bg-[rgba(20,30,52,0.75)] px-4 py-1.5 text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-[#F8FAFC] shadow-sm backdrop-blur-md">
            <span className="text-slate-500 dark:text-[#94A3B8]">
              {isBN ? 'তৈরি ও ডেভেলপ করেছেন:' : 'Created & Developed by'}
            </span>
            <span className="font-extrabold tracking-wide sgpi-text-gradient">
              MD. Mehedi Hasan
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
