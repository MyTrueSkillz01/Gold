"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  HelpCircle,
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
  AnalysisTimeframe,
  ApiMeta,
  ChartVisionAnalysis,
  Confidence,
  DxyQuote,
  GoldAnalysis,
  IntradayM5Data,
  Sentiment,
  SetupBias,
  TechnicalIndicators,
  TradePlanScenario,
  TradeSetupAdvice,
} from "@/types/dashboard";
import { formatSignedPercent, formatUSD } from "@/lib/format";

type PanelTab = "AUTO" | "VISION";

interface AiAnalysisPanelProps {
  data: GoldAnalysis | null;
  technicals: TechnicalIndicators | null;
  intradayM5: IntradayM5Data | null;
  dxy: DxyQuote | null;
  currentPriceUSD?: number | null;
  priceBasis?: "spot" | "futures";
  timeframe: AnalysisTimeframe;
  onTimeframeChange: (tf: AnalysisTimeframe) => void;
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
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold sm:text-sm ${sentimentStyle.badge}`}
        >
          <SentimentIcon className="h-4 w-4" />
          {badgeText}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          <ShieldCheck className="h-4 w-4 text-sky-500" />
          Keyakinan: {confidence}
        </span>
      </div>

      {/* Sentiment Percentage Gauge Bar */}
      <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold sm:text-sm">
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
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-rose-500/80"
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

function getRsiHint(rsiStatus: TechnicalIndicators["rsiStatus"]): string {
  if (rsiStatus === "Overbought") return "Jenuh beli, rawan koreksi";
  if (rsiStatus === "Oversold") return "Jenuh jual, potensi pantulan";
  return "Ruang gerak masih seimbang";
}

function getAdxHint(adxStatus: TechnicalIndicators["adxStatus"]): string {
  if (adxStatus === "Tren Kuat") return "Tren kuat, ikuti pullback";
  if (adxStatus === "Mulai Trending") return "Arah mulai terbentuk";
  return "Sideways, rawan false signal";
}

function TechnicalIndicatorsGrid({
  technicals,
  intradayM5,
  dxy,
  timeframe,
  onJumpToGuide,
}: {
  technicals: TechnicalIndicators | null;
  intradayM5: IntradayM5Data | null;
  dxy: DxyQuote | null;
  timeframe: AnalysisTimeframe;
  onJumpToGuide: () => void;
}) {
  const activeTech =
    timeframe === "5m" && intradayM5
      ? intradayM5.technicals
      : technicals;

  if (!activeTech) {
    return null;
  }

  const isM5Mode = timeframe === "5m" && intradayM5 !== null;

  return (
    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:text-sm dark:text-zinc-400">
            {isM5Mode ? "Indikator Swing M5" : "Indikator Harian (1D)"}
          </h3>
          <button
            type="button"
            onClick={onJumpToGuide}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-amber-400 hover:text-amber-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-amber-300"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Penjelasan
          </button>
        </div>

        <span className="text-xs font-medium text-amber-700 sm:text-sm dark:text-amber-300">
          {activeTech.candlestickPattern}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {/* Chip 1: VWAP (M5) atau MA7/EMA50 (1D) */}
        {isM5Mode ? (
          <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
              VWAP Intraday
            </span>
            <span
              className={`mt-0.5 block text-sm font-bold sm:text-base ${
                activeTech.vwapBias === "Di atas VWAP"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : activeTech.vwapBias === "Di bawah VWAP"
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-800 dark:text-zinc-100"
              }`}
            >
              {activeTech.vwap !== null ? formatUSD(activeTech.vwap) : "N/A"}
            </span>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
              {activeTech.vwapBias ?? "Menunggu data sesi"}
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
              MA7 / EMA50
            </span>
            <span className="mt-0.5 block text-sm font-bold text-slate-800 sm:text-base dark:text-zinc-100">
              {activeTech.ma7 !== null ? formatUSD(activeTech.ma7) : "N/A"}
            </span>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
              EMA50:{" "}
              {activeTech.ema50 !== null ? formatUSD(activeTech.ema50) : "N/A"}
            </span>
          </div>
        )}

        {/* Chip 2: EMA 9 / 21 / 50 */}
        <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            EMA 9 / 21 {activeTech.ema50 !== null ? "/ 50" : ""}
          </span>
          <span
            className={`mt-0.5 block text-sm font-bold sm:text-base ${
              activeTech.emaCross === "Bullish"
                ? "text-emerald-600 dark:text-emerald-400"
                : activeTech.emaCross === "Bearish"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-800 dark:text-zinc-100"
            }`}
          >
            {activeTech.emaCross}{" "}
            {activeTech.ema9 !== null ? `($${activeTech.ema9.toFixed(0)})` : ""}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
            {activeTech.ema50 !== null
              ? `EMA50: ${formatUSD(activeTech.ema50)}`
              : "Filter tren dinamis"}
          </span>
        </div>

        {/* Chip 3: RSI (14) */}
        <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            RSI (14)
          </span>
          <span
            className={`mt-0.5 block text-sm font-bold sm:text-base ${
              activeTech.rsiStatus === "Overbought"
                ? "text-rose-600 dark:text-rose-400"
                : activeTech.rsiStatus === "Oversold"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-800 dark:text-zinc-100"
            }`}
          >
            {activeTech.rsi14 !== null
              ? `${activeTech.rsi14} (${activeTech.rsiStatus})`
              : "N/A"}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
            {getRsiHint(activeTech.rsiStatus)}
          </span>
        </div>

        {/* Chip 4: ADX (14) */}
        <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            ADX (14) Kekuatan Tren
          </span>
          <span
            className={`mt-0.5 block text-sm font-bold sm:text-base ${
              activeTech.adxStatus === "Tren Kuat"
                ? "text-emerald-600 dark:text-emerald-400"
                : activeTech.adxStatus === "Mulai Trending"
                  ? "text-amber-600 dark:text-amber-300"
                  : "text-slate-700 dark:text-zinc-300"
            }`}
          >
            {activeTech.adx14 !== null
              ? `${activeTech.adx14} (${activeTech.adxStatus})`
              : "N/A"}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
            {getAdxHint(activeTech.adxStatus)}
          </span>
        </div>

        {/* Chip 5: ATR (14) & Est. SL */}
        <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            ATR (14) Volatilitas
          </span>
          <span className="mt-0.5 block text-sm font-bold text-slate-800 sm:text-base dark:text-zinc-100">
            {activeTech.atr14 !== null ? `$${activeTech.atr14.toFixed(2)}` : "N/A"}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
            {activeTech.suggestedSlDistanceUSD !== null
              ? `Est. SL 1,5×: ±$${activeTech.suggestedSlDistanceUSD.toFixed(2)}`
              : "Mengukur rentang gerak"}
          </span>
        </div>

        {/* Chip 6: DXY atau MACD */}
        {dxy ? (
          <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
              US Dollar Index (DXY)
            </span>
            <span
              className={`mt-0.5 block text-sm font-bold sm:text-base ${
                dxy.changePercent < 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : dxy.changePercent > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-800 dark:text-zinc-100"
              }`}
            >
              {dxy.price.toFixed(2)} ({formatSignedPercent(dxy.changePercent)})
            </span>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
              {dxy.changePercent < 0
                ? "Dolar melemah (dukung emas)"
                : dxy.changePercent > 0
                  ? "Dolar menguat (tekan emas)"
                  : "Dolar cenderung datar"}
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
              MACD (12,26,9)
            </span>
            <span
              className={`mt-0.5 block text-sm font-bold sm:text-base ${
                activeTech.macd?.trend === "Bullish"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : activeTech.macd?.trend === "Bearish"
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-800 dark:text-zinc-100"
              }`}
            >
              {activeTech.macd
                ? `${activeTech.macd.trend} (${activeTech.macd.histogram >= 0 ? "+" : ""}${activeTech.macd.histogram})`
                : "N/A"}
            </span>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">
              Momentum histogram
            </span>
          </div>
        )}

        {/* Chip 7: Support / Resistance */}
        <div className="col-span-2 rounded-lg border border-slate-200/70 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Support / Resistance {isM5Mode ? "M5" : "1D"}
            </span>
            {activeTech.macd && (
              <span
                className={`text-xs font-medium ${
                  activeTech.macd.trend === "Bullish"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : activeTech.macd.trend === "Bearish"
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                MACD: {activeTech.macd.trend} (
                {activeTech.macd.histogram >= 0 ? "+" : ""}
                {activeTech.macd.histogram})
              </span>
            )}
          </div>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 text-sm font-semibold sm:text-base">
            <span className="text-emerald-600 dark:text-emerald-400">
              S:{" "}
              {activeTech.supportLevels[0]
                ? formatUSD(activeTech.supportLevels[0])
                : "-"}
              {activeTech.supportLevels[1]
                ? ` / ${formatUSD(activeTech.supportLevels[1])}`
                : ""}
            </span>
            <span className="text-slate-400 dark:text-zinc-500">|</span>
            <span className="text-rose-600 dark:text-rose-400">
              R:{" "}
              {activeTech.resistanceLevels[0]
                ? formatUSD(activeTech.resistanceLevels[0])
                : "-"}
              {activeTech.resistanceLevels[1]
                ? ` / ${formatUSD(activeTech.resistanceLevels[1])}`
                : ""}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

