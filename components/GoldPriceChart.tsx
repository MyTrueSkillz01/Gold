"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  LineChart as LineChartIcon,
  RefreshCw,
} from "lucide-react";
import type { MarketData } from "@/types/dashboard";
import {
  formatChartDate,
  formatIDR,
  formatSignedPercent,
  formatUSD,
} from "@/lib/format";
import {
  TradingViewChart,
  type TradingViewGoldSymbol,
} from "@/components/TradingViewChart";

type ChartTab = "LIVE" | "HISTORY_30D";
type CurrencyMode = "USD" | "IDR";

interface GoldPriceChartProps {
  data: MarketData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

interface ChartPoint {
  date: string;
  label: string;
  price: number;
  ma7: number | null;
}

interface TooltipPayloadEntry {
  dataKey?: string;
  value?: number | null;
  payload?: ChartPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  mode: CurrencyMode;
}

const emptySubscribe = () => () => {};

function CustomChartTooltip({ active, payload, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload;
  if (!point) return null;

  const formatValue = mode === "USD" ? formatUSD : formatIDR;
  const unitLabel = mode === "USD" ? "/ oz" : "/ gram";

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-4 py-3 text-sm shadow-lg backdrop-blur-xs dark:border-zinc-700 dark:bg-zinc-900/95">
      <p className="font-semibold text-slate-900 dark:text-zinc-100">
        {point.label} ({point.date})
      </p>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Harga Penutupan
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
            {formatValue(point.price)} {unitLabel}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            MA 7 Hari
          </span>
          <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
            {point.ma7 !== null ? `${formatValue(point.ma7)} ${unitLabel}` : "N/A"}
          </span>
        </div>
      </div>
    </div>
  );
}

function HistoryChartSkeleton() {
  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="h-9 w-72 animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800/70" />
        <div className="h-8 w-40 animate-pulse rounded-xl bg-slate-200 dark:bg-zinc-800" />
      </div>
      <div className="h-[300px] w-full animate-pulse rounded-xl bg-slate-100 sm:h-[340px] dark:bg-zinc-800/60" />
    </div>
  );
}

function computeYAxisDomain(points: ChartPoint[]): [number, number] {
  const values: number[] = [];
  for (const p of points) {
    values.push(p.price);
    if (p.ma7 !== null) values.push(p.ma7);
  }
  if (values.length === 0) return [0, 100];

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const spread = maxVal - minVal;
  const padding = spread > 0 ? spread * 0.12 : minVal * 0.03;

  return [
    Math.max(0, Math.floor((minVal - padding) * 100) / 100),
    Math.ceil((maxVal + padding) * 100) / 100,
  ];
}

