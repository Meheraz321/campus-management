import https from 'node:https';
import { getMongoDb } from './mongo.ts';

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
  isNew: boolean;
}

export interface CachedSgpiPortalData {
  source: string;
  noticesUrl: string;
  eventsUrl: string;
  fetchedAt: string;
  fetchedMs: number;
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
}

export const SGPI_HOST = 'shariatpur.polytech.gov.bd';
export const SGPI_ORIGIN = `https://${SGPI_HOST}`;
export const SGPI_NOTICES_PATH = '/pages/notices';
export const SGPI_EVENTS_PATH = '/pages/event-calendars';
export const SGPI_NOTICES_URL = `${SGPI_ORIGIN}${SGPI_NOTICES_PATH}`;
export const SGPI_EVENTS_URL = `${SGPI_ORIGIN}${SGPI_EVENTS_PATH}?aggregated=true`;

const SNAPSHOT_COLLECTION = 'sgpi_portal_snapshot';
const SNAPSHOT_KEY = 'latest';
const CACHE_TTL_MS = 2 * 60 * 1000;
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const MAX_NOTICE_PAGES = 12;
const REQUEST_TIMEOUT_MS = 10000;

const ALLOWED_PATH_PREFIXES = ['/pages/notices', '/pages/event-calendars'] as const;
const CERT_ERROR_CODES = new Set([
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
]);

let cachedSnapshot: CachedSgpiPortalData | null = null;
let syncInFlight: Promise<CachedSgpiPortalData> | null = null;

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

function normalizeDigits(val: unknown): string {
  return String(val ?? '').replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripTagsAndClean(raw: string): string {
  return decodeHtmlEntities(String(raw || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseBanglaDateToIso(dateStr: string): string {
  const ascii = normalizeDigits(String(dateStr || '').trim());
  const dmy = ascii.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const ymd = ascii.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    const [, yyyy, mm, dd] = ymd;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return '';
}

function requestSgpiOnce(path: string, rejectUnauthorized: boolean): Promise<string> {
  if (!ALLOWED_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return Promise.reject(new Error('Disallowed SGPI portal path.'));
  }

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: SGPI_HOST,
        port: 443,
        path,
        method: 'GET',
        rejectUnauthorized,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SGPI-CampusPortal/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`SGPI server responded with HTTP ${status}`));
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        const maxBytes = 2 * 1024 * 1024;
        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxBytes) {
            req.destroy(new Error('SGPI response exceeded size limit.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('SGPI request timed out.'));
    });
    req.on('error', reject);
    req.end();
  });
}

async function fetchSgpiHtml(path: string): Promise<string> {
  try {
    return await requestSgpiOnce(path, true);
  } catch (err: any) {
    const code = String(err?.code || err?.cause?.code || '');
    // shariatpur.polytech.gov.bd occasionally serves an expired/incomplete *.polytech.gov.bd cert chain.
    // Fallback is strictly scoped to the hardcoded SGPI hostname & allowlisted paths above.
    if (CERT_ERROR_CODES.has(code)) {
      return await requestSgpiOnce(path, false);
    }
    throw err;
  }
}