const BIAS_BADGE_STYLES: Record<SetupBias, string> = {
  "Prioritas Buy":
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
  "Prioritas Sell":
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
  "Wait & See":
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
};

function SideScenarioCard({
  side,
  scenario,
  highlighted,
}: {
  side: "BUY" | "SELL";
  scenario: TradePlanScenario;
  highlighted: boolean;
}) {
  const isBuy = side === "BUY";
  const cardBorder = isBuy
    ? highlighted
      ? "border-emerald-400/80 bg-emerald-50/70 ring-1 ring-emerald-400/40 dark:border-emerald-500/50 dark:bg-emerald-950/25 dark:ring-emerald-500/30"
      : "border-emerald-200/70 bg-emerald-50/35 dark:border-emerald-500/20 dark:bg-emerald-950/10"
    : highlighted
      ? "border-rose-400/80 bg-rose-50/70 ring-1 ring-rose-400/40 dark:border-rose-500/50 dark:bg-rose-950/25 dark:ring-rose-500/30"
      : "border-rose-200/70 bg-rose-50/35 dark:border-rose-500/20 dark:bg-rose-950/10";

  return (
    <div className={`rounded-xl border p-4 ${cardBorder}`}>
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide ${
            isBuy
              ? "text-emerald-700 dark:text-emerald-300"
              : "text-rose-700 dark:text-rose-300"
          }`}
        >
          {isBuy ? (
            <TrendingUp className="h-4 w-4" />
          ) : (
            <TrendingDown className="h-4 w-4" />
          )}
          {isBuy ? "Skenario Buy (Long)" : "Skenario Sell (Short)"}
        </span>
        {highlighted && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              isBuy
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
            }`}
          >
            Prioritas
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
        <div>
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            Zona Entry
          </span>
          <span className="font-mono text-sm font-bold text-slate-900 sm:text-base dark:text-zinc-100">
            {scenario.entry_zone}
          </span>
        </div>
        <div>
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            Stop Loss (SL)
          </span>
          <span className="font-mono text-sm font-bold text-rose-600 sm:text-base dark:text-rose-400">
            {scenario.stop_loss}
          </span>
        </div>
        <div>
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            Target TP1 / TP2
          </span>
          <span className="font-mono text-sm font-bold text-emerald-600 sm:text-base dark:text-emerald-400">
            {scenario.take_profit_1} / {scenario.take_profit_2}
          </span>
        </div>
        <div>
          <span className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            Risk : Reward
          </span>
          <span className="font-mono text-sm font-bold text-slate-800 sm:text-base dark:text-zinc-200">
            {scenario.risk_reward}
          </span>
        </div>
      </div>

      <p className="mt-3 border-t border-slate-200/60 pt-2 text-xs leading-relaxed text-slate-600 sm:text-sm dark:border-zinc-800/80 dark:text-zinc-300">
        <strong className="text-slate-800 dark:text-zinc-100">
          Konfirmasi:{" "}
        </strong>
        {scenario.confirmation}
      </p>
    </div>
  );
}