export function GoldPriceChart({
  data,
  loading,
  error,
  onRetry,
}: GoldPriceChartProps) {
  const [activeTab, setActiveTab] = useState<ChartTab>("LIVE");
  const [tvSymbol, setTvSymbol] =
    useState<TradingViewGoldSymbol>("OANDA:XAUUSD");
  const [mode, setMode] = useState<CurrencyMode>("USD");
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  function renderHistoryBody() {
    if (loading && !data) {
      return <HistoryChartSkeleton />;
    }

    if (error && !data) {
      return (
        <div className="my-12 flex flex-col items-center justify-center text-center">
          <AlertTriangle className="h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang Grafik
          </button>
        </div>
      );
    }

    if (!data || data.history.length === 0) {
      return (
        <div className="my-12 flex flex-col items-center justify-center text-center">
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            Data historis 30 hari belum tersedia.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      );
    }

    const chartData: ChartPoint[] = data.history.map((item) => ({
      date: item.date,
      label: formatChartDate(item.date),
      price: mode === "USD" ? item.priceUSD : item.estimatedIdrPerGram,
      ma7: mode === "USD" ? item.ma7 : item.ma7IdrPerGram,
    }));

    const prices = chartData.map((p) => p.price);
    const low30d = Math.min(...prices);
    const high30d = Math.max(...prices);
    const firstPrice = prices[0] ?? 0;
    const lastPrice = prices[prices.length - 1] ?? 0;
    const change30dPercent =
      firstPrice > 0 ? ((lastPrice - firstPrice) / firstPrice) * 100 : 0;

    const yDomain = computeYAxisDomain(chartData);
    const formatMetric = mode === "USD" ? formatUSD : formatIDR;

    return (
      <div className="flex flex-1 flex-col">
        {error && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Gagal memperbarui grafik: {error}</span>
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

        {/* Sub-kontrol & Ringkasan 30 hari */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-zinc-950/70">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="text-slate-500 dark:text-zinc-400">
              Low 30H:{" "}
              <strong className="font-semibold text-slate-800 dark:text-zinc-200">
                {formatMetric(low30d)}
              </strong>
            </span>
            <span className="text-slate-500 dark:text-zinc-400">
              High 30H:{" "}
              <strong className="font-semibold text-slate-800 dark:text-zinc-200">
                {formatMetric(high30d)}
              </strong>
            </span>
            <span className="text-slate-500 dark:text-zinc-400">
              Tren 30H:{" "}
              <strong
                className={`font-semibold ${
                  change30dPercent >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {formatSignedPercent(change30dPercent)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Harga
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                <span className="h-0.5 w-4 rounded-full bg-sky-500" />
                MA7
              </span>
            </div>

            <div
              role="group"
              aria-label="Pilih mata uang grafik 30 hari"
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium sm:text-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <button
                type="button"
                onClick={() => setMode("USD")}
                className={`rounded-md px-3 py-1 transition ${
                  mode === "USD"
                    ? "bg-amber-500/15 text-amber-700 dark:bg-zinc-800 dark:text-amber-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                USD / oz
              </button>
              <button
                type="button"
                onClick={() => setMode("IDR")}
                className={`rounded-md px-3 py-1 transition ${
                  mode === "IDR"
                    ? "bg-amber-500/15 text-amber-700 dark:bg-zinc-800 dark:text-amber-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                IDR / gram
              </button>
            </div>
          </div>
        </div>

        <div className="relative mt-4 min-h-[380px] w-full min-w-0 flex-1 lg:min-h-[540px]">
          <div className="absolute inset-0">
            {isClient ? (
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                minHeight={0}
              >
                <ComposedChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="goldAreaGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="currentColor"
                    className="text-slate-200/80 dark:text-zinc-800"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: "currentColor" }}
                    className="text-slate-500 dark:text-zinc-400"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    domain={yDomain}
                    width={mode === "USD" ? 68 : 88}
                    tick={{ fontSize: 12, fill: "currentColor" }}
                    className="text-slate-500 dark:text-zinc-400"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val: number) =>
                      mode === "USD"
                        ? `$${val.toLocaleString("en-US", {
                            maximumFractionDigits: 0,
                          })}`
                        : `Rp${Math.round(val / 1000).toLocaleString("id-ID")}rb`
                    }
                  />
                  <Tooltip
                    content={<CustomChartTooltip mode={mode} />}
                    cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#f59e0b"
                    strokeWidth={2.2}
                    fill="url(#goldAreaGradient)"
                    activeDot={{
                      r: 5,
                      fill: "#f59e0b",
                      stroke: "#ffffff",
                      strokeWidth: 2,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ma7"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    dot={false}
                    connectNulls
                    activeDot={{ r: 4, fill: "#0ea5e9" }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800/50" />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/90">
      {/* Header + Tab Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {activeTab === "LIVE" ? (
              <Activity className="h-5 w-5 text-emerald-500" />
            ) : (
              <LineChartIcon className="h-5 w-5 text-amber-500" />
            )}
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-zinc-50">
              {activeTab === "LIVE"
                ? "Live Chart Emas (TradingView)"
                : "Tren Harga 30 Hari & MA7"}
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            {activeTab === "LIVE"
              ? tvSymbol === "OANDA:XAUUSD"
                ? "XAU/USD Spot Real-Time (5m • VWAP, EMA, RSI • aktif 24/5 Senin–Jumat, WIB)"
                : "PAXG/USDT Emas Tokenisasi Real-Time (5m • VWAP, EMA, RSI • aktif 24/7, WIB)"
              : data
                ? `${data.history.length} hari perdagangan terakhir • ${
                    mode === "USD"
                      ? data.priceBasis === "futures"
                        ? "XAU / Gold Futures (USD per troy oz)"
                        : "XAU/USD Spot (USD per troy oz)"
                      : "Estimasi Spot Global dalam IDR per gram"
                  }`
                : "Histori harga penutupan harian & Moving Average 7 hari"}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Mode tampilan grafik"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 text-xs font-medium sm:text-sm dark:border-zinc-800 dark:bg-zinc-950"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "LIVE"}
            onClick={() => setActiveTab("LIVE")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
              activeTab === "LIVE"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Live Chart
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "HISTORY_30D"}
            onClick={() => setActiveTab("HISTORY_30D")}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              activeTab === "HISTORY_30D"
                ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            Tren 30H &amp; MA7
          </button>
        </div>
      </div>

      <div
        className={
          activeTab === "LIVE" ? "mt-4 flex flex-1 flex-col" : "hidden"
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Pilih simbol TradingView"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-medium sm:text-sm dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              type="button"
              onClick={() => setTvSymbol("OANDA:XAUUSD")}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                tvSymbol === "OANDA:XAUUSD"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              XAU/USD (24/5)
            </button>
            <button
              type="button"
              onClick={() => setTvSymbol("BINANCE:PAXGUSDT")}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                tvSymbol === "BINANCE:PAXGUSDT"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-amber-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              PAXG/USDT (24/7)
            </button>
          </div>
        </div>

        <TradingViewChart symbol={tvSymbol} />

        <p className="mt-3 text-xs leading-relaxed text-slate-500 sm:text-sm dark:text-zinc-400">
          Chart live oleh TradingView (WIB). XAU/USD aktif 24/5
          (Senin–Jumat), PAXG/USDT mengikuti harga emas fisik dan aktif 24/7
          termasuk akhir pekan.
        </p>
      </div>

      {activeTab === "HISTORY_30D" && renderHistoryBody()}
    </section>
  );
}
