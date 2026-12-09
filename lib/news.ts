import Parser from "rss-parser";

export const NEWS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
export const NEWS_MIN_ITEMS = 8;
export const NEWS_MAX_ITEMS = 10;
export const NEWS_WINDOW_HOURS = 48;

const GOLD_RSS_URL =
  "https://news.google.com/rss/search?q=(%22gold+price%22+OR+%22XAU/USD%22+OR+%22gold+futures%22+OR+%22spot+gold%22)+when:2d&hl=en-US&gl=US&ceid=US:en";
const FED_MACRO_RSS_URL =
  "https://news.google.com/rss/search?q=(%22Federal+Reserve%22+OR+%22The+Fed%22+OR+%22US+inflation%22+OR+%22US+CPI%22+OR+%22Treasury+yields%22+OR+%22nonfarm+payrolls%22)+(gold+OR+bullion+OR+%22US+dollar%22+OR+%22interest+rates%22)+when:2d&hl=en-US&gl=US&ceid=US:en";
const FALLBACK_RSS_URL =
  "https://news.google.com/rss/search?q=(%22gold+price%22+OR+%22XAU/USD%22+OR+%22Federal+Reserve%22+gold)&hl=en-US&gl=US&ceid=US:en";

const NOISE_TOPIC_REGEX =
  /\b(gold medal|olympic|golden globe|goldfish|album|movie|nfl|nba|soccer|football)\b/i;
const FINANCIAL_CONTEXT_REGEX =
  /\b(price|prices|futures|spot|market|markets|ounce|oz|comex|bullion|xau|treasury|yield|yields|dollar|dxy|fed|fomc|inflation|cpi|pce|rates?)\b/i;
const GOLD_RELEVANCE_REGEX =
  /\b(gold|xau|bullion|precious metals?|comex)\b/i;
const FED_MACRO_RELEVANCE_REGEX =
  /\b(federal reserve|the fed|\bfed\b|fomc|powell|rate cut|rate hike|interest rates?|cpi|pce|inflation|nonfarm|payrolls?|treasury yields?|us dollar|dxy|us economy)\b/i;

export interface NewsItem {
  title: string;
  source: string;
  pubDate: string;
  link: string;
  snippet: string;
}

export interface NewsData {
  items: NewsItem[];
  updatedAt: string;
  cached: boolean;
  stale: boolean;
  warning?: string;
}

interface NewsCacheEntry {
  data: NewsData;
  expiresAt: number;
}

interface RssSourceField {
  _?: string;
  $?: { url?: string };
}

interface CustomRssItem {
  source?: string | RssSourceField;
}

const globalForNewsCache = globalThis as typeof globalThis & {
  __goldNewsCache?: NewsCacheEntry | null;
};

const parser = new Parser<Record<string, never>, CustomRssItem>({
  customFields: {
    item: ["source"],
  },
});

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  ndash: "–",
  mdash: "—",
  hellip: "...",
};

function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g,
    (match, entity: string) => {
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        const code = Number.parseInt(entity.slice(2), 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      if (entity.startsWith("#")) {
        const code = Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? match;
    }
  );
}

function stripHtml(input: string): string {
  if (!input) return "";
  // Decode first in case entities wrap tags, then strip tags, then decode again.
  const withoutTags = decodeHtmlEntities(input).replace(/<[^>]*>/g, " ");
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, " ").trim();
}

function extractSource(rawSource: unknown, rawTitle: string): string {
  if (typeof rawSource === "string" && rawSource.trim()) {
    return stripHtml(rawSource);
  }
  if (
    rawSource &&
    typeof rawSource === "object" &&
    "_" in rawSource &&
    typeof (rawSource as RssSourceField)._ === "string"
  ) {
    const text = stripHtml((rawSource as RssSourceField)._ ?? "");
    if (text) return text;
  }

  const cleanRawTitle = stripHtml(rawTitle);
  const separatorIndex = cleanRawTitle.lastIndexOf(" - ");
  if (separatorIndex > 0) {
    const publisher = cleanRawTitle.slice(separatorIndex + 3).trim();
    if (publisher && publisher.length <= 80) {
      return publisher;
    }
  }

  return "Google News";
}

