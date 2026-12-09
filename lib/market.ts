import YahooFinance from "yahoo-finance2";
import {
  computeTechnicalIndicators,
  type OhlcBar,
  type TechnicalIndicators,
} from "@/lib/technicals";

export const TROY_OUNCE_TO_GRAM = 31.1035;
export const CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
export const HISTORY_DAYS = 30;
export const MA_WINDOW = 7;
export const LOOKBACK_CALENDAR_DAYS = 120;

export interface MarketHistoryPoint {
  date: string;
  priceUSD: number;
  ma7: number | null;
  usdToIdr: number;
  estimatedIdrPerGram: number;
  ma7IdrPerGram: number | null;
}

export interface MarketData {
  currentPriceUSD: number;
  previousCloseUSD: number;
  dailyChangeUSD: number;
  dailyChangePercent: number;
  usdToIdr: number;
  estimatedIdrPerGram: number;
  latestMa7USD: number | null;
  technicals: TechnicalIndicators;
  history: MarketHistoryPoint[];
  updatedAt: string;
  cached: boolean;
  stale: boolean;
  warning?: string;
  source: "yahoo-finance2";
}

type DailyBar = OhlcBar;

interface MarketCacheEntry {
  data: MarketData;
  expiresAt: number;
}

const globalForMarketCache = globalThis as typeof globalThis & {
  __goldMarketCache?: MarketCacheEntry | null;
};

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"],
});

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Normalizes Yahoo chart quotes into sorted, deduplicated daily close bars.
 */
