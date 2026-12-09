"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  ImagePlus,
  Info,
  MinusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type {
  ApiMeta,
  ChartVisionAnalysis,
  Confidence,
  GoldAnalysis,
  Sentiment,
  TechnicalIndicators,
} from "@/types/dashboard";
import { formatUSD } from "@/lib/format";

type PanelTab = "AUTO" | "VISION";

interface AiAnalysisPanelProps {
  data: GoldAnalysis | null;
  technicals: TechnicalIndicators | null;
  meta: ApiMeta;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  name: string;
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

function SentimentBadgeAndMeter({
  sentiment,
  bullishPercent,
  sentimentPercent,
  confidence,
}: {
  sentiment: Sentiment;
  bullishPercent: number;
  sentimentPercent: number;
  confidence: Confidence;
}) {
  const sentimentStyle = SENTIMENT_STYLES[sentiment] ?? SENTIMENT_STYLES.Netral;
  const SentimentIcon = sentimentStyle.icon;
  const clampedBullish = Math.round(Math.min(100, Math.max(0, bullishPercent)));
  const bearishPercent = 100 - clampedBullish;

  const badgeText =
    sentiment === "Netral"
      ? `Sentimen: Netral (${clampedBullish}% Bullish)`
      : `Sentimen: ${sentiment} (${sentimentPercent}%)`;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${sentimentStyle.badge}`}
        >
          <SentimentIcon className="h-3.5 w-3.5" />
          {badgeText}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-500" />
          Keyakinan: {confidence}
        </span>
      </div>

      {/* Sentiment Percentage Gauge Bar */}
      <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
          <span className="text-emerald-600 dark:text-emerald-400">
            Bullish {clampedBullish}%
          </span>
          <span className="text-rose-600 dark:text-rose-400">
            Bearish {bearishPercent}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={clampedBullish}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Persentase sentimen Bullish vs Bearish"
          className="flex h-2 w-full overflow-hidden rounded-full bg-rose-500/80"
        >
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${clampedBullish}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function TechnicalIndicatorsGrid({
  technicals,
}: {
  technicals: TechnicalIndicators;
}) {
  return (
    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          Indikator Teknikal Chart (OHLC)
        </h3>
        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
          {technicals.candlestickPattern}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
            RSI (14)
          </span>
          <span
            className={`font-semibold ${
              technicals.rsiStatus === "Overbought"
                ? "text-rose-600 dark:text-rose-400"
                : technicals.rsiStatus === "Oversold"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-800 dark:text-zinc-100"
            }`}
          >
            {technicals.rsi14 !== null
              ? `${technicals.rsi14} (${technicals.rsiStatus})`
              : "N/A"}
          </span>
        </div>

        <div className="rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
            MACD (12,26,9)
          </span>
          <span
            className={`font-semibold ${
              technicals.macd?.trend === "Bullish"
                ? "text-emerald-600 dark:text-emerald-400"
                : technicals.macd?.trend === "Bearish"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-800 dark:text-zinc-100"
            }`}
          >
            {technicals.macd
              ? `${technicals.macd.trend} (${technicals.macd.histogram >= 0 ? "+" : ""}${technicals.macd.histogram})`
              : "N/A"}
          </span>
        </div>

        <div className="rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
            EMA 9 / 21
          </span>
          <span
            className={`font-semibold ${
              technicals.emaCross === "Bullish"
                ? "text-emerald-600 dark:text-emerald-400"
                : technicals.emaCross === "Bearish"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-800 dark:text-zinc-100"
            }`}
          >
            {technicals.emaCross}{" "}
            {technicals.ema9 !== null ? `($${technicals.ema9.toFixed(0)})` : ""}
          </span>
        </div>

        <div className="rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
            Support / Resistance
          </span>
          <span className="flex flex-wrap items-center gap-x-1.5 font-semibold">
            <span className="text-emerald-600 dark:text-emerald-400">
              S: {technicals.supportLevels[0] ? formatUSD(technicals.supportLevels[0]) : "-"}
            </span>
            <span className="text-slate-400 dark:text-zinc-500">/</span>
            <span className="text-rose-600 dark:text-rose-400">
              R: {technicals.resistanceLevels[0] ? formatUSD(technicals.resistanceLevels[0]) : "-"}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

function AnalysisSkeleton() {
  return (
    <div className="mt-4 space-y-4">
      <div className="flex gap-2">
        <div className="h-7 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
        <div className="h-7 w-28 animate-pulse rounded-full bg-slate-100 dark:bg-zinc-800/70" />
      </div>
      <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800/70" />
      <div className="grid grid-cols-2 gap-2">
        <div className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
        <div className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
      </div>
      <div className="space-y-2">
        <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100 dark:bg-zinc-800/70" />
      </div>
    </div>
  );
}

async function prepareImageFile(file: File): Promise<PreparedImage> {
  const allowed = new Set(["image/png", "image/jpeg", "image/webp"]);
  if (!allowed.has(file.type)) {
    throw new Error("Format tidak didukung. Gunakan PNG, JPEG, atau WEBP.");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });

  // Resize/compress if larger than 1.8 MB to stay well below serverless body limits.
  if (file.size <= 1.8 * 1024 * 1024) {
    const commaIdx = rawDataUrl.indexOf(",");
    return {
      dataUrl: rawDataUrl,
      base64: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
      mimeType: file.type,
      name: file.name || "chart.png",
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Gagal memproses gambar chart."));
    el.src = rawDataUrl;
  });

  const maxWidth = 1600;
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia untuk kompresi gambar.");
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const outputMime = "image/jpeg";
  const compressedDataUrl = canvas.toDataURL(outputMime, 0.85);
  const commaIdx = compressedDataUrl.indexOf(",");

  return {
    dataUrl: compressedDataUrl,
    base64:
      commaIdx >= 0 ? compressedDataUrl.slice(commaIdx + 1) : compressedDataUrl,
    mimeType: outputMime,
    name: file.name || "chart.jpg",
  };
}

export function AiAnalysisPanel({
  data,
  technicals,
  meta,
  loading,
  error,
  onRetry,
}: AiAnalysisPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>("AUTO");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedImage, setSelectedImage] = useState<PreparedImage | null>(
    null
  );
  const [visionNote, setVisionNote] = useState<string>("");
  const [visionLoading, setVisionLoading] = useState<boolean>(false);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [visionResult, setVisionResult] =
    useState<ChartVisionAnalysis | null>(null);

  async function handleFileSelection(file: File | null | undefined) {
    if (!file) return;
    setVisionError(null);
    try {
      const prepared = await prepareImageFile(file);
      setSelectedImage(prepared);
      setVisionResult(null);
    } catch (err) {
      setVisionError(
        err instanceof Error ? err.message : "Gagal memproses gambar."
      );
    }
  }

  useEffect(() => {
    if (activeTab !== "VISION") return;

    function handlePaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void handleFileSelection(file);
            break;
          }
        }
      }
    }

    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("paste", handlePaste);
    };
  }, [activeTab]);

  async function handleAnalyzeScreenshot() {
    if (!selectedImage) return;
    setVisionLoading(true);
    setVisionError(null);
    try {
      const response = await fetch("/api/analyze-chart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: selectedImage.base64,
          mimeType: selectedImage.mimeType,
          note: visionNote.trim() || undefined,
        }),
      });

      const body = (await response.json()) as ChartVisionAnalysis & {
        error?: string;
        details?: string;
      };
      if (!response.ok) {
        throw new Error(
          body.details
            ? `${body.error ?? "Error"} (${body.details})`
            : body.error ?? `HTTP ${response.status}`
        );
      }
      setVisionResult(body);
    } catch (err) {
      setVisionError(
        err instanceof Error
          ? err.message
          : "Gagal menganalisis screenshot chart."
      );
    } finally {
      setVisionLoading(false);
    }
  }

  function renderAutoTab() {
    if (loading && !data) {
      return <AnalysisSkeleton />;
    }

    if (error && !data) {
      return (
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
      );
    }

    if (!data) {
      return null;
    }

    return (
      <div className="flex flex-1 flex-col justify-between">
        <div>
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

          <SentimentBadgeAndMeter
            sentiment={data.sentiment}
            bullishPercent={data.bullish_percent}
            sentimentPercent={data.sentiment_percent}
            confidence={data.confidence}
          />

          {technicals && <TechnicalIndicatorsGrid technicals={technicals} />}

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
      </div>
    );
  }

  function renderVisionTab() {
    return (
      <div className="mt-4 flex flex-1 flex-col justify-between">
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileSelection(e.target.files?.[0])}
            className="hidden"
          />

          {!selectedImage ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileSelection(e.dataTransfer.files?.[0]);
              }}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center transition hover:border-amber-400 dark:border-zinc-700 dark:bg-zinc-950/60 dark:hover:border-amber-500/60"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <ImagePlus className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-800 dark:text-zinc-100">
                Paste (Ctrl+V) atau Upload Screenshot Chart
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                Screenshot TradingView Anda lalu paste langsung di sini, atau
                pilih file PNG/JPEG/WEBP.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-amber-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <Camera className="h-3.5 w-3.5" />
                Pilih Gambar Chart
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative h-44 w-full overflow-hidden rounded-xl border border-slate-200 bg-zinc-950 dark:border-zinc-800">
                <Image
                  src={selectedImage.dataUrl}
                  alt="Preview screenshot chart"
                  fill
                  unoptimized
                  className="object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage(null);
                    setVisionResult(null);
                    setVisionError(null);
                  }}
                  aria-label="Hapus gambar"
                  className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900/80 text-white transition hover:bg-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={visionNote}
                  onChange={(e) => setVisionNote(e.target.value)}
                  placeholder="Catatan opsional (mis. XAU/USD 15m)"
                  maxLength={120}
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => void handleAnalyzeScreenshot()}
                  disabled={visionLoading}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-xs font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60 dark:text-zinc-950 dark:hover:bg-amber-400"
                >
                  <Sparkles
                    className={`h-3.5 w-3.5 ${visionLoading ? "animate-spin" : ""}`}
                  />
                  {visionLoading ? "Menganalisis..." : "Analisis Chart"}
                </button>
              </div>
            </div>
          )}

          {visionError && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{visionError}</span>
            </div>
          )}

          {visionResult && (
            <div className="mt-4 space-y-3">
              <SentimentBadgeAndMeter
                sentiment={visionResult.sentiment}
                bullishPercent={visionResult.bullish_percent}
                sentimentPercent={visionResult.sentiment_percent}
                confidence={visionResult.confidence}
              />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
                    Timeframe / Simbol
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-zinc-100">
                    {visionResult.timeframe_detected}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <span className="block text-[10px] text-slate-500 dark:text-zinc-400">
                    Struktur Pasar
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-zinc-100">
                    {visionResult.market_structure}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-emerald-200/60 bg-emerald-50/50 px-2.5 py-2 dark:border-emerald-500/20 dark:bg-emerald-950/20">
                  <span className="block text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                    Zona Support
                  </span>
                  <p className="mt-0.5 text-slate-700 dark:text-zinc-200">
                    {visionResult.support_zones.join(", ")}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200/60 bg-rose-50/50 px-2.5 py-2 dark:border-rose-500/20 dark:bg-rose-950/20">
                  <span className="block text-[10px] font-semibold uppercase text-rose-700 dark:text-rose-300">
                    Zona Resistance
                  </span>
                  <p className="mt-0.5 text-slate-700 dark:text-zinc-200">
                    {visionResult.resistance_zones.join(", ")}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Pola &amp; Pembacaan Visual
                </h3>
                <ul className="mt-1.5 space-y-1">
                  {visionResult.detected_patterns.map((pattern, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-zinc-300"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span>{pattern}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-sm leading-relaxed text-slate-700 dark:text-zinc-200">
                {visionResult.summary}
              </p>

              <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-3 dark:border-amber-500/20 dark:bg-amber-950/20">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Skenario Jangka Pendek
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-zinc-200">
                  {visionResult.short_term_outlook}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
          <span>
            {visionResult?.disclaimer ??
              "Analisis ini dihasilkan oleh AI sebagai alat bantu riset, bukan saran finansial."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
              Analisis Pasar AI
            </h2>
            {meta.model && (
              <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-400">
                {meta.model}
              </span>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Mode analisis AI"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-950"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "AUTO"}
            onClick={() => setActiveTab("AUTO")}
            className={`rounded-lg px-2.5 py-1 transition ${
              activeTab === "AUTO"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            Otomatis
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "VISION"}
            onClick={() => setActiveTab("VISION")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
              activeTab === "VISION"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Camera className="h-3 w-3" />
            Scan Chart
          </button>
        </div>
      </div>

      {activeTab === "AUTO" ? renderAutoTab() : renderVisionTab()}
    </section>
  );
}
