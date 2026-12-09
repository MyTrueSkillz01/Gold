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
  confidence: Confidence;
  summary: string;
  key_drivers: string[];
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
