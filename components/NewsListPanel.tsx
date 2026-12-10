"use client";

import { AlertTriangle, ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import type { ApiMeta, NewsItem } from "@/types/dashboard";
import { formatRelativeTimeId } from "@/lib/format";

interface NewsListPanelProps {
  items: NewsItem[] | null;
  meta: ApiMeta;
  nowMs: number | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function NewsSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex items-center justify-between">
        <div className="h-5 w-48 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-4 w-24 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="rounded-xl border border-slate-100 p-4 dark:border-zinc-800"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-4 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
              <div className="h-3.5 w-16 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
            </div>
            <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
            <div className="mt-1.5 h-4 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
    </div>
  );
}

function shouldShowSnippet(title: string, snippet: string): boolean {
  const normTitle = title.trim().toLowerCase();
  const normSnippet = snippet.trim().toLowerCase();
  if (!normSnippet) return false;
  return normSnippet !== normTitle && !normTitle.startsWith(normSnippet);
}

export function NewsListPanel({
  items,
  meta,
  nowMs,
  loading,
  error,
  onRetry,
}: NewsListPanelProps) {
  if (loading && !items) {
    return <NewsSkeleton />;
  }

  if (error && !items) {
    return (
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Berita Emas &amp; Ekonomi Terbaru
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-zinc-400">
                {error}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </div>
      </section>
    );
  }

  if (!items) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Newspaper className="h-5 w-5 text-amber-500" />
          <h2 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-zinc-50">
            Berita Emas &amp; Ekonomi Terbaru
          </h2>
        </div>
        <span className="text-xs text-slate-500 sm:text-sm dark:text-zinc-400">
          Menampilkan {items.length} berita global: Emas, The Fed &amp; Ekonomi AS
        </span>
      </div>

      {error && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-800 sm:text-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Gagal memperbarui daftar berita: {error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-800 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-200 dark:hover:bg-rose-950/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </div>
      )}

      {meta.warning && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 sm:text-sm dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{meta.warning}</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-zinc-800">
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            Belum ada berita emas &amp; ekonomi AS terbaru yang tersedia.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((item) => {
            const showSnippet = shouldShowSnippet(item.title, item.snippet);
            const timeLabel =
              nowMs !== null ? formatRelativeTimeId(item.pubDate, nowMs) : "";

            return (
              <a
                key={item.link}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5 transition hover:border-amber-300 hover:bg-amber-50/30 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-amber-500/40 dark:hover:bg-zinc-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="inline-flex max-w-[65%] truncate rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      {item.source}
                    </span>
                    {timeLabel && (
                      <span className="shrink-0 text-xs text-slate-500 dark:text-zinc-400">
                        {timeLabel}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 flex items-start justify-between gap-2 text-base font-semibold leading-snug text-slate-900 group-hover:text-amber-700 dark:text-zinc-100 dark:group-hover:text-amber-300">
                    <span>{item.title}</span>
                    <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-amber-600 dark:text-zinc-500 dark:group-hover:text-amber-400" />
                  </h3>

                  {showSnippet && (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                      {item.snippet}
                    </p>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}
