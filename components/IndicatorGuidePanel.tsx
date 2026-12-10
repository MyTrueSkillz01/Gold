"use client";

import { useState } from "react";
import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  DollarSign,
  Gauge,
  Layers,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";

interface IndicatorItem {
  title: string;
  role: string;
  description: string;
  howToRead: string;
  icon: typeof Activity;
  accentClass: string;
}

const INDICATORS: IndicatorItem[] = [
  {
    title: "VWAP (Volume Weighted Average Price)",
    role: "Patokan Nilai Wajar Intraday",
    description:
      "Mengukur rata-rata harga emas hari ini yang dibobot oleh volume transaksi. Banyak dipakai pelaku institusi di timeframe 5 menit.",
    howToRead:
      "Harga di atas VWAP cenderung bias bullish (cari peluang buy on pullback ke VWAP). Di bawah VWAP cenderung bias bearish.",
    icon: Activity,
    accentClass: "text-amber-600 dark:text-amber-400",
  },
  {
    title: "EMA 9, EMA 21 & EMA 50",
    role: "Arah Swing & Filter Tren",
    description:
      "Exponential Moving Average memberi bobot lebih besar pada candle terbaru sehingga lebih cepat merespons perubahan harga M5.",
    howToRead:
      "EMA 9 > EMA 21 menandakan momentum swing naik; EMA 50 menjadi filter tren sesi. Area antara EMA 9 dan 21 sering jadi zona pullback.",
    icon: TrendingUp,
    accentClass: "text-emerald-600 dark:text-emerald-400",
  },
  {
    title: "RSI (14)",
    role: "Momentum & Kejenuhan",
    description:
      "Relative Strength Index mengukur kecepatan dan kekuatan perubahan harga dari 14 candle terakhir pada skala 0–100.",
    howToRead:
      "≥ 70 = Overbought (jenuh beli, rawan koreksi); ≤ 30 = Oversold (jenuh jual, rawan pantulan); 40–60 = Netral/konsolidasi.",
    icon: Gauge,
    accentClass: "text-sky-600 dark:text-sky-400",
  },
  {
    title: "ADX (14)",
    role: "Filter Sideways vs Trending",
    description:
      "Average Directional Index mengukur kekuatan tren (bukan arah naik/turunnya) agar Anda tidak terjebak sinyal palsu di pasar datar.",
    howToRead:
      "< 20 = Sideways (hindari mengejar breakout); 20–24,9 = Mulai Trending; ≥ 25 = Tren Kuat (lebih aman mengikuti arah tren).",
    icon: Compass,
    accentClass: "text-violet-600 dark:text-violet-400",
  },
  {
    title: "ATR (14) & Est. Jarak SL",
    role: "Volatilitas & Manajemen Risiko",
    description:
      "Average True Range menghitung rata-rata rentang gerak per candle (dalam USD/oz). Volatilitas M5 sesi AS jauh lebih lebar daripada sesi Asia.",
    howToRead:
      "Estimasi jarak Stop Loss wajar adalah sekitar 1,5× ATR agar posisi tidak mudah tersapu spike wajar sebelum arah harga berlanjut.",
    icon: ShieldAlert,
    accentClass: "text-rose-600 dark:text-rose-400",
  },
  {
    title: "MACD (12, 26, 9)",
    role: "Konfirmasi Momentum",
    description:
      "Menampilkan selisih EMA cepat dan lambat melalui histogram untuk mendeteksi penguatan atau pelemahan dorongan harga.",
    howToRead:
      "Histogram positif (> 0) menandakan dorongan bullish menguat; histogram negatif (< 0) menandakan tekanan jual mendominasi.",
    icon: Activity,
    accentClass: "text-cyan-600 dark:text-cyan-400",
  },
  {
    title: "Support, Resistance & Bollinger Bands",
    role: "Area Pantulan & Batas Volatilitas",
    description:
      "Level Support/Resistance dihitung dari Pivot & Swing High/Low terbaru; Bollinger Bands (20,2) memetakan batas atas dan bawah volatilitas.",
    howToRead:
      "Harga dekat Support atau Lower Band berpotensi memantul; dekat Resistance atau Upper Band rawan tertahan atau profit taking.",
    icon: Layers,
    accentClass: "text-indigo-600 dark:text-indigo-400",
  },
  {
    title: "DXY (US Dollar Index)",
    role: "Korelasi Makro Dolar AS",
    description:
      "Mengukur kekuatan Dolar AS terhadap mata uang utama dunia. Emas global (XAU/USD) umumnya bergerak berlawanan arah dengan DXY.",
    howToRead:
      "DXY menguat tajam sering menekan XAU/USD; DXY melemah cenderung memberi tenaga tambahan bagi kenaikan harga emas.",
    icon: DollarSign,
    accentClass: "text-emerald-600 dark:text-emerald-400",
  },
];

export function IndicatorGuidePanel() {
  const [expanded, setExpanded] = useState<boolean>(true);

  return (
    <section
      id="panduan-indikator"
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/90"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-zinc-50">
              Panduan &amp; Penjelasan Indikator (Swing M5 &amp; Harian)
            </h2>
            <p className="text-xs text-slate-500 sm:text-sm dark:text-zinc-400">
              Cara membaca setiap indikator teknikal dan makro yang digunakan di
              dashboard ini
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-amber-400 sm:text-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        >
          {expanded ? (
            <>
              <span>Tutup Panduan</span>
              <ChevronUp className="h-4 w-4" />
            </>
          ) : (
            <>
              <span>Lihat Penjelasan</span>
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {INDICATORS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Icon className={`h-4 w-4 shrink-0 ${item.accentClass}`} />
                      <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                        {item.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs font-medium text-amber-700 sm:text-sm dark:text-amber-300">
                      {item.role}
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-3.5 rounded-lg border border-slate-200/70 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-700 sm:text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      Cara baca:{" "}
                    </span>
                    {item.howToRead}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-4 sm:p-5 text-sm leading-relaxed text-slate-700 dark:border-amber-500/20 dark:bg-amber-950/20 dark:text-zinc-300">
            <p className="font-semibold text-amber-900 dark:text-amber-300">
              Alur Cepat Membaca Setup Swing 5 Menit (M5):
            </p>
            <ol className="mt-2 list-inside list-decimal space-y-1.5">
              <li>
                <strong>Cek Arah &amp; Makro:</strong> Pastikan posisi harga
                terhadap <strong>VWAP</strong> &amp; <strong>EMA 50</strong>{" "}
                searah dengan pergerakan <strong>DXY</strong> (DXY turun =
                mendukung emas naik).
              </li>
              <li>
                <strong>Filter Pasar dengan ADX (14):</strong> Jika{" "}
                <strong>ADX &lt; 20</strong> (Sideways), hindari mengejar harga
                di tengah rentang; tunggu pantulan di{" "}
                <strong>Support/Resistance</strong>. Jika{" "}
                <strong>ADX ≥ 20</strong>, tunggu harga <em>pullback</em> ke{" "}
                <strong>EMA 9/21</strong> atau <strong>VWAP</strong>.
              </li>
              <li>
                <strong>Konfirmasi &amp; Risiko:</strong> Pastikan{" "}
                <strong>RSI</strong> belum jenuh ekstrem berlawanan arah dan
                gunakan <strong>1,5× ATR M5</strong> sebagai acuan jarak risiko
                yang proporsional (bukan saran finansial).
              </li>
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