function cleanTitle(rawTitle: string, source: string): string {
  const cleaned = stripHtml(rawTitle);
  if (!cleaned) return "";

  const suffix = ` - ${source}`;
  if (cleaned.endsWith(suffix) && cleaned.length > suffix.length) {
    return cleaned.slice(0, -suffix.length).trim();
  }
  return cleaned;
}

function cleanSnippet(
  rawContent: string,
  title: string,
  source: string
): string {
  let cleaned = stripHtml(rawContent);
  if (!cleaned) {
    return title;
  }

  // Google News RSS descriptions often repeat the title and source name verbatim.
  if (cleaned.startsWith(title)) {
    cleaned = cleaned.slice(title.length).trim();
  }
  if (cleaned.startsWith(`- ${source}`)) {
    cleaned = cleaned.slice(source.length + 2).trim();
  } else if (cleaned === source || cleaned.endsWith(source)) {
    cleaned = cleaned.slice(0, -source.length).trim();
  }

  if (!cleaned || cleaned.length < 12) {
    return title;
  }

  if (cleaned.length > 240) {
    return `${cleaned.slice(0, 237).trimEnd()}...`;
  }
  return cleaned;
}

function normalizePubDate(rawDate?: string): { iso: string; timestamp: number } {
  if (rawDate) {
    const parsed = Date.parse(rawDate);
    if (Number.isFinite(parsed)) {
      return { iso: new Date(parsed).toISOString(), timestamp: parsed };
    }
  }
  const now = Date.now();
  return { iso: new Date(now).toISOString(), timestamp: now };
}

