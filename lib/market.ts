import YahooFinance from "yahoo-finance2";
import {
  computeTechnicalIndicators,
  type OhlcBar,
  type TechnicalIndicators,
} from "@/lib/technicals";

export const TROY_OUNCE_TO_GRAM = 31.1035;
export const CACHE_TTL_MS = 60 * 1000; // 1 menit agar harga Spot XAU/USD & level M5 tetap sinkron
export const HISTORY_DAYS = 30;
export const MA_WINDOW = 7;
export const LOOKBACK_CALENDAR_DAYS = 120;
export const M5_LOOKBACK_DAYS = 4;

export interface MarketHistoryPoint {
  date: string;
  priceUSD: number;
  ma7: number | null;
  usdToIdr: number;
  estimatedIdrPerGram: number;
  ma7IdrPerGram: number | null;
}

export interface IntradayM5Data {
  timeframe: "5m";
  barCount: number;
  lastCandleTime: string | null;
  sessionHigh: number | null;
  sessionLow: number | null;
  technicals: TechnicalIndicators;
}

export interface DxyQuote {
  price: number;
  changePercent: number;
}

export interface MarketData {
  currentPriceUSD: number;
  previousCloseUSD: number;
  dailyChangeUSD: number;
  dailyChangePercent: number;
  usdToIdr: number;
  estimatedIdrPerGram: number;
  latestMa7USD: number | null;
  priceBasis: "spot" | "futures";
  priceProvider: string;
  futuresPriceUSD: number | null;
  spotBasisUSD: number | null;
  technicals: TechnicalIndicators;
  intradayM5: IntradayM5Data | null;
  dxy: DxyQuote | null;
  history: MarketHistoryPoint[];
  updatedAt: string;
  cached: boolean;
  stale: boolean;
  warning?: string;
  source: "spot+yahoo-finance2" | "yahoo-finance2";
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

function normalizeOhlcBars(
  quotes: Array<{
    date: Date;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    volume?: number | null;
  }>,
  keyMode: "day" | "timestamp"
): OhlcBar[] {
  const byKey = new Map<string, OhlcBar>();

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
    const volume =
      typeof item.volume === "number" &&
      Number.isFinite(item.volume) &&
      item.volume > 0
        ? item.volume
        : undefined;

    const key =
      keyMode === "day" ? formatDateKey(item.date) : item.date.toISOString();
    byKey.set(key, { date: key, open, high, low, close, volume });
  }

