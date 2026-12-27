import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Bell,
  Plus,
  Calendar,
  Trash2,
  FileText,
  X,
  Globe,
  RefreshCw,
  ExternalLink,
  Search,
  AlertCircle,
  MapPin,
  Phone,
  Image as ImageIcon,
  Clock,
  GraduationCap,
  CalendarDays,
  ChevronDown,
} from 'lucide-react';
import { BtebNoticeBoard } from '../common/BtebNoticeBoard';
import {
  safeExternalUrl,
  useSgpiPortal,
  type SgpiNoticeCategory,
} from '../../hooks/useSgpiPortal';

type NoticeCategoryFilter = 'ALL' | 'NOTICE' | 'EXAM' | 'HOLIDAY' | 'MANUAL';

const INITIAL_NOTICES_VISIBLE = 12;
const INITIAL_EVENTS_VISIBLE = 8;

export const NoticeEventManagement: React.FC = () => {
  const {
    role,
    notices,
    events,
    addNotice,
    deleteNotice,
    principalUser,
    hodUser,
    currentTeacher,
    adminUser,
    language,
  } = useApp();
  const isBN = language === 'BN';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [noticeTab, setNoticeTab] = useState<'CAMPUS' | 'BTEB'>('CAMPUS');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<NoticeCategoryFilter>('ALL');
  const [visibleNoticesCount, setVisibleNoticesCount] = useState(INITIAL_NOTICES_VISIBLE);
  const [visibleEventsCount, setVisibleEventsCount] = useState(INITIAL_EVENTS_VISIBLE);

  const {
    data: sgpiData,
    loading: sgpiLoading,
    refreshing: sgpiRefreshing,
    error: sgpiError,
    refresh: refreshSgpi,
  } = useSgpiPortal(isBN);

  const getDefaultPublisher = () => {
    if (role === 'TEACHER' && currentTeacher?.name) return `${currentTeacher.name} (Teacher)`;
    if (role === 'HOD' && hodUser?.name) return `${hodUser.name} (HOD)`;
    if (role === 'PRINCIPAL' && principalUser?.name) return `${principalUser.name} (Principal)`;
    if (role === 'ADMIN' && adminUser?.name) return `${adminUser.name} (Admin)`;
    if (principalUser?.name) return `${principalUser.name} (Principal)`;
    return isBN ? 'ক্যাম্পাস প্রশাসন' : 'Campus Administration';
  };

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    content: '',
    category: 'General' as 'General' | 'Academic' | 'Exam' | 'Event' | 'Emergency',
    publishedBy: getDefaultPublisher(),
    targetRole: 'ALL' as const,
    isImportant: false,
    attachmentName: 'Official_Notice_Doc.pdf',
  });

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    addNotice({
      ...noticeForm,
      publishedBy: noticeForm.publishedBy?.trim() || getDefaultPublisher(),
    });
    setNoticeForm({
      title: '',
      content: '',
      category: 'General',
      publishedBy: getDefaultPublisher(),
      targetRole: 'ALL',
      isImportant: false,
      attachmentName: 'Official_Notice_Doc.pdf',
    });
    setIsModalOpen(false);
  };

  const liveNotices = sgpiData?.notices || [];
  const liveEvents = sgpiData?.events || [];

  const q = searchQuery.trim().toLowerCase();

  const filteredManualNotices = useMemo(() => {
    if (categoryFilter !== 'ALL' && categoryFilter !== 'MANUAL') return [];
    if (!q) return notices;
    return notices.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.publishDate || '').toLowerCase().includes(q)
    );
  }, [notices, categoryFilter, q]);

  const filteredLiveNotices = useMemo(() => {
    if (categoryFilter === 'MANUAL') return [];
    return liveNotices.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.publishDate.toLowerCase().includes(q) ||
        item.isoDate.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [liveNotices, categoryFilter, q]);

  const filteredManualEvents = useMemo(() => {
    if (!q) return events;
    return events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q) ||
        (e.date || '').toLowerCase().includes(q) ||
        (e.location || '').toLowerCase().includes(q)
    );
  }, [events, q]);

  const filteredLiveEvents = useMemo(() => {
    if (!q) return liveEvents;
    return liveEvents.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.publishDate.toLowerCase().includes(q) ||
        e.isoDate.toLowerCase().includes(q) ||
        (e.location || '').toLowerCase().includes(q)
    );
  }, [liveEvents, q]);

  const totalNoticesCount = notices.length + liveNotices.length;
  const totalEventsCount = events.length + liveEvents.length;
  const shownLiveNotices = q
    ? filteredLiveNotices
    : filteredLiveNotices.slice(0, visibleNoticesCount);
  const shownLiveEvents = q
    ? filteredLiveEvents
    : filteredLiveEvents.slice(0, visibleEventsCount);
  const remainingLiveNotices = Math.max(0, filteredLiveNotices.length - shownLiveNotices.length);
  const remainingLiveEvents = Math.max(0, filteredLiveEvents.length - shownLiveEvents.length);

  const formattedUpdated = useMemo(() => {
    if (!sgpiData?.fetchedAt) return '';
    try {
      return new Date(sgpiData.fetchedAt).toLocaleString(isBN ? 'bn-BD' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }, [sgpiData?.fetchedAt, isBN]);

  const getSgpiCategoryMeta = (cat: SgpiNoticeCategory) => {
    if (cat === 'EXAM') {
      return {
        label: isBN ? 'পরীক্ষা' : 'Exam',
        badgeClass:
          'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60',
        icon: GraduationCap,
      };
    }
    if (cat === 'HOLIDAY') {
      return {
        label: isBN ? 'ছুটি' : 'Holiday',
        badgeClass:
          'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60',
        icon: CalendarDays,
      };
    }
    if (cat === 'EVENT') {
      return {
        label: isBN ? 'ইভেন্ট' : 'Event',
        badgeClass:
          'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60',
        icon: Calendar,
      };
    }
    return {
      label: isBN ? 'সাধারণ' : 'Notice',
      badgeClass:
        'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60',
      icon: Bell,
    };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {isBN ? 'ক্যাম্পাস নোটিশ ও ইভেন্ট বুলেটিন' : 'Campus Notices & Events Bulletin'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBN
              ? 'শরীয়তপুর পলিটেকনিকের অফিসিয়াল ওয়েবসাইট (shariatpur.polytech.gov.bd) থেকে সরাসরি নোটিশ ও ইভেন্ট।'
              : 'Live official notices and events synced from shariatpur.polytech.gov.bd alongside campus announcements.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {noticeTab === 'CAMPUS' && (
            <button
              type="button"
              onClick={() => void refreshSgpi()}
              disabled={sgpiLoading || sgpiRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${sgpiLoading || sgpiRefreshing ? 'animate-spin' : ''}`}
              />
              <span>{isBN ? 'সিঙ্ক করুন' : 'Sync Live'}</span>
            </button>
          )}

          {role !== 'STUDENT' && noticeTab === 'CAMPUS' && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {isBN ? 'নতুন নোটিশ দিন' : 'Publish Notice'}
            </button>
          )}
        </div>
      </div>

      {/* View Switcher: Campus & SGPI vs Live BTEB */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        <button
          type="button"
          onClick={() => setNoticeTab('CAMPUS')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            noticeTab === 'CAMPUS'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>
            {isBN
              ? `ক্যাম্পাস নোটিশ ও ইভেন্ট (${totalNoticesCount + totalEventsCount})`
              : `Campus Notices & Events (${totalNoticesCount + totalEventsCount})`}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setNoticeTab('BTEB')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            noticeTab === 'BTEB'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{isBN ? 'BTEB লাইভ নোটিশ বোর্ড' : 'BTEB Live Notice Board'}</span>
        </button>
      </div>

      {noticeTab === 'BTEB' ? (
        <BtebNoticeBoard embedded />
      ) : (
        <>
          {/* Official Source Link Strip */}
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900/50 dark:bg-emerald-950/25">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {isBN ? 'অফিসিয়াল লিংক সংযুক্ত' : 'Official Link Active'}
              </span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                shariatpur.polytech.gov.bd
              </span>
              {formattedUpdated && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <Clock className="h-3 w-3" />
                  {formattedUpdated}
                </span>
              )}
              {sgpiData?.stale && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  {isBN ? 'ক্যাশড সংস্করণ' : 'Cached'}
                </span>
              )}
            </div>

            <a
              href="https://shariatpur.polytech.gov.bd/pages/notices"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline dark:text-emerald-300 shrink-0"
            >
              <span>{isBN ? 'মূল ওয়েবসাইট দেখুন' : 'Open Official Website'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Search & Category Filter */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isBN
                    ? 'নোটিশ বা ইভেন্ট খুঁজুন (শিরোনাম বা তারিখ)...'
                    : 'Search notices or events by title or date...'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: isBN ? 'সবগুলো' : 'All' },
                  {
                    id: 'NOTICE',
                    label: isBN
                      ? `সাধারণ (${sgpiData?.counts.NOTICE ?? 0})`
                      : `General (${sgpiData?.counts.NOTICE ?? 0})`,
                  },
                  {
                    id: 'EXAM',
                    label: isBN
                      ? `পরীক্ষা (${sgpiData?.counts.EXAM ?? 0})`
                      : `Exam (${sgpiData?.counts.EXAM ?? 0})`,
                  },
                  {
                    id: 'HOLIDAY',
                    label: isBN
                      ? `ছুটি (${sgpiData?.counts.HOLIDAY ?? 0})`
                      : `Holiday (${sgpiData?.counts.HOLIDAY ?? 0})`,
                  },
                  ...(notices.length > 0
                    ? [
                        {
                          id: 'MANUAL' as const,
                          label: isBN
                            ? `ক্যাম্পাস (${notices.length})`
                            : `Local (${notices.length})`,
                        },
                      ]
                    : []),
                ] as Array<{ id: NoticeCategoryFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(tab.id);
                    setVisibleNoticesCount(INITIAL_NOTICES_VISIBLE);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    categoryFilter === tab.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Error Banner */}
          {sgpiError && (
            <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{sgpiError}</span>
              </div>
              <button
                type="button"
                onClick={() => void refreshSgpi()}
                className="self-start rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 sm:self-auto cursor-pointer"
              >
                {isBN ? 'আবার চেষ্টা করুন' : 'Retry'}
              </button>
            </div>
          )}

          {/* Published Announcements (Manual + Official SGPI Notices) */}
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-indigo-600" />
              {isBN
                ? `প্রকাশিত নোটিশসমূহ (${filteredManualNotices.length + filteredLiveNotices.length})`
                : `Published Announcements (${filteredManualNotices.length + filteredLiveNotices.length})`}
            </h2>

            {sgpiLoading &&
            filteredManualNotices.length === 0 &&
            filteredLiveNotices.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-32 animate-pulse rounded-3xl border border-slate-200/80 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/60"
                  />
                ))}
              </div>
            ) : filteredManualNotices.length === 0 && filteredLiveNotices.length === 0 ? (
              <div className="py-10 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-6">
                <Bell className="h-9 w-9 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
                  {q
                    ? isBN
                      ? 'কোনো নোটিশ খুঁজে পাওয়া যায়নি'
                      : 'No notices match your search'
                    : isBN
                    ? 'বর্তমানে কোনো নোটিশ নেই'
                    : 'No notices published yet'}
                </p>
                {!q && (
                  <p className="text-xs text-slate-400 mt-1">
                    {isBN
                      ? 'নতুন নোটিশ প্রকাশ করতে উপরের "নতুন নোটিশ দিন" বাটনে ক্লিক করুন।'
                      : 'Click "Publish Notice" above to create a campus announcement.'}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Manual Campus Notices */}
                  {filteredManualNotices.map((ntc) => (
                    <div
                      key={ntc.id}
                      className={`relative flex flex-col justify-between rounded-3xl border p-5 shadow-sm transition-all ${
                        ntc.isImportant
                          ? 'border-amber-300/80 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20'
                          : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                ntc.category === 'Exam'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                  : ntc.category === 'Event'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                              }`}
                            >
                              {ntc.category === 'Exam'
                                ? isBN
                                  ? 'পরীক্ষা'
                                  : 'Exam'
                                : ntc.category === 'Event'
                                ? isBN
                                  ? 'ইভেন্ট'
                                  : 'Event'
                                : isBN
                                ? 'সাধারণ'
                                : 'General'}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {isBN ? 'ক্যাম্পাস' : 'Campus'}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">
                            {ntc.publishDate}
                          </span>
                        </div>

                        <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                          {ntc.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {ntc.content}
                        </p>

                        {ntc.attachmentName && (
                          <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <FileText className="h-3.5 w-3.5 text-indigo-500" />
                            <span>{ntc.attachmentName}</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {isBN ? 'প্রকাশক: ' : 'Published by: '}
                          {ntc.publishedBy}
                        </span>
                        {role !== 'STUDENT' && (
                          <button
                            onClick={() => deleteNotice(ntc.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Live Official SGPI Notices */}
                  {shownLiveNotices.map((item) => {
                    const meta = getSgpiCategoryMeta(item.category);
                    const CatIcon = meta.icon;
                    const safeSource = safeExternalUrl(item.sourceUrl);
                    return (
                      <div
                        key={item.id}
                        className="relative flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:border-indigo-400/50 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                              >
                                <CatIcon className="h-3 w-3" />
                                {meta.label}
                              </span>
                              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                SGPI
                              </span>
                              {item.isNew && (
                                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                  {isBN ? 'নতুন' : 'NEW'}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {item.publishDate || item.isoDate}
                            </span>
                          </div>

                          <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                            {item.title}
                          </h3>

                          {(item.files.length > 0 || item.images.length > 0) && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {item.files.map((fileUrl, idx) => {
                                const href = safeExternalUrl(fileUrl);
                                if (!href) return null;
                                return (
                                  <a
                                    key={href}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/50 transition"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>
                                      {item.files.length > 1
                                        ? isBN
                                          ? `PDF ফাইল ${idx + 1}`
                                          : `PDF File ${idx + 1}`
                                        : isBN
                                        ? 'PDF দেখুন'
                                        : 'View PDF'}
                                    </span>
                                  </a>
                                );
                              })}
                              {item.images.map((imgUrl, idx) => {
                                const href = safeExternalUrl(imgUrl);
                                if (!href) return null;
                                return (
                                  <a
                                    key={href}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition"
                                  >
                                    <ImageIcon className="h-3.5 w-3.5" />
                                    <span>
                                      {item.images.length > 1
                                        ? isBN
                                          ? `ছবি ${idx + 1}`
                                          : `Image ${idx + 1}`
                                        : isBN
                                        ? 'ছবি দেখুন'
                                        : 'View Image'}
                                    </span>
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            shariatpur.polytech.gov.bd
                          </span>
                          {safeSource && (
                            <a
                              href={safeSource}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              <span>{isBN ? 'বিস্তারিত' : 'View Official'}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {remainingLiveNotices > 0 && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setVisibleNoticesCount((c) => c + 18)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <ChevronDown className="h-4 w-4" />
                      <span>
                        {isBN
                          ? `আরো নোটিশ দেখুন (বাকি ${remainingLiveNotices}টি)`
                          : `Show More Notices (${remainingLiveNotices} more)`}
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Events Section (Manual + Official SGPI Events) */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-500" />
                {isBN
                  ? `ক্যাম্পাস ইভেন্ট ক্যালেন্ডার (${filteredManualEvents.length + filteredLiveEvents.length})`
                  : `Campus Events Calendar (${filteredManualEvents.length + filteredLiveEvents.length})`}
              </h2>
              <a
                href="https://shariatpur.polytech.gov.bd/pages/event-calendars?aggregated=true"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                <span>{isBN ? 'অফিসিয়াল ইভেন্ট পাতা' : 'Official Events Page'}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {sgpiLoading &&
            filteredManualEvents.length === 0 &&
            filteredLiveEvents.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-28 animate-pulse rounded-2xl border border-slate-200/70 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40"
                  />
                ))}
              </div>
            ) : filteredManualEvents.length === 0 && filteredLiveEvents.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <Calendar className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                <p className="font-semibold text-sm text-slate-600 dark:text-slate-300">
                  {q
                    ? isBN
                      ? 'কোনো ইভেন্ট খুঁজে পাওয়া যায়নি'
                      : 'No events match your search'
                    : isBN
                    ? 'বর্তমানে কোনো ইভেন্ট নির্ধারিত নেই'
                    : 'No upcoming events scheduled'}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Manual Campus Events */}
                  {filteredManualEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <img
                        src={
                          safeExternalUrl(evt.bannerImage) ||
                          'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&auto=format&fit=crop&q=80'
                        }
                        alt={evt.title}
                        className="h-32 w-full object-cover"
                      />
                      <div className="p-4">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {evt.category}
                        </span>
                        <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                          {evt.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                          {evt.description}
                        </p>
                        <div className="mt-3 space-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3 w-3 text-emerald-500" />
                            <span>
                              {evt.date} ({evt.time})
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3 w-3 text-indigo-500" />
                            <span>{evt.location}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Live Official SGPI Events */}
                  {shownLiveEvents.map((evt) => {
                    const safeImg = safeExternalUrl(evt.images[0]);
                    const safeSource = safeExternalUrl(evt.sourceUrl);
                    return (
                      <div
                        key={evt.id}
                        className="flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-200/70 bg-emerald-50/30 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/15"
                      >
                        <div>
                          {safeImg && (
                            <img
                              src={safeImg}
                              alt={evt.title}
                              className="mb-3 h-36 w-full rounded-xl object-cover border border-slate-200/60 dark:border-slate-700/60"
                            />
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                <Calendar className="h-3 w-3" />
                                {evt.origin === 'EVENT_CALENDAR'
                                  ? isBN
                                    ? 'ইভেন্ট ক্যালেন্ডার'
                                    : 'Calendar Event'
                                  : isBN
                                  ? 'অফিসিয়াল ইভেন্ট'
                                  : 'Official Event'}
                              </span>
                              {evt.isNew && (
                                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                  {isBN ? 'নতুন' : 'NEW'}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {evt.publishDate || evt.isoDate}
                            </span>
                          </div>

                          <h3 className="mt-2.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                            {evt.title}
                          </h3>

                          {(evt.location || evt.contact) && (
                            <div className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                              {evt.location && (
                                <div className="flex items-center gap-1.5">
                                  <MapPin className="h-3 w-3 text-emerald-500 shrink-0" />
                                  <span>{evt.location}</span>
                                </div>
                              )}
                              {evt.contact && (
                                <div className="flex items-center gap-1.5">
                                  <Phone className="h-3 w-3 text-indigo-500 shrink-0" />
                                  <span>{evt.contact}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {evt.files.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {evt.files.map((fileUrl, idx) => {
                                const href = safeExternalUrl(fileUrl);
                                if (!href) return null;
                                return (
                                  <a
                                    key={href}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-slate-900/70 dark:text-emerald-300 transition"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>
                                      {evt.files.length > 1
                                        ? isBN
                                          ? `PDF ফাইল ${idx + 1}`
                                          : `PDF File ${idx + 1}`
                                        : isBN
                                        ? 'সময়সূচী / PDF'
                                        : 'Schedule / PDF'}
                                    </span>
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="mt-3.5 flex items-center justify-between border-t border-emerald-200/50 pt-2.5 text-[11px] dark:border-emerald-900/50">
                          <span className="text-slate-500 dark:text-slate-400">
                            shariatpur.polytech.gov.bd
                          </span>
                          {safeSource && (
                            <a
                              href={safeSource}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline dark:text-emerald-300"
                            >
                              <span>{isBN ? 'বিস্তারিত' : 'View Official'}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {remainingLiveEvents > 0 && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleEventsCount((c) => c + 12)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-300 transition cursor-pointer"
                    >
                      <ChevronDown className="h-4 w-4" />
                      <span>
                        {isBN
                          ? `আরো ইভেন্ট দেখুন (বাকি ${remainingLiveEvents}টি)`
                          : `Show More Events (${remainingLiveEvents} more)`}
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Create Notice Modal */}
          {isModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
              <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>

                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {isBN ? 'নতুন ক্যাম্পাস নোটিশ জারি করুন' : 'Publish New Campus Notice'}
                </h3>

                <form onSubmit={handlePublish} className="mt-4 space-y-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {isBN ? 'নোটিশের শিরোনাম' : 'Notice Title'}
                    </label>
                    <input
                      type="text"
                      required
                      value={noticeForm.title}
                      onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                      className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {isBN ? 'ক্যাটাগরি' : 'Category'}
                    </label>
                    <select
                      value={noticeForm.category}
                      onChange={(e) =>
                        setNoticeForm({ ...noticeForm, category: e.target.value as any })
                      }
                      className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="General">{isBN ? 'সাধারণ' : 'General'}</option>
                      <option value="Academic">{isBN ? 'একাডেমিক' : 'Academic'}</option>
                      <option value="Exam">{isBN ? 'পরীক্ষা' : 'Exam'}</option>
                      <option value="Event">{isBN ? 'ইভেন্ট' : 'Event'}</option>
                      <option value="Emergency">{isBN ? 'জরুরি' : 'Emergency'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {isBN ? 'নোটিশের বিবরণ' : 'Content'}
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={noticeForm.content}
                      onChange={(e) => setNoticeForm({ ...noticeForm, content: e.target.value })}
                      className="mt-1 w-full rounded-xl border p-2.5 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="important"
                      checked={noticeForm.isImportant}
                      onChange={(e) =>
                        setNoticeForm({ ...noticeForm, isImportant: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    <label
                      htmlFor="important"
                      className="font-medium text-slate-700 dark:text-slate-300"
                    >
                      {isBN ? 'উচ্চ অগ্রাধিকার চিহ্নিত করুন' : 'Mark as High-Priority Notice'}
                    </label>
                  </div>

                  <div className="mt-4 flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="w-1/2 rounded-xl border py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      {isBN ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="w-1/2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                    >
                      {isBN ? 'নোটিশ প্রকাশ করুন' : 'Publish Notice'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