export function classifySgpiNotice(title: string): SgpiNoticeCategory {
  const t = String(title || '').toLowerCase();

  // Official personal staff leave office orders are administrative notices, not holidays/events
  const isPersonalStaffLeave =
    (t.includes('ওমরাহ') ||
      t.includes('হজ্ব') ||
      t.includes('বহিঃবাংলাদেশ') ||
      t.includes('বহি:বাংলাদেশ') ||
      t.includes('বহিঃ বাংলাদেশ') ||
      t.includes('বহি: বাংলাদেশ') ||
      t.includes('নৈমিত্তিক') ||
      t.includes('অর্জিত ছুটি') ||
      t.includes('চিকিৎসা ছুটি')) &&
    !t.includes('প্রতিষ্ঠান বন্ধ') &&
    !t.includes('ক্লাস বন্ধ') &&
    !t.includes('একাডেমিক ও প্রশাসনিক কার্যক্রম বন্ধ');

  // Events: festivals, celebrations, tours, sports, cultural programs, competitions, seminars, meetings
  if (
    !isPersonalStaffLeave &&
    /উৎসব|উদযাপন|কর্মসূচী|কর্মসূচি|ক্রিড়া|ক্রীড়া|ক্রীড়া|সাংস্কৃতি|সাংস্কৃতিক|ভ্রমণ|ভ্রমন|প্রতিযোগীতা|প্রতিযোগিতা|আলোচনা সভা|আলোচনা সভা|অনুষ্ঠান|র‍্যালি|র্যালি|সেমিনার|ওয়ার্কশপ|ওয়ার্কশপ|প্রশিক্ষণ কর্মশালা|মেলা|জব ফেয়ার|জব ফেয়ার|স্কাউটস|পিঠা উৎসব|নজরুল বর্ষ|ঈদ-ই-মিলাদুন্নবী|ইদ-ই-মিলাদুন্নবী|মিটিং|সভা|event|festival|celebration|program|tour|sports|cultural|seminar|workshop|competition|fair|rally|ceremony|scout/.test(
      t
    )
  ) {
    return 'EVENT';
  }

  // Holidays / Campus closures / Academic calendar
  if (
    !isPersonalStaffLeave &&
    /ছুটি|বন্ধ থাক|বন্ধের নোটিশ|বন্ধ ঘোষণা|কার্যক্রম বন্ধ|বর্ষপঞ্জি|অবকাশ|holiday|vacation|closure|academic calendar|ফাতেহা-ই-ইয়াজদাহম|ফতেমা-ই-ইয়াজদাহম|ফাতেহা-ই-ইয়াজদাহম|ঈদ-উল|পবিত্র ঈদ|দুর্গাপূজা|শব-ই-|নববর্ষ|মে দিবস|আশুরা/.test(
      t
    )
  ) {
    return 'HOLIDAY';
  }

  // Exam notices: routines, form fill-up, results, rescrutiny, question papers
  if (
    /পরীক্ষা|ফলাফল|পুনঃনিরীক্ষ|ফরম ফিলাপ|প্রবেশপত্র|রুটিন|উত্তরপত্র|নিরীক্ষক|সাপ্লিমেন্টারি|স্থগিত|মধ্য পর্ব|পর্ব-মধ্য|সমাপনী|সমাপণী|নম্বরপত্র|exam|examination|result|rescrutiny|re-scrutiny|admit card|form fill|routine|supplementary/.test(
      t
    )
  ) {
    return 'EXAM';
  }

  return 'NOTICE';
}

function extractMaxPage(html: string): number {
  const pageMatches = [...html.matchAll(/data-page="(\d+)"|page=(\d+)/gi)];
  let max = 1;
  for (const m of pageMatches) {
    const n = parseInt(m[1] || m[2] || '0', 10);
    if (Number.isFinite(n) && n > max) {
      max = n;
    }
  }
  return Math.min(Math.max(1, max), MAX_NOTICE_PAGES);
}

function extractTotalReported(html: string): number {
  const match = html.match(/মোট\s*([০-৯\d]+)\s*এন্ট্রি/i);
  if (!match) return 0;
  const num = parseInt(normalizeDigits(match[1]), 10);
  return Number.isFinite(num) ? num : 0;
}

function extractSafeUrlsFromHtml(chunk: string): { files: string[]; images: string[] } {
  const hrefs = [...chunk.matchAll(/<a[^>]+href="([^"]+)"[^>]*>/gi)]
    .map((m) => decodeHtmlEntities(m[1]).trim())
    .map((u) => (u.startsWith('/') ? `${SGPI_ORIGIN}${u}` : u))
    .filter((u) => isSafeHttpUrl(u));

  const files: string[] = [];
  const images: string[] = [];
  for (const u of hrefs) {
    if (/\.(jpe?g|png|gif|webp)(\?|$)/i.test(u)) {
      images.push(u);
    } else if (/\.(pdf|docx?|xlsx?|pptx?|zip)(\?|$)/i.test(u)) {
      files.push(u);
    }
  }
  return {
    files: [...new Set(files)],
    images: [...new Set(images)],
  };
}

