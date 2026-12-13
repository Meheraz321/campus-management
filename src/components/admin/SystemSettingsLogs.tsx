import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { Database, Download, CheckCircle2 } from 'lucide-react';

export const SystemSettingsLogs: React.FC = () => {
  const { systemLogs, refreshWorkspaceData, language } = useApp();
  const isBN = language === 'BN';
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);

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
      a.download = `educampus-db-backup-${new Date().toISOString().split('T')[0]}.json`;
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
          {isBN ? 'সিস্টেম অডিট লগ ও ডাটাবেস ব্যবস্থাপনা' : 'System Audit Logs & Database Management'}
        </h1>
        <p className="text-xs text-slate-500">
          {isBN
            ? 'সেন্ট্রাল ডাটাবেজে সংরক্ষিত সকল ইভেন্ট অডিট লগ এবং সম্পূর্ণ ডাটাবেস ব্যাকআপ এক্সপোর্ট।'
            : 'View live database audit logs and export a complete JSON snapshot backup of your campus records.'}
        </p>
      </div>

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