function TradeSetupSection({
  setup,
  timeframeLabel,
  currentPriceUSD,
  priceBasis,
}: {
  setup: TradeSetupAdvice;
  timeframeLabel: string;
  currentPriceUSD?: number | null;
  priceBasis?: "spot" | "futures";
}) {
  return (
    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 sm:text-sm dark:text-zinc-200">
            Skenario Entry Buy &amp; Sell ({timeframeLabel})
          </h3>
          {currentPriceUSD !== null && currentPriceUSD !== undefined && (
            <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
              {priceBasis === "futures" ? "Acuan Futures:" : "Acuan Spot:"}{" "}
              {formatUSD(currentPriceUSD)}
            </span>
          )}
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold sm:text-sm ${
            BIAS_BADGE_STYLES[setup.bias]
          }`}
        >
          {setup.bias}
        </span>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
        {setup.reason}
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
        <SideScenarioCard
          side="BUY"
          scenario={setup.buy}
          highlighted={setup.bias === "Prioritas Buy"}
        />
        <SideScenarioCard
          side="SELL"
          scenario={setup.sell}
          highlighted={setup.bias === "Prioritas Sell"}
        />
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
        Level di atas adalah simulasi teknikal berbasis ATR &amp; Support/Resistance
        untuk riset, bukan saran finansial atau sinyal eksekusi pasti.
      </p>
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
        <div className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
        <div className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
        <div className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
        <div className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60" />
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
  intradayM5,
  dxy,
  currentPriceUSD,
  priceBasis,
  timeframe,
  onTimeframeChange,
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

  function handleJumpToGuide() {
    const el = document.getElementById("panduan-indikator");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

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
    const timeframeSwitch = (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Pilih timeframe analisis"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-medium sm:text-sm dark:border-zinc-800 dark:bg-zinc-950"
        >
          <button
            type="button"
            onClick={() => onTimeframeChange("5m")}
            className={`rounded-md px-3 py-1.5 transition ${
              timeframe === "5m"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            M5 Swing
          </button>
          <button
            type="button"
            onClick={() => onTimeframeChange("1d")}
            className={`rounded-md px-3 py-1.5 transition ${
              timeframe === "1d"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            1D Harian
          </button>
        </div>

        <span className="text-xs text-slate-500 sm:text-sm dark:text-zinc-400">
          {timeframe === "5m"
            ? "Fokus: Intraday 5 menit"
            : "Fokus: Tren 1–7 hari"}
        </span>
      </div>
    );

    if (loading && !data) {
      return (
        <div className="flex flex-1 flex-col">
          {timeframeSwitch}
          <AnalysisSkeleton />
        </div>
      );
    }

    if (error && !data) {
      return (
        <div className="flex flex-1 flex-col">
          {timeframeSwitch}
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
        </div>
      );
    }

    if (!data) {
      return null;
    }

    return (
      <div className="flex flex-1 flex-col justify-between">
        <div>
          {timeframeSwitch}

          {loading && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>
                Memperbarui analisis AI untuk mode{" "}
                {timeframe === "5m" ? "M5 Swing" : "1D Harian"}...
              </span>
            </div>
          )}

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

          <TechnicalIndicatorsGrid
            technicals={technicals}
            intradayM5={intradayM5}
            dxy={dxy}
            timeframe={timeframe}
            onJumpToGuide={handleJumpToGuide}
          />

          {data.trade_setup && (
            <TradeSetupSection
              setup={data.trade_setup}
              timeframeLabel={timeframe === "5m" ? "M5" : "1D"}
              currentPriceUSD={currentPriceUSD}
              priceBasis={priceBasis}
            />
          )}

          {/* Ringkasan */}
          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:text-sm dark:text-zinc-400">
              Ringkasan Kondisi Pasar
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700 sm:text-base dark:text-zinc-200">
              {data.summary}
            </p>
          </div>

          {/* Pemicu Utama */}
          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:text-sm dark:text-zinc-400">
              Pemicu Utama
            </h3>
            <ul className="mt-2 space-y-2">
              {data.key_drivers.map((driver, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 sm:text-base dark:text-zinc-300"
                >
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span>{driver}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Prospek */}
          <div className="mt-5 rounded-xl border border-amber-200/70 bg-amber-50/60 p-4 dark:border-amber-500/20 dark:bg-amber-950/20">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 sm:text-sm dark:text-amber-300">
              {timeframe === "5m"
                ? "Prospek Swing M5 (15 Menit – Beberapa Jam)"
                : "Prospek Jangka Pendek (1–7 Hari)"}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700 sm:text-base dark:text-zinc-200">
              {data.short_term_outlook}
            </p>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="mt-5 flex items-start gap-2 border-t border-slate-100 pt-3.5 text-xs leading-relaxed text-slate-500 sm:text-sm dark:border-zinc-800 dark:text-zinc-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" />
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
                Screenshot TradingView 5m Anda lalu paste langsung di sini,
                atau pilih file PNG/JPEG/WEBP.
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
                  placeholder="Catatan opsional (mis. XAU/USD 5m)"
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

              <div className="grid grid-cols-2 gap-2.5 text-sm">
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <span className="block text-xs text-slate-500 dark:text-zinc-400">
                    Timeframe / Simbol
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-zinc-100">
                    {visionResult.timeframe_detected}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <span className="block text-xs text-slate-500 dark:text-zinc-400">
                    Struktur Pasar
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-zinc-100">
                    {visionResult.market_structure}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-sm">
                <div className="rounded-lg border border-emerald-200/60 bg-emerald-50/50 px-3 py-2.5 dark:border-emerald-500/20 dark:bg-emerald-950/20">
                  <span className="block text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                    Zona Support
                  </span>
                  <p className="mt-0.5 text-slate-700 dark:text-zinc-200">
                    {visionResult.support_zones.join(", ")}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200/60 bg-rose-50/50 px-3 py-2.5 dark:border-rose-500/20 dark:bg-rose-950/20">
                  <span className="block text-xs font-semibold uppercase text-rose-700 dark:text-rose-300">
                    Zona Resistance
                  </span>
                  <p className="mt-0.5 text-slate-700 dark:text-zinc-200">
                    {visionResult.resistance_zones.join(", ")}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:text-sm dark:text-zinc-400">
                  Pola &amp; Pembacaan Visual
                </h3>
                <ul className="mt-1.5 space-y-1.5">
                  {visionResult.detected_patterns.map((pattern, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm text-slate-700 dark:text-zinc-300"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span>{pattern}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-sm leading-relaxed text-slate-700 sm:text-base dark:text-zinc-200">
                {visionResult.summary}
              </p>

              <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-3.5 dark:border-amber-500/20 dark:bg-amber-950/20">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 sm:text-sm dark:text-amber-300">
                  Skenario Jangka Pendek
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-zinc-200">
                  {visionResult.short_term_outlook}
                </p>
              </div>

              {visionResult.trade_setup && (
                <TradeSetupSection
                  setup={visionResult.trade_setup}
                  timeframeLabel="Chart Scan"
                />
              )}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 border-t border-slate-100 pt-3.5 text-xs leading-relaxed text-slate-500 sm:text-sm dark:border-zinc-800 dark:text-zinc-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" />
          <span>
            {visionResult?.disclaimer ??
              "Analisis ini dihasilkan oleh AI sebagai alat bantu riset, bukan saran finansial."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-zinc-50">
              Analisis Pasar AI
            </h2>
            {meta.model && (
              <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                {meta.model}
              </span>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Mode analisis AI"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 text-xs font-medium sm:text-sm dark:border-zinc-800 dark:bg-zinc-950"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "AUTO"}
            onClick={() => setActiveTab("AUTO")}
            className={`rounded-lg px-3 py-1.5 transition ${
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
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              activeTab === "VISION"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Scan Chart
          </button>
        </div>
      </div>

      {activeTab === "AUTO" ? renderAutoTab() : renderVisionTab()}
    </section>
  );
}