function parseSgpiNoticeTable(html: string): SgpiPortalItem[] {
  const rows = [...html.matchAll(/<tr class="table-tr">([\s\S]*?)<\/tr>/gi)];
  const items: SgpiPortalItem[] = [];
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  for (const m of rows) {
    const rowHtml = m[1];
    if (rowHtml.includes('<th ')) continue;
    if (rowHtml.includes('কোনো তথ্য পাওয়া যায়নি') || rowHtml.includes('কোনো তথ্য পাওয়া যায়নি')) {
      continue;
    }

    const titleRaw = (rowHtml.match(/data-column="title"[^>]*>([\s\S]*?)<\/td>/i) || [])[1];
    if (!titleRaw) continue;
    const title = stripTagsAndClean(titleRaw);
    if (!title || title === 'শিরোনাম') continue;

    const dateRaw =
      (rowHtml.match(/data-column="publish_date"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || '';
    const publishDate = stripTagsAndClean(dateRaw);
    const isoDate = parseBanglaDateToIso(publishDate);

    const filesCell = (rowHtml.match(/data-column="files"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || '';
    const imageCell = (rowHtml.match(/data-column="image"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || '';
    const fromFiles = extractSafeUrlsFromHtml(filesCell);
    const fromImage = extractSafeUrlsFromHtml(imageCell);
    const files = [...new Set([...fromFiles.files, ...fromImage.files])];
    const images = [...new Set([...fromFiles.images, ...fromImage.images])];

    const pageHrefRaw =
      (rowHtml.match(/href="(\/pages\/notices\/[^"]+)"/i) || [])[1] || '';
    const candidateSourceUrl = pageHrefRaw ? `${SGPI_ORIGIN}${pageHrefRaw}` : SGPI_NOTICES_URL;
    const sourceUrl = isSafeHttpUrl(candidateSourceUrl) ? candidateSourceUrl : SGPI_NOTICES_URL;

    const category = classifySgpiNotice(title);
    const kind: 'NOTICE' | 'EVENT' = category === 'EVENT' ? 'EVENT' : 'NOTICE';
    const parsedTime = isoDate ? Date.parse(isoDate) : NaN;
    const isNew = Number.isFinite(parsedTime) ? parsedTime >= sevenDaysAgo : false;
    const idSeed = (pageHrefRaw || `${isoDate}-${title}`)
      .slice(-36)
      .replace(/[^a-zA-Z0-9_-]/g, '');

    items.push({
      id: `sgpi-${idSeed || items.length}`,
      title,
      publishDate,
      isoDate,
      category,
      kind,
      origin: 'NOTICES_PAGE',
      files,
      images,
      sourceUrl,
      isNew,
    });
  }
  return items;
}

function parseSgpiEventCalendarTable(html: string): SgpiPortalItem[] {
  const rows = [...html.matchAll(/<tr class="table-tr">([\s\S]*?)<\/tr>/gi)];
  const items: SgpiPortalItem[] = [];
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  for (const m of rows) {
    const rowHtml = m[1];
    if (rowHtml.includes('<th ')) continue;
    if (rowHtml.includes('কোনো তথ্য পাওয়া যায়নি') || rowHtml.includes('কোনো তথ্য পাওয়া যায়নি')) {
      continue;
    }

    const titleRaw = (rowHtml.match(/data-column="title"[^>]*>([\s\S]*?)<\/td>/i) || [])[1];
    if (!titleRaw) continue;
    const title = stripTagsAndClean(titleRaw);
    if (!title || title === 'শিরোনাম') continue;

    const location = stripTagsAndClean(
      (rowHtml.match(/data-column="location"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || ''
    );
    const contact = stripTagsAndClean(
      (rowHtml.match(/data-column="contact"[^>]*>([\s\S]*?)<\/td>/i) || [])[1] || ''
    );
    const dateRaw =
      (rowHtml.match(
        /data-column="(?:start_date_time|start_date|date|publish_date)"[^>]*>([\s\S]*?)<\/td>/i
      ) || [])[1] || '';
    const publishDate = stripTagsAndClean(dateRaw);
    const isoDate = parseBanglaDateToIso(publishDate);
    const { files, images } = extractSafeUrlsFromHtml(rowHtml);

    const pageHrefRaw =
      (rowHtml.match(/href="(\/pages\/event-calendars\/[^"]+)"/i) || [])[1] || '';
    const candidateSourceUrl = pageHrefRaw ? `${SGPI_ORIGIN}${pageHrefRaw}` : SGPI_EVENTS_URL;
    const sourceUrl = isSafeHttpUrl(candidateSourceUrl) ? candidateSourceUrl : SGPI_EVENTS_URL;

    const parsedTime = isoDate ? Date.parse(isoDate) : NaN;
    const isNew = Number.isFinite(parsedTime) ? parsedTime >= sevenDaysAgo : false;
    const idSeed = (pageHrefRaw || `${isoDate}-${title}`)
      .slice(-36)
      .replace(/[^a-zA-Z0-9_-]/g, '');

    items.push({
      id: `sgpi-evt-${idSeed || items.length}`,
      title,
      publishDate,
      isoDate,
      category: 'EVENT',
      kind: 'EVENT',
      origin: 'EVENT_CALENDAR',
      files,
      images,
      sourceUrl,
      ...(location ? { location } : {}),
      ...(contact ? { contact } : {}),
      isNew,
    });
  }
  return items;
}

async function saveSnapshotToMongo(snapshot: CachedSgpiPortalData) {
  try {
    const mongo = await getMongoDb();
    if (!mongo) return;
    await mongo.collection(SNAPSHOT_COLLECTION).updateOne(
      { key: SNAPSHOT_KEY },
      { $set: { key: SNAPSHOT_KEY, ...snapshot } },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('[SGPI Portal Sync] Could not save snapshot to MongoDB:', err?.message || err);
  }
}

async function loadSnapshotFromMongo(): Promise<CachedSgpiPortalData | null> {
  try {
    const mongo = await getMongoDb();
    if (!mongo) return null;
    const doc: any = await mongo.collection(SNAPSHOT_COLLECTION).findOne({ key: SNAPSHOT_KEY });
    if (doc && (Array.isArray(doc.notices) || Array.isArray(doc.events))) {
      const notices: SgpiPortalItem[] = Array.isArray(doc.notices) ? doc.notices : [];
      const events: SgpiPortalItem[] = Array.isArray(doc.events) ? doc.events : [];
      if (notices.length === 0 && events.length === 0) return null;
      const all = [...notices, ...events];
      return {
        source: doc.source || SGPI_ORIGIN,
        noticesUrl: doc.noticesUrl || SGPI_NOTICES_URL,
        eventsUrl: doc.eventsUrl || SGPI_EVENTS_URL,
        fetchedAt: doc.fetchedAt || new Date().toISOString(),
        fetchedMs: Number(doc.fetchedMs) || 0,
        totalReported: Number(doc.totalReported) || all.length,
        pagesFetched: Number(doc.pagesFetched) || 1,
        counts: doc.counts || buildCounts(notices, events),
        notices,
        events,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function buildCounts(notices: SgpiPortalItem[], events: SgpiPortalItem[]) {
  return {
    ALL: notices.length + events.length,
    NOTICES: notices.length,
    EVENTS: events.length,
    NOTICE: notices.filter((n) => n.category === 'NOTICE').length,
    EXAM: notices.filter((n) => n.category === 'EXAM').length,
    HOLIDAY: notices.filter((n) => n.category === 'HOLIDAY').length,
    EVENT: events.length,
  };
}

export async function fetchSgpiPortalFresh(): Promise<CachedSgpiPortalData> {
  const [page1Result, calendarResult] = await Promise.allSettled([
    fetchSgpiHtml(`${SGPI_NOTICES_PATH}?page=1`),
    fetchSgpiHtml(`${SGPI_EVENTS_PATH}?aggregated=true`),
  ]);

  const page1Html = page1Result.status === 'fulfilled' ? page1Result.value : '';
  const calendarHtml = calendarResult.status === 'fulfilled' ? calendarResult.value : '';

  if (!page1Html && !calendarHtml) {
    const reason =
      page1Result.status === 'rejected'
        ? page1Result.reason?.message
        : calendarResult.status === 'rejected'
          ? calendarResult.reason?.message
          : 'Unreachable';
    throw new Error(`Could not connect to shariatpur.polytech.gov.bd (${reason})`);
  }

  const maxPage = page1Html ? extractMaxPage(page1Html) : 0;
  const totalReported = page1Html ? extractTotalReported(page1Html) : 0;
  const allItems: SgpiPortalItem[] = [];
  let pagesFetched = page1Html ? 1 : 0;

  if (page1Html) {
    allItems.push(...parseSgpiNoticeTable(page1Html));
  }

  // Fetch pages 2..maxPage in small parallel batches of 4
  const remainingPages: number[] = [];
  for (let p = 2; p <= maxPage; p++) {
    remainingPages.push(p);
  }
  const batchSize = 4;
  for (let i = 0; i < remainingPages.length; i += batchSize) {
    const batch = remainingPages.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map((p) => fetchSgpiHtml(`${SGPI_NOTICES_PATH}?page=${p}`))
    );
    for (const r of results) {
      if (r.status === 'fulfilled') {
        pagesFetched += 1;
        allItems.push(...parseSgpiNoticeTable(r.value));
      }
    }
  }

  const calendarEvents = calendarHtml ? parseSgpiEventCalendarTable(calendarHtml) : [];

  // Deduplicate cleanly by normalized date + title
  const deduped = new Map<string, SgpiPortalItem>();
  for (const item of [...calendarEvents, ...allItems]) {
    const key = `${item.origin}|${item.isoDate}|${item.title.toLowerCase()}`;
    const existing = deduped.get(key);
    if (!existing || item.files.length > existing.files.length) {
      deduped.set(key, item);
    }
  }

  const sortedAll = [...deduped.values()].sort((a, b) =>
    (b.isoDate || '').localeCompare(a.isoDate || '')
  );
  const events = sortedAll.filter((item) => item.kind === 'EVENT');
  const notices = sortedAll.filter((item) => item.kind === 'NOTICE');

  if (sortedAll.length === 0) {
    throw new Error('No notices or events returned from shariatpur.polytech.gov.bd right now.');
  }

  return {
    source: SGPI_ORIGIN,
    noticesUrl: SGPI_NOTICES_URL,
    eventsUrl: SGPI_EVENTS_URL,
    fetchedAt: new Date().toISOString(),
    fetchedMs: Date.now(),
    totalReported: totalReported || sortedAll.length,
    pagesFetched,
    counts: buildCounts(notices, events),
    notices,
    events,
  };
}

export async function syncSgpiPortalShared(): Promise<CachedSgpiPortalData> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    const fresh = await fetchSgpiPortalFresh();
    cachedSnapshot = fresh;
    await saveSnapshotToMongo(fresh);
    return fresh;
  })();
  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

export async function getSgpiPortalPayload(forceRefresh: boolean) {
  const isCacheFresh = cachedSnapshot && Date.now() - cachedSnapshot.fetchedMs < CACHE_TTL_MS;
  if (!forceRefresh && isCacheFresh && cachedSnapshot) {
    return {
      ...cachedSnapshot,
      stale: false,
      autoSync: true,
    };
  }

  try {
    const fresh = await syncSgpiPortalShared();
    return {
      ...fresh,
      stale: false,
      autoSync: true,
    };
  } catch (err) {
    if (!cachedSnapshot) {
      cachedSnapshot = await loadSnapshotFromMongo();
    }
    if (cachedSnapshot) {
      return {
        ...cachedSnapshot,
        stale: true,
        autoSync: true,
      };
    }
    throw err;
  }
}

export function startSgpiPortalAutoSyncScheduler() {
  const runSync = () => {
    syncSgpiPortalShared().catch((err: any) => {
      console.warn('[SGPI Portal Auto-Sync] Refresh failed:', err?.message || err);
    });
  };
  const initialTimer = setTimeout(async () => {
    if (!cachedSnapshot) {
      const saved = await loadSnapshotFromMongo();
      if (saved) cachedSnapshot = saved;
    }
    runSync();
  }, 5000);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  const interval = setInterval(runSync, AUTO_SYNC_INTERVAL_MS);
  if (typeof interval.unref === 'function') interval.unref();
}
