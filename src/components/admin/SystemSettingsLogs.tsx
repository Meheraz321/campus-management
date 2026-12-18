import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { InstitutionType } from '../../types';
import { apiFetch } from '../../lib/api';
import { Database, Download, CheckCircle2, Building2, Save } from 'lucide-react';

export const SystemSettingsLogs: React.FC = () => {
  const {
    systemLogs,
    refreshWorkspaceData,
    language,
    institutionType,
    systemSettings,
    applyInstitutionProfile,
    resetInstitutionProfile
  } = useApp();
  const isBN = language === 'BN';
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [formType, setFormType] = useState<InstitutionType>(institutionType);
  const [formName, setFormName] = useState(systemSettings.campusName || '');
  const [formTagline, setFormTagline] = useState(systemSettings.campusTagline || '');
  const [formCode, setFormCode] = useState(systemSettings.collegeCode || '');
  const [formEiin, setFormEiin] = useState(systemSettings.eiinNumber || '');
  const [formEmail, setFormEmail] = useState(systemSettings.officialEmail || '');
  const [formPhone, setFormPhone] = useState(systemSettings.contactPhone || '');
  const [formAddress, setFormAddress] = useState(systemSettings.campusAddress || '');
  const [formYear, setFormYear] = useState(systemSettings.academicYear || '2026');

  useEffect(() => {
    setFormType(institutionType);
    setFormName(systemSettings.campusName || '');
    setFormTagline(systemSettings.campusTagline || '');
    setFormCode(systemSettings.collegeCode || '');
    setFormEiin(systemSettings.eiinNumber || '');
    setFormEmail(systemSettings.officialEmail || '');
    setFormPhone(systemSettings.contactPhone || '');
    setFormAddress(systemSettings.campusAddress || '');
    setFormYear(systemSettings.academicYear || '2026');
  }, [institutionType, systemSettings]);

  const handleSaveInstitution = (e: React.FormEvent) => {
    e.preventDefault();
    applyInstitutionProfile({
      institutionType: formType,
      campusName: formName.trim(),
      campusTagline: formTagline.trim(),
      collegeCode: formCode.trim(),
      eiinNumber: formEiin.trim(),
      officialEmail: formEmail.trim(),
      contactPhone: formPhone.trim(),
      campusAddress: formAddress.trim(),
      academicYear: formYear.trim() || '2026'
    });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 4000);
  };

  const handleBackup = async () => {
    setIsBackingUp(true);
    setBackupSuccess(false);
    setBackupError(null);
    try {
      const snapshot = await apiFetch<any>('/api/system/backup');
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `campus-db-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupSuccess(true);
      await refreshWorkspaceData();
      setTimeout(() => setBackupSuccess(false), 5000);
    } catch (err: any) {
      setBackupError(err?.message || (isBN ? 'ব্যাকআপ ডাউনলোড করা যায়নি।' : 'Failed to export database backup.'));
    } finally {
      setIsBackingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
          {isBN ? 'প্রতিষ্ঠান সেটিংস, অডিট লগ ও ডাটাবেস' : 'Institution Settings, Audit Logs & Database'}
        </h1>
        <p className="text-xs text-slate-500">
          {isBN
            ? 'আপনার বিশ্ববিদ্যালয় বা পলিটেকনিক ইনস্টিটিউটের নাম, ধরন ও প্রাতিষ্ঠানিক তথ্য নির্ধারণ এবং ব্যাকআপ ব্যবস্থাপনা।'
            : 'Configure your University or Polytechnic Institute branding, view audit logs, and export backups.'}
        </p>
      </div>

      {/* Institution Configuration Card */}
      <form
        onSubmit={handleSaveInstitution}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBN ? 'প্রতিষ্ঠানের ধরন ও তথ্য সেটআপ' : 'Institution Profile & Design Mode'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetInstitutionProfile}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
          >
            {isBN ? 'ডিফল্ট রিসেট করুন' : 'Reset to Generic'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'প্রতিষ্ঠানের ধরন' : 'Institution Type'}
            </label>
            <select
              value={formType}
              onChange={e => setFormType(e.target.value as InstitutionType)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="UNIVERSITY">{isBN ? 'বিশ্ববিদ্যালয় (University)' : 'University'}</option>
              <option value="POLYTECHNIC">{isBN ? 'পলিটেকনিক ইনস্টিটিউট (Polytechnic Institute)' : 'Polytechnic Institute'}</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'প্রতিষ্ঠানের নাম' : 'Institution Name'}
            </label>
            <input
              type="text"
              value={formName}
              onChange={e => setFormName(e.target.value)}
              placeholder={
                formType === 'UNIVERSITY'
                  ? (isBN ? 'যেমন: বাংলাদেশ বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়' : 'e.g. National University of Engineering')
                  : (isBN ? 'যেমন: ঢাকা সরকারি পলিটেকনিক ইনস্টিটিউট' : 'e.g. National Polytechnic Institute')
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'প্রতিষ্ঠান কোড' : 'Institute / University Code'}
            </label>
            <input
              type="text"
              value={formCode}
              onChange={e => setFormCode(e.target.value)}
              placeholder="e.g. PI-50112"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'EIIN / অনুমোদন নম্বর' : 'EIIN / Accreditation ID'}
            </label>
            <input
              type="text"
              value={formEiin}
              onChange={e => setFormEiin(e.target.value)}
              placeholder="e.g. 133452"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'শিক্ষাবর্ষ / সেশন' : 'Academic Session'}
            </label>
            <input
              type="text"
              value={formYear}
              onChange={e => setFormYear(e.target.value)}
              placeholder="2026"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'অফিসিয়াল ইমেইল' : 'Official Email'}
            </label>
            <input
              type="email"
              value={formEmail}
              onChange={e => setFormEmail(e.target.value)}
              placeholder="info@institution.edu"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'যোগাযোগের ফোন নম্বর' : 'Contact Phone'}
            </label>
            <input
              type="text"
              value={formPhone}
              onChange={e => setFormPhone(e.target.value)}
              placeholder="+880 1700-000000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isBN ? 'ক্যাম্পাসের ঠিকানা' : 'Campus Address'}
            </label>
            <input
              type="text"
              value={formAddress}
              onChange={e => setFormAddress(e.target.value)}
              placeholder={isBN ? 'মূল একাডেমিক ক্যাম্পাস' : 'Main Academic Campus'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {settingsSaved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              {isBN ? 'প্রতিষ্ঠানের তথ্য সংরক্ষিত হয়েছে।' : 'Institution configuration saved.'}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              {isBN ? 'সবাই নিজ নিজ বিশ্ববিদ্যালয় বা পলিটেকনিকের নামে পোর্টালটি কাস্টমাইজ করতে পারবেন।' : 'Customize the portal for any University or Polytechnic Institute.'}
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{isBN ? 'তথ্য সংরক্ষণ করুন' : 'Save Institution Settings'}</span>
          </button>
        </div>
      </form>

      {/* Database Backup Tool */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBN ? 'সম্পূর্ণ ডাটাবেস স্ন্যাপশট ব্যাকআপ (JSON Export)' : 'Full Database Snapshot Backup (JSON Export)'}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {isBN
                ? 'MongoDB / সার্ভার ডাটাবেজের সকল নিবন্ধিত ইউজার, শিক্ষার্থী, শিক্ষক, নোটিশ ও একাডেমিক রেকর্ড ডাউনলোড করুন।'
                : 'Download a full live backup of all registered users, students, faculty, notices, and academic records.'}
            </p>
          </div>

          <button
            onClick={handleBackup}
            disabled={isBackingUp}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-indigo-700 disabled:opacity-50"
          >
            <Download className={`h-4 w-4 ${isBackingUp ? 'animate-bounce' : ''}`} />
            {isBackingUp
              ? isBN ? 'ব্যাকআপ তৈরি হচ্ছে...' : 'Exporting Backup...'
              : isBN ? 'ডাটাবেস ব্যাকআপ ডাউনলোড করুন' : 'Download Database Backup'}
          </button>
        </div>

        {backupSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {isBN
              ? 'সম্পূর্ণ ডাটাবেস ব্যাকআপ ফাইল সফলভাবে ডাউনলোড হয়েছে!'
              : 'Full database backup snapshot downloaded successfully!'}
          </div>
        )}

        {backupError && (
          <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
            {backupError}
          </div>
        )}
      </div>

      {/* Logs Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm text-slate-900 dark:text-white">
          {isBN ? 'সিস্টেম ইভেন্ট ও অডিট অ্যাক্টিভিটি লগ' : 'System Event & Audit Logs'}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="p-4 font-semibold">{isBN ? 'সময়' : 'Timestamp'}</th>
                <th className="p-4 font-semibold">{isBN ? 'ব্যবহারকারী' : 'User'}</th>
                <th className="p-4 font-semibold">{isBN ? 'অ্যাকশন' : 'Action'}</th>
                <th className="p-4 font-semibold">{isBN ? 'বিবরণ' : 'Details'}</th>
                <th className="p-4 font-semibold">{isBN ? 'আইপি অ্যাড্রেস' : 'IP Address'}</th>
                <th className="p-4 font-semibold">{isBN ? 'স্ট্যাটাস' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {systemLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center font-sans text-slate-400">
                    {isBN ? 'কোনো অডিট লগ পাওয়া যায়নি।' : 'No audit logs recorded yet.'}
                  </td>
                </tr>
              ) : (
                systemLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                    <td className="p-4 text-slate-500">{log.timestamp}</td>
                    <td className="p-4 font-sans font-bold text-slate-800 dark:text-slate-200">{log.user}</td>
                    <td className="p-4">
                      <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-4 font-sans text-slate-600 dark:text-slate-300">{log.details}</td>
                    <td className="p-4 text-slate-400">{log.ipAddress}</td>
                    <td className="p-4">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
