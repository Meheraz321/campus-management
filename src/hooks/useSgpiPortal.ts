import { useCallback, useEffect, useRef, useState } from 'react';
import { rawApiFetch } from '../lib/api';

export type SgpiNoticeCategory = 'NOTICE' | 'EXAM' | 'HOLIDAY' | 'EVENT';

export interface SgpiPortalItem {
  id: string;
  title: string;
  publishDate: string;
  isoDate: string;
  category: SgpiNoticeCategory;
  kind: 'NOTICE' | 'EVENT';
  origin: 'NOTICES_PAGE' | 'EVENT_CALENDAR';
  files: string[];
  images: string[];
  sourceUrl: string;
  location?: string;
  contact?: string;
  isNew?: boolean;
}

export interface SgpiPortalResponse {
  source: string;
  noticesUrl: string;
  eventsUrl: string;
  fetchedAt: string;
  stale?: boolean;
  autoSync?: boolean;
  totalReported: number;
  pagesFetched: number;
  counts: {
    ALL: number;
    NOTICES: number;
    EVENTS: number;
    NOTICE: number;
    EXAM: number;
    HOLIDAY: number;
    EVENT: number;
  };
  notices: SgpiPortalItem[];
  events: SgpiPortalItem[];
  error?: string;
}

export function safeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function useSgpiPortal(isBN: boolean) {
  const [data, setData] = useState<SgpiPortalResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const isBNRef = useRef(isBN);
  isBNRef.current = isBN;

  const fetchPortal = useCallback(async (opts?: { forceRefresh?: boolean; silent?: boolean }) => {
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
      const url = forceRefresh ? '/api/public/sgpi-portal?refresh=1' : '/api/public/sgpi-portal';
      const resp = await rawApiFetch(url);
      const json = (await resp.json().catch(() => null)) as SgpiPortalResponse | null;
      if (!resp.ok || !json || (!Array.isArray(json.notices) && !Array.isArray(json.events))) {
        if (!silent) {
          throw new Error(
            json?.error ||
              (isBNRef.current
                ? 'শরীয়তপুর পলিটেকনিক ওয়েবসাইট থেকে নোটিশ ও ইভেন্ট লোড করা যায়নি।'
                : 'Could not load notices and events from shariatpur.polytech.gov.bd.')
          );
        }
        return;
      }
      setData(json);
    } catch (err: any) {
      if (!silent) {
        setError(
          err?.message ||
            (isBNRef.current
              ? 'নেটওয়ার্ক ত্রুটি। আবার চেষ্টা করুন।'
              : 'Network error while connecting to shariatpur.polytech.gov.bd.')
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchPortal({ forceRefresh: false, silent: false });

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchPortal({ silent: true });
      }
    }, 2 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchPortal({ silent: true });
      }
    };
    const handleOnline = () => {
      void fetchPortal({ forceRefresh: true, silent: true });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [fetchPortal]);

  return {
    data,
    loading,
    refreshing,
    error,
    refresh: () => fetchPortal({ forceRefresh: true, silent: false }),
  };
}
