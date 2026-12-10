"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  DollarSign,
  Minus,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type { MarketData } from "@/types/dashboard";
import {
  formatIDR,
  formatSignedPercent,
  formatSignedUSD,
  formatUSD,
} from "@/lib/format";

interface MetricCardsProps {
  data: MarketData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function MetricSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-36 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
            <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-200 dark:bg-zinc-800" />
          </div>
          <div className="mt-4 h-8 w-44 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
          <div className="mt-3 h-4 w-52 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
        </div>
      ))}
    </div>
  );
}

export function MetricCards({
  data,
  loading,
  error,
  onRetry,
}: MetricCardsProps) {
  if (loading && !data) {
    return <MetricSkeleton />;
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5 dark:border-rose-900/60 dark:bg-rose-950/30">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Gagal Memuat Data Harga Emas &amp; Kurs
              </h2>
              <p className="mt-0.5 text-sm text-rose-700 dark:text-rose-300/90">
                {error}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-200 dark:hover:bg-rose-950/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const isPositive = data.dailyChangePercent > 0;
  const isNegative = data.dailyChangePercent < 0;

  const ma7DiffPercent =
    data.latestMa7USD && data.latestMa7USD > 0
      ? ((data.currentPriceUSD - data.latestMa7USD) / data.latestMa7USD) * 100
      : null;

  const isSpot = data.priceBasis !== "futures";

  return (
    <section aria-label="Ringkasan Metrik Utama" className="space-y-3">
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Gagal memperbarui metrik pasar: {error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-800 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-200 dark:hover:bg-rose-950/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Kartu 1: Harga Emas Spot / Global */}
        <article className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-amber-300/80 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-amber-500/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:text-sm dark:text-zinc-400">
                {isSpot
                  ? "Harga Emas Spot (XAU/USD)"
                  : "Harga Emas Global (GC=F)"}
              </span>
              {isSpot && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Spot Live
                </span>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
              <DollarSign className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <p className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-zinc-50">
              {formatUSD(data.currentPriceUSD)}
            </p>
            <span className="text-sm font-medium text-slate-500 dark:text-zinc-400">
              / troy oz
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                isPositive
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : isNegative
                    ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                    : "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              {isPositive ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : isNegative ? (
                <ArrowDownRight className="h-3.5 w-3.5" />
              ) : (
                <Minus className="h-3.5 w-3.5" />
              )}
              {formatSignedPercent(data.dailyChangePercent)} (
              {formatSignedUSD(data.dailyChangeUSD)})
            </span>
            <span className="text-slate-500 dark:text-zinc-400">
              Penutupan lalu: {formatUSD(data.previousCloseUSD)}
            </span>
            {isSpot && data.futuresPriceUSD && (
              <span className="text-slate-400 dark:text-zinc-500">
                &bull; GC=F Futures: {formatUSD(data.futuresPriceUSD)}
              </span>
            )}
          </div>
        </article>

        {/* Kartu 2: Estimasi Harga Emas IDR/gram */}
        <article className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-white p-5 shadow-xs transition hover:border-amber-400/80 sm:p-6 dark:border-amber-500/25 dark:from-amber-950/25 dark:via-zinc-900 dark:to-zinc-900 dark:hover:border-amber-500/50">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-800/80 sm:text-sm dark:text-amber-300/80">
              Estimasi Emas (IDR / gram)
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
              <Coins className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <p className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-zinc-50">
              {formatIDR(data.estimatedIdrPerGram)}
            </p>
            <span className="text-sm font-medium text-slate-500 dark:text-zinc-400">
              / gram
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 sm:text-sm dark:text-zinc-400">
            <span className="font-medium text-amber-800 dark:text-amber-300">
              Estimasi harga spot global dalam IDR
            </span>
            <span className="whitespace-nowrap text-slate-500 dark:text-zinc-400">
              &bull; Rumus: ({isSpot ? "XAU/USD Spot" : "GC=F"} / 31,1035) &times;
              USD/IDR
            </span>
          </div>
        </article>

        {/* Kartu 3: Kurs USD/IDR & Posisi MA7 */}
        <article className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-sky-300/80 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-sky-500/40">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:text-sm dark:text-zinc-400">
              Kurs USD/IDR &amp; MA7
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <p className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-zinc-50">
              {formatIDR(data.usdToIdr)}
            </p>
            <span className="text-sm font-medium text-slate-500 dark:text-zinc-400">
              / 1 USD (IDR=X)
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span className="text-slate-600 dark:text-zinc-300">
              MA7:{" "}
              <strong className="font-semibold">
                {data.latestMa7USD !== null
                  ? formatUSD(data.latestMa7USD)
                  : "N/A"}
              </strong>
            </span>
            {ma7DiffPercent !== null && (
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ${
                  ma7DiffPercent >= 0
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                }`}
              >
                {ma7DiffPercent >= 0 ? "Di atas MA7" : "Di bawah MA7"} (
                {formatSignedPercent(ma7DiffPercent)})
              </span>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