function extractDailyBars(
  quotes: Array<{
    date: Date;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
  }>
): DailyBar[] {
  const byDate = new Map<string, DailyBar>();

  for (const item of quotes) {
    if (!(item.date instanceof Date) || Number.isNaN(item.date.getTime())) {
      continue;
    }
    if (!isPositiveFinite(item.close)) {
      continue;
    }
    const close = item.close;
    const open = isPositiveFinite(item.open) ? item.open : close;
    const high = isPositiveFinite(item.high)
      ? Math.max(item.high, open, close)
      : Math.max(open, close);
    const low = isPositiveFinite(item.low)
      ? Math.min(item.low, open, close)
      : Math.min(open, close);

    const dateKey = formatDateKey(item.date);
    byDate.set(dateKey, { date: dateKey, open, high, low, close });
  }

  return Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

/**
 * Finds the exchange rate on the exact date or the most recent prior trading day.
 */
function resolveRateForDate(
  targetDate: string,
  idrBars: DailyBar[],
  fallbackRate: number
): number {
  let matched: number | null = null;

  for (const bar of idrBars) {
    if (bar.date <= targetDate) {
      matched = bar.close;
    } else {
      break;
    }
  }

  return matched ?? idrBars[0]?.close ?? fallbackRate;
}

function computeSimpleMovingAverage(
  values: number[],
  index: number,
  windowSize: number
): number | null {
  if (index + 1 < windowSize) {
    return null;
  }

  let sum = 0;
  for (let i = index - windowSize + 1; i <= index; i++) {
    sum += values[i];
  }
  return sum / windowSize;
}

function buildHistorySeries(
  goldBars: DailyBar[],
  idrBars: DailyBar[],
  fallbackUsdToIdr: number
): MarketHistoryPoint[] {
  const rawPoints = goldBars.map((bar) => {
    const priceUSD = roundTo(bar.close, 2);
    const usdToIdr = roundTo(
      resolveRateForDate(bar.date, idrBars, fallbackUsdToIdr),
      2
    );
    const estimatedIdrPerGram = Math.round(
      (priceUSD / TROY_OUNCE_TO_GRAM) * usdToIdr
    );

    return {
      date: bar.date,
      priceUSD,
      usdToIdr,
      estimatedIdrPerGram,
    };
  });

  const usdSeries = rawPoints.map((point) => point.priceUSD);
  const idrGramSeries = rawPoints.map((point) => point.estimatedIdrPerGram);

  const enriched: MarketHistoryPoint[] = rawPoints.map((point, index) => {
    const ma7Raw = computeSimpleMovingAverage(usdSeries, index, MA_WINDOW);
    const ma7IdrRaw = computeSimpleMovingAverage(
      idrGramSeries,
      index,
      MA_WINDOW
    );

    return {
      ...point,
      ma7: ma7Raw !== null ? roundTo(ma7Raw, 2) : null,
      ma7IdrPerGram: ma7IdrRaw !== null ? Math.round(ma7IdrRaw) : null,
    };
  });

  return enriched.slice(-HISTORY_DAYS);
}

function resolvePreviousCloseUSD(
  quotePreviousClose: unknown,
  chartPreviousClose: unknown,
  goldBars: DailyBar[],
  currentPriceUSD: number
): number {
  if (isPositiveFinite(quotePreviousClose)) {
    return roundTo(quotePreviousClose, 2);
  }
  if (isPositiveFinite(chartPreviousClose)) {
    return roundTo(chartPreviousClose, 2);
  }
  if (goldBars.length >= 2) {
    const todayKey = formatDateKey(new Date());
    const lastBar = goldBars[goldBars.length - 1];
    const isSameDayOrPrice =
      lastBar.date === todayKey ||
      roundTo(lastBar.close, 2) === currentPriceUSD;

    const prevIndex = isSameDayOrPrice
      ? goldBars.length - 2
      : goldBars.length - 1;
    return roundTo(goldBars[prevIndex].close, 2);
  }
  return goldBars[0] ? roundTo(goldBars[0].close, 2) : currentPriceUSD;
}

async function fetchFreshMarketData(): Promise<MarketData> {
  const period2 = new Date();
  const period1 = new Date(
    period2.getTime() - LOOKBACK_CALENDAR_DAYS * 24 * 60 * 60 * 1000
  );

  const [goldChartRes, idrChartRes, goldQuoteRes, idrQuoteRes] =
    await Promise.allSettled([
      yahooFinance.chart("GC=F", { period1, period2, interval: "1d" }),
      yahooFinance.chart("IDR=X", { period1, period2, interval: "1d" }),
      yahooFinance.quote("GC=F"),
      yahooFinance.quote("IDR=X"),
    ]);

  if (goldChartRes.status === "rejected") {
    throw new Error(
      `Gagal mengambil data historis emas (GC=F): ${
        goldChartRes.reason instanceof Error
          ? goldChartRes.reason.message
          : String(goldChartRes.reason)
      }`
    );
  }
  if (idrChartRes.status === "rejected") {
    throw new Error(
      `Gagal mengambil data kurs USD/IDR (IDR=X): ${
        idrChartRes.reason instanceof Error
          ? idrChartRes.reason.message
          : String(idrChartRes.reason)
      }`
    );
  }

  const goldChart = goldChartRes.value;
  const idrChart = idrChartRes.value;
  const goldQuote =
    goldQuoteRes.status === "fulfilled" ? goldQuoteRes.value : null;
  const idrQuote =
    idrQuoteRes.status === "fulfilled" ? idrQuoteRes.value : null;

  const goldBars = extractDailyBars(goldChart.quotes);
  const idrBars = extractDailyBars(idrChart.quotes);

  if (goldBars.length === 0) {
    throw new Error("Data historis GC=F dari Yahoo Finance kosong.");
  }
  if (idrBars.length === 0) {
    throw new Error("Data historis IDR=X dari Yahoo Finance kosong.");
  }

  const rawCurrentPriceUSD = isPositiveFinite(goldQuote?.regularMarketPrice)
    ? goldQuote.regularMarketPrice
    : isPositiveFinite(goldChart.meta.regularMarketPrice)
      ? goldChart.meta.regularMarketPrice
      : goldBars[goldBars.length - 1].close;

  const rawUsdToIdr = isPositiveFinite(idrQuote?.regularMarketPrice)
    ? idrQuote.regularMarketPrice
    : isPositiveFinite(idrChart.meta.regularMarketPrice)
      ? idrChart.meta.regularMarketPrice
      : idrBars[idrBars.length - 1].close;

  const currentPriceUSD = roundTo(rawCurrentPriceUSD, 2);
  const usdToIdr = roundTo(rawUsdToIdr, 2);
  const estimatedIdrPerGram = Math.round(
    (currentPriceUSD / TROY_OUNCE_TO_GRAM) * usdToIdr
  );

  const previousCloseUSD = resolvePreviousCloseUSD(
    goldQuote?.regularMarketPreviousClose,
    goldChart.meta.chartPreviousClose ?? goldChart.meta.previousClose,
    goldBars,
    currentPriceUSD
  );

  const dailyChangeUSD = roundTo(currentPriceUSD - previousCloseUSD, 2);
  const rawChangePercent =
    typeof goldQuote?.regularMarketChangePercent === "number" &&
    Number.isFinite(goldQuote.regularMarketChangePercent)
      ? goldQuote.regularMarketChangePercent
      : previousCloseUSD > 0
        ? ((currentPriceUSD - previousCloseUSD) / previousCloseUSD) * 100
        : 0;
  const dailyChangePercent = roundTo(rawChangePercent, 2);

  const history = buildHistorySeries(goldBars, idrBars, usdToIdr);
  const latestMa7USD =
    history.length > 0 ? history[history.length - 1].ma7 : null;
  const technicals = computeTechnicalIndicators(goldBars, currentPriceUSD);

  return {
    currentPriceUSD,
    previousCloseUSD,
    dailyChangeUSD,
    dailyChangePercent,
    usdToIdr,
    estimatedIdrPerGram,
    latestMa7USD,
    technicals,
    history,
    updatedAt: new Date().toISOString(),
    cached: false,
    stale: false,
    source: "yahoo-finance2",
  };
}

/**
 * Returns latest & 30-day historical gold market metrics with 30-minute in-memory caching.
 */
export async function getMarketData(options?: {
  force?: boolean;
}): Promise<MarketData> {
  const existingCache = globalForMarketCache.__goldMarketCache ?? null;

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
    const freshData = await fetchFreshMarketData();
    globalForMarketCache.__goldMarketCache = {
      data: freshData,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    return freshData;
  } catch (error) {
    if (existingCache) {
      return {
        ...existingCache.data,
        cached: true,
        stale: true,
        warning:
          "Gagal memperbarui data pasar terbaru dari Yahoo Finance. Menampilkan data cache terakhir.",
      };
    }
    throw error;
  }
}
