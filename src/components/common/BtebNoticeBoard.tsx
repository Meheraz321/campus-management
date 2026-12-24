import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { rawApiFetch } from '../../lib/api';
import {
  Bell,
  CalendarDays,
  ExternalLink,
  FileText,
  GraduationCap,
  RefreshCw,
  Search,
  ShieldCheck,
  ArrowLeft,
  AlertCircle,
  Globe,
  Building2,
  ClipboardList,
  Clock,
} from 'lucide-react';

export type BtebNoticeCategory = 'NOTICE' | 'EXAM' | 'HOLIDAY';

export interface BtebNoticeItem {
  id: string;
  title: string;
  publishDate: string;
  isoDate: string;
  category: BtebNoticeCategory;
  files: string[];
  sourceUrl: string;
  isNew?: boolean;
}

interface BtebNoticeResponse {
  source: string;
  portalUrl?: string;
  fetchedAt: string;
  stale?: boolean;
  counts: {
    ALL: number;
    NOTICE: number;
    EXAM: number;
    HOLIDAY: number;
  };
  notices: BtebNoticeItem[];
  error?: string;
}

interface BtebNoticeBoardProps {
  isGuestView?: boolean;
  onBackToAuth?: () => void;
  embedded?: boolean;
}

export const BtebNoticeBoard: React.FC<BtebNoticeBoardProps> = ({
  isGuestView = false,
  onBackToAuth,
  embedded = false,
}) => {
  const { language } = useApp();
  const isBN = language === 'BN';

  const [data, setData] = useState<BtebNoticeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | BtebNoticeCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [newNoticeIds, setNewNoticeIds] = useState<string[]>([]);
  const [showNewBanner, setShowNewBanner] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const fetchNotices = useCallback(async (opts?: { forceRefresh?: boolean; silent?: boolean }) => {
    const forceRefresh = Boolean(opts?.forceRefresh);
    const silent = Boolean(opts?.silent);
    if (!silent) {
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
    }
    try {
      const url = forceRefresh ? '/api/public/bteb-notices?refresh=1' : '/api/public/bteb-notices';
      const resp = await rawApiFetch(url);
      const json = (await resp.json().catch(() => null)) as BtebNoticeResponse | null;
      if (!resp.ok || !json || !Array.isArray(json.notices)) {
        if (!silent) {
          throw new Error(json?.error || (isBN ? 'BTEB নোটিশ সার্ভার থেকে তথ্য আনা যাচ্ছে না।' : 'Could not load notices from BTEB server.'));
        }
        return;
      }

      if (seenIdsRef.current.size > 0) {
        const newlyAdded = json.notices
          .filter(item => !seenIdsRef.current.has(item.id))
          .map(item => item.id);
        if (newlyAdded.length > 0) {
          setNewNoticeIds(prev => [...new Set([...newlyAdded, ...prev])]);
          setShowNewBanner(true);
        }
      }
      json.notices.forEach(item => seenIdsRef.current.add(item.id));
      setData(json);
    } catch (err: any) {
      if (!silent) {
        setError(err?.message || (isBN ? 'নেটওয়ার্ক ত্রুটি। আবার চেষ্টা করুন।' : 'Network error. Please try again.'));
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [isBN]);

  useEffect(() => {
    fetchNotices({ forceRefresh: false, silent: false });

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotices({ silent: true });
      }
    }, 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchNotices({ silent: true });
      }
    };
    const handleOnline = () => {
      fetchNotices({ forceRefresh: true, silent: true });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [fetchNotices]);

  const counts = useMemo(() => {
    if (data?.counts) return data.counts;
    const list = data?.notices || [];
    return {
      ALL: list.length,
      NOTICE: list.filter(n => n.category === 'NOTICE').length,
      EXAM: list.filter(n => n.category === 'EXAM').length,
      HOLIDAY: list.filter(n => n.category === 'HOLIDAY').length,
    };
  }, [data]);

  const filteredNotices = useMemo(() => {
    const list = data?.notices || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter(item => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.publishDate.toLowerCase().includes(q) ||
        item.isoDate.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [data, selectedCategory, searchQuery]);

  const getCategoryMeta = (cat: BtebNoticeCategory) => {
    if (cat === 'EXAM') {
      return {
        label: isBN ? 'পরীক্ষার নোটিশ' : 'Exam Notice',
        badgeClass:
          'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/50',
        dotClass: 'bg-rose-500',
        icon: GraduationCap,
      };
    }
    if (cat === 'HOLIDAY') {
      return {
        label: isBN ? 'ছুটি ও বর্ষপঞ্জি' : 'Holiday Notice',
        badgeClass:
          'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/50',
        dotClass: 'bg-emerald-500',
        icon: CalendarDays,
      };
    }
    return {
      label: isBN ? 'সাধারণ নোটিশ' : 'Notice',
      badgeClass:
        'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-700/50',
      dotClass: 'bg-indigo-500',
      icon: Bell,
    };
  };

  const formattedUpdated = useMemo(() => {
    if (!data?.fetchedAt) return '';
    try {
      const d = new Date(data.fetchedAt);
      return d.toLocaleString(isBN ? 'bn-BD' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }, [data?.fetchedAt, isBN]);

  return (
    <div className="space-y-5">
      {/* Guest Top Bar */}
      {isGuestView && onBackToAuth && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900/90 border border-slate-800 px-5 py-3.5 text-white shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              {isBN
                ? 'পাবলিক গেস্ট ভিউ — সবার জন্য উন্মুক্ত BTEB নোটিশ বোর্ড'
                : 'Public View — Official BTEB Notice Board (Open for Everyone)'}
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToAuth}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition shadow-md shadow-indigo-600/20 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isBN ? 'লগইন / রেজিস্ট্রেশনে ফিরুন' : 'Back to Login / Sign Up'}</span>
          </button>
        </div>
      )}

      {/* Hero Banner */}
      {!embedded && (
        <div className="edu-hero-surface relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-2xl">
          <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3.5 py-1 text-xs font-bold text-indigo-200">
                  <Building2 className="h-3.5 w-3.5 text-indigo-400" />
                  <span>
                    {isBN
                      ? 'শরীয়তপুর সরকারি পলিটেকনিক ইনস্টিটিউট'
                      : 'Shariatpur Government Polytechnic Institute'}
                  </span>
                </div>
                <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex flex-wrap items-center gap-2.5">
                  <span>{isBN ? 'BTEB লাইভ নোটিশ বোর্ড' : 'BTEB Live Notice Board'}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {isBN ? 'সরাসরি আপডেট' : 'Live Sync'}
                  </span>
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-slate-300/85 max-w-3xl leading-relaxed">
                  {isBN
                    ? 'বাংলাদেশ কারিগরি শিক্ষা বোর্ড (bteb.gov.bd) থেকে সরাসরি প্রকাশিত সাধারণ নোটিশ, পরীক্ষার নোটিশ এবং ছুটি ও বর্ষপঞ্জি — সবার জন্য উন্মুক্ত।'
                    : 'Official notices, exam notices, and holiday/calendar announcements fetched directly from Bangladesh Technical Education Board (bteb.gov.bd) — open for everyone.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fetchNotices({ forceRefresh: true })}
                  disabled={refreshing || loading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-xs transition cursor-pointer shadow-lg shadow-indigo-600/20"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{isBN ? 'রিফ্রেশ করুন' : 'Refresh Live'}</span>
                </button>
                <a
                  href="https://bteb.gov.bd/pages/notices"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold text-xs transition whitespace-nowrap"
                >
                  <Globe className="h-3.5 w-3.5 text-emerald-300" />
                  <span>bteb.gov.bd</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
              </div>
            </div>

            {/* Category Quick Counts */}
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-indigo-600/30 border-indigo-400/60 shadow-lg'
                    : 'bg-slate-900/75 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="text-white font-extrabold text-xl">{counts.ALL}</div>
                <div className="text-[11px] text-slate-300/85 mt-0.5 flex items-center gap-1.5">
                  <ClipboardList className="h-3.5 w-3.5 text-indigo-300" />
                  {isBN ? 'সকল নোটিশ' : 'All Notices'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedCategory('NOTICE')}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  selectedCategory === 'NOTICE'
                    ? 'bg-indigo-600/30 border-indigo-400/60 shadow-lg'
                    : 'bg-slate-900/75 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="text-indigo-300 font-extrabold text-xl">{counts.NOTICE}</div>
                <div className="text-[11px] text-slate-300/85 mt-0.5 flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5 text-indigo-400" />
                  {isBN ? 'সাধারণ নোটিশ' : 'Notice'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedCategory('EXAM')}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  selectedCategory === 'EXAM'
                    ? 'bg-rose-600/25 border-rose-400/60 shadow-lg'
                    : 'bg-slate-900/75 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="text-rose-300 font-extrabold text-xl">{counts.EXAM}</div>
                <div className="text-[11px] text-slate-300/85 mt-0.5 flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-rose-400" />
                  {isBN ? 'পরীক্ষার নোটিশ' : 'Exam Notice'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedCategory('HOLIDAY')}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  selectedCategory === 'HOLIDAY'
                    ? 'bg-emerald-600/25 border-emerald-400/60 shadow-lg'
                    : 'bg-slate-900/75 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="text-emerald-300 font-extrabold text-xl">{counts.HOLIDAY}</div>
                <div className="text-[11px] text-slate-300/85 mt-0.5 flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-emerald-400" />
                  {isBN ? 'ছুটি ও বর্ষপঞ্জি' : 'Holiday Notice'}
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'ALL', label: isBN ? 'সকল' : 'All', count: counts.ALL },
              { id: 'NOTICE', label: isBN ? 'নোটিশ' : 'Notice', count: counts.NOTICE },
              { id: 'EXAM', label: isBN ? 'পরীক্ষার নোটিশ' : 'Exam Notice', count: counts.EXAM },
              { id: 'HOLIDAY', label: isBN ? 'ছুটির নোটিশ' : 'Holiday Notice', count: counts.HOLIDAY },
            ] as const
          ).map(tab => {
            const active = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  active
                    ? tab.id === 'EXAM'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : tab.id === 'HOLIDAY'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={
                isBN ? 'নোটিশ, তারিখ বা পরীক্ষার নাম খুঁজুন...' : 'Search notice title, exam, holiday, date...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>
          {embedded && (
            <button
              type="button"
              onClick={() => fetchNotices({ forceRefresh: true })}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-xs transition cursor-pointer shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{isBN ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          )}
        </div>
      </div>

      {/* New Auto-Synced Notice Banner */}
      {showNewBanner && newNoticeIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
            {isBN
              ? `${newNoticeIds.length}টি নতুন BTEB নোটিশ স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!`
              : `${newNoticeIds.length} new BTEB notice${newNoticeIds.length === 1 ? '' : 's'} synced automatically!`}
          </span>
          <button
            type="button"
            onClick={() => setShowNewBanner(false)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            {isBN ? 'বন্ধ করুন' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Sync Meta Bar */}
      {formattedUpdated && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="flex flex-wrap items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-indigo-500" />
            {isBN ? `সর্বশেষ আপডেট: ${formattedUpdated}` : `Last synced: ${formattedUpdated}`}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {isBN ? 'স্বয়ংক্রিয় আপডেট চালু (১ মিনিট)' : 'Auto-update active (every 1m)'}
            </span>
            {data?.stale && (
              <span className="ml-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                {isBN ? 'ক্যাশড কপি' : 'Cached'}
              </span>
            )}
          </span>
          <span>
            {isBN
              ? `${filteredNotices.length}টি নোটিশ দেখানো হচ্ছে`
              : `Showing ${filteredNotices.length} official notice${filteredNotices.length === 1 ? '' : 's'}`}
          </span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div
              key={i}
              className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 animate-pulse space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="flex gap-2 pt-2">
                <div className="h-8 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-8 w-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="rounded-3xl border border-rose-300/70 bg-rose-50/70 p-8 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
          <AlertCircle className="h-10 w-10 mx-auto text-rose-500 mb-3" />
          <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
            {isBN ? 'BTEB নোটিশ লোড করা যায়নি' : 'Unable to Load BTEB Notices'}
          </h3>
          <p className="mt-1 text-xs text-rose-700/90 dark:text-rose-300/80 max-w-md mx-auto">{error}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => fetchNotices({ forceRefresh: true })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {isBN ? 'আবার চেষ্টা করুন' : 'Retry Now'}
            </button>
            <a
              href="https://bteb.gov.bd/pages/notices"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isBN ? 'সরাসরি BTEB সাইটে দেখুন' : 'Open Official BTEB Site'}
            </a>
          </div>
        </div>
      )}

      {/* Notices Grid */}
      {!loading && !error && (
        filteredNotices.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <Bell className="h-9 w-9 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              {isBN ? 'কোনো মিল থাকা নোটিশ পাওয়া যায়নি' : 'No matching notices found'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {isBN
                ? 'অন্য কিওয়ার্ড দিয়ে সার্চ করুন অথবা ফিল্টার পরিষ্কার করুন।'
                : 'Try clearing your search query or switching to All Notices.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredNotices.map(notice => {
              const meta = getCategoryMeta(notice.category);
              const CatIcon = meta.icon;
              const isJustAdded = newNoticeIds.includes(notice.id);
              return (
                <article
                  key={notice.id}
                  className={`group flex flex-col justify-between rounded-3xl border p-5 shadow-sm transition-all hover:shadow-md ${
                    isJustAdded
                      ? 'border-emerald-400 bg-emerald-50/40 dark:border-emerald-600/70 dark:bg-emerald-950/20'
                      : 'border-slate-200/80 bg-white hover:border-indigo-300/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700/60'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          <CatIcon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        {notice.isNew && (
                          <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                            {isBN ? 'নতুন' : 'New'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                        {notice.publishDate || notice.isoDate}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                      {notice.title}
                    </h3>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {notice.files.length > 0 ? (
                        notice.files.slice(0, 4).map((fileUrl, idx) => (
                          <a
                            key={fileUrl}
                            href={fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60 text-[11px] font-bold transition"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>
                              {notice.files.length === 1
                                ? isBN
                                  ? 'পিডিএফ দেখুন'
                                  : 'Open PDF'
                                : `PDF ${idx + 1}`}
                            </span>
                          </a>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {isBN ? 'কোনো সংযুক্ত ফাইল নেই' : 'No PDF attachment'}
                        </span>
                      )}
                      {notice.files.length > 4 && (
                        <a
                          href={notice.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center px-2 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 text-[10px] font-bold"
                        >
                          +{notice.files.length - 4} {isBN ? 'আরো' : 'more'}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {notice.sourceUrl && (
                        <a
                          href={notice.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60 text-[11px] font-bold transition shrink-0"
                        >
                          <span>{isBN ? 'বিস্তারিত' : 'View Notice'}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
