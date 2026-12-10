export type AnalysisTimeframe = "5m" | "1d";

export interface TechnicalIndicators {
  ma7: number | null;
  ma20: number | null;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  emaCross: "Bullish" | "Bearish" | "Netral";
  rsi14: number | null;
  rsiStatus: "Overbought" | "Oversold" | "Netral";
  adx14: number | null;
  adxStatus: "Sideways" | "Mulai Trending" | "Tren Kuat";
  vwap: number | null;
  vwapBias: "Di atas VWAP" | "Di bawah VWAP" | "Dekat VWAP" | null;
  macd: {
    line: number;
    signal: number;
    histogram: number;
    trend: "Bullish" | "Bearish" | "Netral";
  } | null;
  bollinger: {
    upper: number;
    middle: number;
    lower: number;
  } | null;
  atr14: number | null;
  suggestedSlDistanceUSD: number | null;
  supportLevels: number[];
  resistanceLevels: number[];
  candlestickPattern: string;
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
  technicals?: TechnicalIndicators;
  intradayM5?: IntradayM5Data | null;
  dxy?: DxyQuote | null;
  history: MarketHistoryPoint[];
  updatedAt: string;
  cached: boolean;
  stale: boolean;
  warning?: string;
  source: "yahoo-finance2";
}

export interface NewsItem {
  title: string;
  source: string;
  pubDate: string;
  link: string;
  snippet: string;
}

export type Sentiment = "Bullish" | "Bearish" | "Netral";
export type Confidence = "Tinggi" | "Sedang" | "Rendah";

export interface GoldAnalysis {
  sentiment: Sentiment;
  bullish_percent: number;
  sentiment_percent: number;
  confidence: Confidence;
  summary: string;
  key_drivers: string[];
  short_term_outlook: string;
  disclaimer: string;
}

export interface ChartVisionAnalysis {
  sentiment: Sentiment;
  bullish_percent: number;
  sentiment_percent: number;
  confidence: Confidence;
  timeframe_detected: string;
  market_structure: string;
  detected_patterns: string[];
  support_zones: string[];
  resistance_zones: string[];
  summary: string;
  short_term_outlook: string;
  disclaimer: string;
}

export type CacheStatus = "HIT" | "MISS" | "STALE";

export interface ApiMeta {
  cache: CacheStatus | null;
  updatedAt: string | null;
  model?: string | null;
  warning?: string | null;
}
