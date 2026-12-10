"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock, Coins, RefreshCw } from "lucide-react";
import type {
  AnalysisTimeframe,
  ApiMeta,
  CacheStatus,
  GoldAnalysis,
  MarketData,
  NewsItem,
} from "@/types/dashboard";
import { formatDateTimeId } from "@/lib/format";
import { ThemeToggle } from "@/components/ThemeToggle";
import { MetricCards } from "@/components/MetricCards";
import { GoldPriceChart } from "@/components/GoldPriceChart";
import { AiAnalysisPanel } from "@/components/AiAnalysisPanel";
import { IndicatorGuidePanel } from "@/components/IndicatorGuidePanel";
import { NewsListPanel } from "@/components/NewsListPanel";

const EMPTY_META: ApiMeta = {
  cache: null,
  updatedAt: null,
  model: null,
  warning: null,
};

function parseCacheHeader(value: string | null): CacheStatus | null {
  if (value === "HIT" || value === "MISS" || value === "STALE") {
    return value;
  }
  return null;
}

async function extractErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: string;
      details?: string;
    };
    if (body.error && body.details) {
      return `${body.error} (${body.details})`;
    }
    if (body.error) {
      return body.error;
    }
  } catch {
    // Ignore non-JSON error body.
  }
  return `Permintaan gagal dengan status HTTP ${response.status}.`;
}

async function requestMarket(force: boolean): Promise<MarketData> {
  const url = force ? "/api/market?force=true" : "/api/market";
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
  return (await response.json()) as MarketData;
}

async function requestNews(
  force: boolean
): Promise<{ items: NewsItem[]; meta: ApiMeta; nowMs: number }> {
  const url = force ? "/api/news?force=true" : "/api/news";
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
  const raw: unknown = await response.json();
  if (!Array.isArray(raw)) {
    throw new Error("Format respons berita tidak valid.");
  }
  const items = raw as NewsItem[];
  return {
    items,
    nowMs: Date.now(),
    meta: {
      cache: parseCacheHeader(response.headers.get("X-Cache")),
      updatedAt: response.headers.get("X-Updated-At"),
      warning: response.headers.get("X-News-Warning"),
    },
  };
}

