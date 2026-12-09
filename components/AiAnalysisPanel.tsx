"use client";

import {
  AlertTriangle,
  Info,
  MinusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { ApiMeta, GoldAnalysis, Sentiment } from "@/types/dashboard";

interface AiAnalysisPanelProps {
  data: GoldAnalysis | null;
  meta: ApiMeta;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const SENTIMENT_STYLES: Record<
  Sentiment,
  {
    badge: string;
    icon: typeof TrendingUp;
  }
> = {
  Bullish: {
    badge:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: TrendingUp,
  },
  Bearish: {
    badge:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
    icon: TrendingDown,
  },
  Netral: {
    badge:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
    icon: MinusCircle,
  },
};

function AnalysisSkeleton() {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex items-center justify-between">
        <div className="h-5 w-40 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-5 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
      </div>
      <div className="mt-4 flex gap-2">
        <div className="h-7 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
        <div className="h-7 w-28 animate-pulse rounded-full bg-slate-100 dark:bg-zinc-800/70" />
      </div>
      <div className="mt-5 space-y-2">
        <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
      </div>
      <div className="mt-5 space-y-2.5">
        <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
      </div>
      <div className="mt-5 h-24 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800/60" />
    </div>
  );
}

export function AiAnalysisPanel({
  data,
  meta,
  loading,
  error,
  onRetry,
}: AiAnalysisPanelProps) {
  if (loading && !data) {
    return <AnalysisSkeleton />;
  }

  if (error && !data) {
    return (
      <section className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-amber-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
            Analisis Pasar AI
          </h2>
        </div>

        <div className="my-8 flex flex-col items-center justify-center text-center">
          <AlertTriangle className="h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm font-medium text-slate-900 dark:text-zinc-100">
            Analisis AI belum tersedia
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-600 dark:text-zinc-400">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Analisis Ulang
          </button>
        </div>

        <p className="text-[11px] text-slate-400 dark:text-zinc-500">
          Didukung oleh Google Gemini API.
        </p>
      </section>
    );
  }

  if (!data) {
    return null;
  }

  const sentimentStyle = SENTIMENT_STYLES[data.sentiment] ?? SENTIMENT_STYLES.Netral;
  const SentimentIcon = sentimentStyle.icon;

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
              Analisis Pasar AI
            </h2>
          </div>

          {meta.model && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {meta.model}
            </span>
          )}
        </div>

        {error && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Gagal memperbarui analisis AI: {error}</span>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-0.5 font-medium text-rose-800 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-200 dark:hover:bg-rose-950/60"
            >
              <RefreshCw className="h-3 w-3" />
              Coba Lagi
            </button>
          </div>
        )}

        {meta.warning && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{meta.warning}</span>
          </div>
        )}

        {/* Badge Sentimen & Confidence */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${sentimentStyle.badge}`}
          >
            <SentimentIcon className="h-3.5 w-3.5" />
            Sentimen: {data.sentiment}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-500" />
            Keyakinan: {data.confidence}
          </span>
        </div>

        {/* Ringkasan */}
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Ringkasan Hari Ini
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-zinc-200">
            {data.summary}
          </p>
        </div>

        {/* Pemicu Utama */}
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Pemicu Utama
          </h3>
          <ul className="mt-2 space-y-2">
            {data.key_drivers.map((driver, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-sm leading-snug text-slate-700 dark:text-zinc-300"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>{driver}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Prospek Jangka Pendek */}
        <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/60 p-3.5 dark:border-amber-500/20 dark:bg-amber-950/20">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            Prospek Jangka Pendek (1–7 Hari)
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-zinc-200">
            {data.short_term_outlook}
          </p>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="mt-4 flex items-start gap-2 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
        <span>{data.disclaimer}</span>
      </div>
    </section>
  );
}
