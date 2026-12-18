import React from 'react';
import { useApp } from '../../context/AppContext';
import { Phone, BookOpen, Shield } from 'lucide-react';

export const CampusInfoModule: React.FC = () => {
  const { language, systemSettings } = useApp();
  const isBN = language === 'BN';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
          {isBN ? 'প্রতিষ্ঠান ও ক্যাম্পাস তথ্য' : 'Institution & Campus Information'}
        </h1>
        <p className="text-xs text-slate-500">
          {isBN
            ? 'ক্যাম্পাসের সাধারণ নির্দেশিকা, জরুরি যোগাযোগ নম্বর এবং কেন্দ্রীয় গ্রন্থাগার তথ্য।'
            : 'Campus guide, official helplines, central library hours, and institutional details.'}
        </p>
      </div>

      {/* Campus Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 border border-indigo-900/40 text-white p-6 sm:p-8 shadow-xl">
        <p className="text-xs font-semibold text-indigo-400">
          {isBN ? 'প্রাতিষ্ঠানিক ক্যাম্পাস' : 'Institutional Campus'}
        </p>
        <h2 className="mt-1.5 text-xl font-bold sm:text-2xl tracking-tight">
          {systemSettings.campusName || (isBN ? 'ক্যাম্পাস ম্যানেজমেন্ট পোর্টাল' : 'EduCampus Portal')}
        </h2>
        <p className="mt-1 text-xs text-slate-300">
          {systemSettings.campusAddress || (isBN ? 'মূল একাডেমিক ভবন ও ক্যাম্পাস প্রাঙ্গণ' : 'Main Academic Building & Campus Grounds')}
        </p>
      </div>

      {/* Grid Features */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Contact Info */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 mb-3">
            <Phone className="h-5 w-5 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBN ? 'অফিসিয়াল ও জরুরি যোগাযোগ' : 'Official Contacts'}
            </h3>
          </div>
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div>{isBN ? `দাপ্তরিক ফোন: ${systemSettings.contactPhone || '+880 1700-000000'}` : `Office Phone: ${systemSettings.contactPhone || '+880 1700-000000'}`}</div>
            <div>{isBN ? `ইমেইল: ${systemSettings.officialEmail || 'info@campus.edu'}` : `Email: ${systemSettings.officialEmail || 'info@campus.edu'}`}</div>
            {systemSettings.collegeCode && (
              <div>{isBN ? `প্রতিষ্ঠান কোড: ${systemSettings.collegeCode}` : `Institute Code: ${systemSettings.collegeCode}`}</div>
            )}
          </div>
        </div>

        {/* Library Info */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen className="h-5 w-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBN ? 'সেন্ট্রাল লাইব্রেরি' : 'Central Library'}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isBN
              ? 'রবিবার - বৃহস্পতিবার: সকাল ০৮:৩০ - বিকাল ০৫:০০। একাডেমিক রেফারেন্স বই, জার্নাল এবং ই-রিসোর্স সুবিধা।'
              : 'Open Sunday - Thursday: 08:30 AM - 05:00 PM. Access course reference textbooks, journals, and study archives.'}
          </p>
        </div>

        {/* Accreditation */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="h-5 w-5 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBN ? 'একাডেমিক মানদণ্ড ও বোর্ড' : 'Academic Standards'}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isBN
              ? 'জাতীয় ও আন্তর্জাতিক একাডেমিক মানদণ্ড অনুযায়ী পরিচালিত সেমিস্টার ও ক্রেডিট ভিত্তিক শিক্ষা কার্যক্রম।'
              : 'Structured academic curricula, attendance tracking, and transparent semester assessment system.'}
          </p>
        </div>
      </div>
    </div>
  );
};