async function requestAnalysis(
  force: boolean,
  timeframe: AnalysisTimeframe
): Promise<{ data: GoldAnalysis; meta: ApiMeta }> {
  const params = new URLSearchParams({ timeframe });
  if (force) params.set("force", "true");
  const response = await fetch(`/api/analyze?${params.toString()}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
  const data = (await response.json()) as GoldAnalysis;
  return {
    data,
    meta: {
      cache: parseCacheHeader(response.headers.get("X-Cache")),
      updatedAt: response.headers.get("X-Updated-At"),
      model: response.headers.get("X-Model"),
      warning: response.headers.get("X-Analyze-Warning"),
    },
  };
}

export function GoldDashboard() {
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [marketLoading, setMarketLoading] = useState<boolean>(true);
  const [marketError, setMarketError] = useState<string | null>(null);

  const [newsItems, setNewsItems] = useState<NewsItem[] | null>(null);
  const [newsMeta, setNewsMeta] = useState<ApiMeta>(EMPTY_META);
  const [newsNowMs, setNewsNowMs] = useState<number | null>(null);
  const [newsLoading, setNewsLoading] = useState<boolean>(true);
  const [newsError, setNewsError] = useState<string | null>(null);

  const [analysisTimeframe, setAnalysisTimeframe] =
    useState<AnalysisTimeframe>("5m");
  const [analysis, setAnalysis] = useState<GoldAnalysis | null>(null);
  const [analysisMeta, setAnalysisMeta] = useState<ApiMeta>(EMPTY_META);
  const [analysisLoading, setAnalysisLoading] = useState<boolean>(true);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const triggerMarket = useCallback((force = true) => {
    setMarketLoading(true);
    setMarketError(null);
    requestMarket(force)
      .then((data) => {
        setMarketData(data);
      })
      .catch((error: unknown) => {
        setMarketError(
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat data pasar."
        );
      })
      .finally(() => {
        setMarketLoading(false);
      });
  }, []);

  const triggerNews = useCallback((force = true) => {
    setNewsLoading(true);
    setNewsError(null);
    requestNews(force)
      .then(({ items, meta, nowMs }) => {
        setNewsItems(items);
        setNewsMeta(meta);
        setNewsNowMs(nowMs);
      })
      .catch((error: unknown) => {
        setNewsError(
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat berita."
        );
      })
      .finally(() => {
        setNewsLoading(false);
      });
  }, []);

  const triggerAnalysis = useCallback(
    (force = true, tf: AnalysisTimeframe = analysisTimeframe) => {
      setAnalysisLoading(true);
      setAnalysisError(null);
      requestAnalysis(force, tf)
        .then(({ data, meta }) => {
          setAnalysis(data);
          setAnalysisMeta(meta);
        })
        .catch((error: unknown) => {
          setAnalysisError(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat membuat analisis AI."
          );
        })
        .finally(() => {
          setAnalysisLoading(false);
        });
    },
    [analysisTimeframe]
  );

  function handleTimeframeChange(nextTf: AnalysisTimeframe) {
    if (nextTf === analysisTimeframe) return;
    setAnalysisTimeframe(nextTf);
    triggerAnalysis(false, nextTf);
  }

  useEffect(() => {
    let cancelled = false;

    requestMarket(false)
      .then((data) => {
        if (!cancelled) {
          setMarketData(data);
          setMarketError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMarketError(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat memuat data pasar."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setMarketLoading(false);
        }
      });

    requestNews(false)
      .then(({ items, meta, nowMs }) => {
        if (!cancelled) {
          setNewsItems(items);
          setNewsMeta(meta);
          setNewsNowMs(nowMs);
          setNewsError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setNewsError(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat memuat berita."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setNewsLoading(false);
        }
      });

    requestAnalysis(false, "5m")
      .then(({ data, meta }) => {
        if (!cancelled) {
          setAnalysis(data);
          setAnalysisMeta(meta);
          setAnalysisError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAnalysisError(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat membuat analisis AI."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAnalysisLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const isRefreshingAll = marketLoading || newsLoading || analysisLoading;

  function handleRefreshAll() {
    triggerMarket(true);
    triggerNews(true);
    triggerAnalysis(true, analysisTimeframe);
  }

  const lastUpdated =
    marketData?.updatedAt ?? analysisMeta.updatedAt ?? newsMeta.updatedAt;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <div className="mx-auto flex w-full max-w-none flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8 2xl:px-10">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-sm">
              <Coins className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-zinc-50">
                Gold Tracker &amp; AI Analyzer
              </h1>
              <p className="text-xs text-slate-500 sm:text-sm dark:text-zinc-400">
                Pantauan XAU/USD Spot, Swing M5, estimasi IDR/gram, berita, &amp;
                sentimen AI
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {lastUpdated && (
              <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 sm:inline-flex sm:text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                <Clock className="h-4 w-4 text-amber-500" />
                <span>Update: {formatDateTimeId(lastUpdated)}</span>
                {marketData?.cached && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                    CACHE
                  </span>
                )}
              </div>
            )}

            <ThemeToggle />

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isRefreshingAll}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshingAll ? "animate-spin" : ""}`}
              />
              <span>{isRefreshingAll ? "Memuat..." : "Refresh Data"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-none space-y-6 px-4 py-6 sm:px-6 lg:px-8 2xl:px-10">
        {marketData?.warning && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{marketData.warning}</span>
          </div>
        )}

        {/* 3 Kartu Metrik Utama */}
        <MetricCards
          data={marketData}
          loading={marketLoading}
          error={marketError}
          onRetry={() => triggerMarket(true)}
        />

        {/* Grafik Live / 30 Hari + Panel Analisis AI */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 2xl:col-span-7">
            <GoldPriceChart
              data={marketData}
              loading={marketLoading}
              error={marketError}
              onRetry={() => triggerMarket(true)}
            />
          </div>
          <div className="lg:col-span-5 2xl:col-span-5">
            <AiAnalysisPanel
              data={analysis}
              technicals={marketData?.technicals ?? null}
              intradayM5={marketData?.intradayM5 ?? null}
              dxy={marketData?.dxy ?? null}
              currentPriceUSD={marketData?.currentPriceUSD ?? null}
              priceBasis={marketData?.priceBasis ?? "spot"}
              timeframe={analysisTimeframe}
              onTimeframeChange={handleTimeframeChange}
              meta={analysisMeta}
              loading={analysisLoading}
              error={analysisError}
              onRetry={() => triggerAnalysis(true, analysisTimeframe)}
            />
          </div>
        </div>

        {/* Panduan & Penjelasan Indikator */}
        <IndicatorGuidePanel />

        {/* Daftar Berita Terbaru */}
        <NewsListPanel
          items={newsItems}
          meta={newsMeta}
          nowMs={newsNowMs}
          loading={newsLoading}
          error={newsError}
          onRetry={() => triggerNews(true)}
        />
      </main>

      {/* Footer */}
      <footer className="mx-auto w-full max-w-none px-4 pb-8 pt-2 text-center text-xs text-slate-500 sm:px-6 sm:text-sm lg:px-8 2xl:px-10 dark:text-zinc-500">
        Sumber data: Spot XAU/USD (Swissquote/Gold-API), Yahoo Finance (GC=F,
        IDR=X, DXY), TradingView, Google News RSS, dan Google Gemini API.
        Indikator teknikal &amp; analisis AI merupakan alat bantu riset, bukan
        saran finansial.
      </footer>
    </div>
  );
}