async function fetchFeedItems(url: string): Promise<NewsItem[]> {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; GoldTrackerDashboard/1.0; +http://localhost:3000)",
      Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Google News RSS merespons HTTP ${response.status} ${response.statusText}`
    );
  }

  const xml = await response.text();
  const feed = await parser.parseString(xml);
  const results: NewsItem[] = [];

  for (const item of feed.items ?? []) {
    const rawTitle = item.title ?? "";
    const link = item.link?.trim() ?? "";
    if (!rawTitle.trim() || !link) {
      continue;
    }

    const source = extractSource(item.source, rawTitle);
    const title = cleanTitle(rawTitle, source);
    if (!title) {
      continue;
    }

    const rawSnippet =
      item.contentSnippet || item.content || item.summary || "";
    const snippet = cleanSnippet(rawSnippet, title, source);
    const { iso } = normalizePubDate(item.isoDate ?? item.pubDate);

    results.push({
      title,
      source,
      pubDate: iso,
      link,
      snippet,
    });
  }

  return results;
}

function isRelevantGoldMacroNews(item: NewsItem): boolean {
  const combinedText = `${item.title} ${item.snippet}`;
  if (
    NOISE_TOPIC_REGEX.test(combinedText) &&
    !FINANCIAL_CONTEXT_REGEX.test(combinedText)
  ) {
    return false;
  }

  return (
    GOLD_RELEVANCE_REGEX.test(combinedText) ||
    FED_MACRO_RELEVANCE_REGEX.test(combinedText)
  );
}

function deduplicateAndSort(items: NewsItem[]): NewsItem[] {
  const seenTitles = new Set<string>();
  const seenLinks = new Set<string>();
  const unique: NewsItem[] = [];

  const sorted = [...items].sort(
    (a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate)
  );

  for (const item of sorted) {
    if (!isRelevantGoldMacroNews(item)) {
      continue;
    }
    const titleKey = item.title.toLowerCase();
    const linkKey = item.link;
    if (seenTitles.has(titleKey) || seenLinks.has(linkKey)) {
      continue;
    }
    seenTitles.add(titleKey);
    seenLinks.add(linkKey);
    unique.push(item);
  }

  return unique;
}

function selectBalancedItems(
  goldItems: NewsItem[],
  fedItems: NewsItem[],
  allItems: NewsItem[],
  limit: number
): NewsItem[] {
  const goldTop = goldItems.slice(0, 5);
  const fedTop = fedItems.slice(0, 5);
  const seeded = deduplicateAndSort([...goldTop, ...fedTop]);

  if (seeded.length >= limit) {
    return seeded.slice(0, limit);
  }

  return deduplicateAndSort([...seeded, ...allItems]).slice(0, limit);
}

async function fetchFreshNews(): Promise<NewsData> {
  const [goldRes, fedRes] = await Promise.allSettled([
    fetchFeedItems(GOLD_RSS_URL),
    fetchFeedItems(FED_MACRO_RSS_URL),
  ]);

  if (goldRes.status === "rejected" && fedRes.status === "rejected") {
    throw new Error(
      `Gagal memuat RSS berita emas & The Fed: ${
        goldRes.reason instanceof Error
          ? goldRes.reason.message
          : String(goldRes.reason)
      }`
    );
  }

  const goldItems = deduplicateAndSort(
    goldRes.status === "fulfilled" ? goldRes.value : []
  );
  const fedItems = deduplicateAndSort(
    fedRes.status === "fulfilled" ? fedRes.value : []
  );
  let combined = deduplicateAndSort([...goldItems, ...fedItems]);

  if (combined.length < NEWS_MIN_ITEMS) {
    try {
      const fallbackItems = await fetchFeedItems(FALLBACK_RSS_URL);
      combined = deduplicateAndSort([...combined, ...fallbackItems]);
    } catch (fallbackError) {
      if (combined.length === 0) {
        throw fallbackError;
      }
    }
  }

  if (combined.length === 0) {
    throw new Error(
      "Tidak ada berita emas global atau ekonomi AS yang berhasil dimuat dari RSS feed."
    );
  }

  const cutoffMs = Date.now() - NEWS_WINDOW_HOURS * 60 * 60 * 1000;
  const recentGold = goldItems.filter(
    (item) => Date.parse(item.pubDate) >= cutoffMs
  );
  const recentFed = fedItems.filter(
    (item) => Date.parse(item.pubDate) >= cutoffMs
  );
  const recentAll = combined.filter(
    (item) => Date.parse(item.pubDate) >= cutoffMs
  );

  const selected =
    recentAll.length >= NEWS_MIN_ITEMS
      ? selectBalancedItems(recentGold, recentFed, recentAll, NEWS_MAX_ITEMS)
      : selectBalancedItems(goldItems, fedItems, combined, NEWS_MAX_ITEMS);

  return {
    items: selected,
    updatedAt: new Date().toISOString(),
    cached: false,
    stale: false,
  };
}

/**
 * Returns 8-10 latest gold news items with 30-minute in-memory caching.
 */
export async function getNewsData(options?: {
  force?: boolean;
}): Promise<NewsData> {
  const existingCache = globalForNewsCache.__goldNewsCache ?? null;

  if (
    !options?.force &&
    existingCache &&
    Date.now() < existingCache.expiresAt
  ) {
    return {
      ...existingCache.data,
      cached: true,
      stale: false,
    };
  }

  try {
    const freshData = await fetchFreshNews();
    globalForNewsCache.__goldNewsCache = {
      data: freshData,
      expiresAt: Date.now() + NEWS_CACHE_TTL_MS,
    };
    return freshData;
  } catch (error) {
    if (existingCache) {
      return {
        ...existingCache.data,
        cached: true,
        stale: true,
        warning:
          "Gagal memperbarui berita terbaru dari Google News RSS. Menampilkan data cache terakhir.",
      };
    }
    throw error;
  }
}