  return Array.from(byKey.values()).sort((a, b) =>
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

interface SpotQuoteResult {
  price: number;
  provider: string;
}

async function fetchSwissquoteSpot(): Promise<SpotQuoteResult | null> {
  const response = await fetch(
    "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD",
    {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "Mozilla/5.0" },
    }
  );
  if (!response.ok) return null;

  const payload = (await response.json()) as Array<{
    spreadProfilePrices?: Array<{
      spreadProfile?: string;
      bid?: number;
      ask?: number;
    }>;
  }>;

  if (!Array.isArray(payload) || payload.length === 0) return null;
  const profiles = payload[0]?.spreadProfilePrices;
  if (!Array.isArray(profiles) || profiles.length === 0) return null;

  const chosen =
    profiles.find((p) => p.spreadProfile === "prime") ??
    profiles.find((p) => p.spreadProfile === "premium") ??
    profiles[0];

  if (!chosen || !isPositiveFinite(chosen.bid) || !isPositiveFinite(chosen.ask)) {
    return null;
  }

  const mid = (chosen.bid + chosen.ask) / 2;
  return {
    price: roundTo(mid, 2),
    provider: "Swissquote XAU/USD Spot",
  };
}

async function fetchGoldApiSpot(): Promise<SpotQuoteResult | null> {
  const response = await fetch("https://api.gold-api.com/price/XAU", {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!response.ok) return null;

  const payload = (await response.json()) as { price?: unknown };
  if (!isPositiveFinite(payload?.price)) return null;

  return {
    price: roundTo(payload.price, 2),
    provider: "Gold-API XAU/USD Spot",
  };
}

/**
 * Fetches live Spot XAU/USD price using Swissquote BBO as primary and Gold-API as fallback.
 */
async function fetchLiveSpotXauUsd(): Promise<SpotQuoteResult | null> {
  const [swissRes, goldApiRes] = await Promise.allSettled([
    fetchSwissquoteSpot(),
    fetchGoldApiSpot(),
  ]);

  if (swissRes.status === "fulfilled" && swissRes.value) {
    return swissRes.value;
  }
  if (goldApiRes.status === "fulfilled" && goldApiRes.value) {
    return goldApiRes.value;
  }
  return null;
}

/**
 * Shifts OHLC bars by a constant USD offset to calibrate Futures candles to live Spot basis.
 */
function shiftOhlcBars(bars: OhlcBar[], offsetUSD: number): OhlcBar[] {
  if (!Number.isFinite(offsetUSD) || Math.abs(offsetUSD) < 0.01) {
    return bars;
  }

  return bars.map((bar) => ({
    ...bar,
    open: roundTo(Math.max(0.01, bar.open - offsetUSD), 2),
    high: roundTo(Math.max(0.01, bar.high - offsetUSD), 2),
    low: roundTo(Math.max(0.01, bar.low - offsetUSD), 2),
    close: roundTo(Math.max(0.01, bar.close - offsetUSD), 2),
  }));
}

function buildIntradayM5Data(
  m5Quotes: Array<{
    date: Date;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    volume?: number | null;
  }>,
  currentPriceUSD: number,
  isSpotMode: boolean
): IntradayM5Data | null {
  let m5Bars = normalizeOhlcBars(m5Quotes, "timestamp");
  if (m5Bars.length < 15) {
    return null;
  }

  if (isSpotMode) {
    const lastBarClose = m5Bars[m5Bars.length - 1].close;
    const m5Offset = lastBarClose - currentPriceUSD;
    if (
      Number.isFinite(m5Offset) &&
      Math.abs(m5Offset) <= lastBarClose * 0.05
    ) {
      m5Bars = shiftOhlcBars(m5Bars, m5Offset);
    }
  }

  const latestDay = m5Bars[m5Bars.length - 1].date.slice(0, 10);
  const sameDayBars = m5Bars.filter((b) => b.date.slice(0, 10) === latestDay);
  const sessionWindow =
    sameDayBars.length >= 12 ? sameDayBars : m5Bars.slice(-48);

  const sessionHigh = roundTo(
    Math.max(...sessionWindow.map((b) => b.high)),
    2
  );
  const sessionLow = roundTo(Math.min(...sessionWindow.map((b) => b.low)), 2);

  return {
    timeframe: "5m",
    barCount: m5Bars.length,
    lastCandleTime: m5Bars[m5Bars.length - 1].date,
    sessionHigh,
    sessionLow,
    technicals: computeTechnicalIndicators(m5Bars, currentPriceUSD, {
      includeVwap: true,
    }),
  };
}

async function fetchFreshMarketData(): Promise<MarketData> {
  const period2 = new Date();
  const period1 = new Date(
    period2.getTime() - LOOKBACK_CALENDAR_DAYS * 24 * 60 * 60 * 1000
  );
  const m5Period1 = new Date(
    period2.getTime() - M5_LOOKBACK_DAYS * 24 * 60 * 60 * 1000
  );

  const [
    goldChartRes,
    idrChartRes,
    goldQuoteRes,
    idrQuoteRes,
    goldM5ChartRes,
    dxyQuoteRes,
    spotQuoteRes,
  ] = await Promise.allSettled([
    yahooFinance.chart("GC=F", { period1, period2, interval: "1d" }),
    yahooFinance.chart("IDR=X", { period1, period2, interval: "1d" }),
    yahooFinance.quote("GC=F"),
    yahooFinance.quote("IDR=X"),
    yahooFinance.chart("GC=F", {
      period1: m5Period1,
      period2,
      interval: "5m",
    }),
    yahooFinance.quote("DX-Y.NYB"),
    fetchLiveSpotXauUsd(),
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
  const spotQuote =
    spotQuoteRes.status === "fulfilled" ? spotQuoteRes.value : null;

  const goldBars = normalizeOhlcBars(goldChart.quotes, "day");
  const idrBars = normalizeOhlcBars(idrChart.quotes, "day");

  if (goldBars.length === 0) {
    throw new Error("Data historis GC=F dari Yahoo Finance kosong.");
  }
  if (idrBars.length === 0) {
    throw new Error("Data historis IDR=X dari Yahoo Finance kosong.");
  }

  const rawFuturesPriceUSD = isPositiveFinite(goldQuote?.regularMarketPrice)
    ? goldQuote.regularMarketPrice
    : isPositiveFinite(goldChart.meta.regularMarketPrice)
      ? goldChart.meta.regularMarketPrice
      : goldBars[goldBars.length - 1].close;

  const rawUsdToIdr = isPositiveFinite(idrQuote?.regularMarketPrice)
    ? idrQuote.regularMarketPrice
    : isPositiveFinite(idrChart.meta.regularMarketPrice)
      ? idrChart.meta.regularMarketPrice
      : idrBars[idrBars.length - 1].close;

  const futuresPriceUSD = roundTo(rawFuturesPriceUSD, 2);
  const usdToIdr = roundTo(rawUsdToIdr, 2);

  const gcPreviousCloseUSD = resolvePreviousCloseUSD(
    goldQuote?.regularMarketPreviousClose,
    goldChart.meta.chartPreviousClose ?? goldChart.meta.previousClose,
    goldBars,
    futuresPriceUSD
  );

  const spotValid =
    spotQuote !== null &&
    Math.abs(futuresPriceUSD - spotQuote.price) <= futuresPriceUSD * 0.05;

  const priceBasis: "spot" | "futures" = spotValid ? "spot" : "futures";
  const priceProvider = spotValid
    ? spotQuote.provider
    : "Yahoo Finance GC=F";
  const currentPriceUSD = spotValid
    ? roundTo(spotQuote.price, 2)
    : futuresPriceUSD;
  const spotBasisUSD = spotValid
    ? roundTo(futuresPriceUSD - currentPriceUSD, 2)
    : null;
  const previousCloseUSD =
    spotValid && spotBasisUSD !== null
      ? roundTo(Math.max(0.01, gcPreviousCloseUSD - spotBasisUSD), 2)
      : gcPreviousCloseUSD;

  const effectiveGoldBars =
    spotValid && spotBasisUSD !== null
      ? shiftOhlcBars(goldBars, spotBasisUSD)
      : goldBars;

  const estimatedIdrPerGram = Math.round(
    (currentPriceUSD / TROY_OUNCE_TO_GRAM) * usdToIdr
  );

  const dailyChangeUSD = roundTo(currentPriceUSD - previousCloseUSD, 2);
  const rawChangePercent =
    previousCloseUSD > 0
      ? ((currentPriceUSD - previousCloseUSD) / previousCloseUSD) * 100
      : typeof goldQuote?.regularMarketChangePercent === "number" &&
          Number.isFinite(goldQuote.regularMarketChangePercent)
        ? goldQuote.regularMarketChangePercent
        : 0;
  const dailyChangePercent = roundTo(rawChangePercent, 2);

  const history = buildHistorySeries(effectiveGoldBars, idrBars, usdToIdr);
  const latestMa7USD =
    history.length > 0 ? history[history.length - 1].ma7 : null;
  const technicals = computeTechnicalIndicators(
    effectiveGoldBars,
    currentPriceUSD,
    {
      includeVwap: false,
    }
  );

  const intradayM5 =
    goldM5ChartRes.status === "fulfilled"
      ? buildIntradayM5Data(
          goldM5ChartRes.value.quotes,
          currentPriceUSD,
          spotValid
        )
      : null;

  const dxyQuote =
    dxyQuoteRes.status === "fulfilled" ? dxyQuoteRes.value : null;
  const dxy: DxyQuote | null = isPositiveFinite(dxyQuote?.regularMarketPrice)
    ? {
        price: roundTo(dxyQuote.regularMarketPrice, 2),
        changePercent:
          typeof dxyQuote.regularMarketChangePercent === "number" &&
          Number.isFinite(dxyQuote.regularMarketChangePercent)
            ? roundTo(dxyQuote.regularMarketChangePercent, 2)
            : 0,
      }
    : null;

  return {
    currentPriceUSD,
    previousCloseUSD,
    dailyChangeUSD,
    dailyChangePercent,
    usdToIdr,
    estimatedIdrPerGram,
    latestMa7USD,
    priceBasis,
    priceProvider,
    futuresPriceUSD,
    spotBasisUSD,
    technicals,
    intradayM5,
    dxy,
    history,
    updatedAt: new Date().toISOString(),
    cached: false,
    stale: false,
    source: spotValid ? "spot+yahoo-finance2" : "yahoo-finance2",
  };
}

/**
 * Returns latest, 5m intraday swing indicators, DXY, and 30-day historical gold metrics.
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
