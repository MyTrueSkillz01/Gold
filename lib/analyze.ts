import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { getMarketData, type MarketData } from "@/lib/market";
import { getNewsData, type NewsData } from "@/lib/news";
import type {
  ComputedTradeSetup,
  SetupBias,
  TechnicalIndicators,
} from "@/lib/technicals";

export type AnalysisTimeframe = "5m" | "1d";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
export const ANALYZE_M5_CACHE_TTL_MS = 2 * 60 * 1000; // 2 menit untuk M5 intraday
export const ANALYZE_1D_CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit untuk 1D harian
export const MAX_CHART_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const DEFAULT_DISCLAIMER =
  "Analisis ini dihasilkan oleh AI sebagai alat bantu riset, bukan saran finansial.";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export type Sentiment = "Bullish" | "Bearish" | "Netral";
export type Confidence = "Tinggi" | "Sedang" | "Rendah";

export interface TradePlanScenario {
  entry_zone: string;
  stop_loss: string;
  take_profit_1: string;
  take_profit_2: string;
  risk_reward: string;
  confirmation: string;
}

export interface TradeSetupAdvice {
  bias: SetupBias;
  reason: string;
  buy: TradePlanScenario;
  sell: TradePlanScenario;
}

export interface GoldAnalysis {
  sentiment: Sentiment;
  bullish_percent: number;
  sentiment_percent: number;
  confidence: Confidence;
  summary: string;
  key_drivers: string[];
  short_term_outlook: string;
  trade_setup: TradeSetupAdvice;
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
  trade_setup: TradeSetupAdvice;
  disclaimer: string;
}

export interface AnalysisResult {
  analysis: GoldAnalysis;
  timeframe: AnalysisTimeframe;
  updatedAt: string;
  model: string;
  cached: boolean;
  stale: boolean;
  warning?: string;
}

export interface ChartVisionResult {
  analysis: ChartVisionAnalysis;
  updatedAt: string;
  model: string;
}

interface AnalyzeCacheEntry {
  data: AnalysisResult;
  expiresAt: number;
}

const VALID_SENTIMENTS: readonly Sentiment[] = ["Bullish", "Bearish", "Netral"];
const VALID_CONFIDENCES: readonly Confidence[] = ["Tinggi", "Sedang", "Rendah"];
const VALID_SETUP_BIAS: readonly SetupBias[] = [
  "Prioritas Buy",
  "Prioritas Sell",
  "Wait & See",
];

const SYSTEM_INSTRUCTION = [
  "Peran: Anda adalah analis pasar komoditas emas yang objektif, ringkas, dan berbasis data teknikal multi-timeframe serta fundamental.",
  "Aturan:",
  "1. Jangan pernah memberikan jaminan harga pasti atau ajakan beli/jual secara langsung.",
  "2. Fokus pada sentimen pasar, skor probabilitas bullish (bullish_percent 0-100), pemicu utama, indikator teknikal OHLC (VWAP, EMA 9/21/50, RSI 14, ADX 14, ATR 14 & estimasi jarak SL, MACD, Support/Resistance, pola candlestick), korelasi DXY, dan berita ekonomi AS/The Fed.",
  "3. Pastikan nilai bullish_percent konsisten dengan sentiment: Bullish (56-95), Bearish (5-44), Netral (45-55).",
  "4. Jika menganalisis mode M5 Swing, jelaskan konteks sesi intraday (15 menit - beberapa jam ke depan), posisi terhadap VWAP/EMA, apakah ADX menunjukkan pasar sideways (<20) atau trending (>=20), serta catatan volatilitas ATR.",
  "5. Gunakan Bahasa Indonesia yang jelas, natural, dan profesional.",
  "6. Selalu hasilkan output JSON valid sesuai skema yang ditentukan.",
  `7. Untuk field disclaimer, gunakan kalimat: "${DEFAULT_DISCLAIMER}"`,
].join("\n");

const VISION_SYSTEM_INSTRUCTION = [
  "Peran: Anda adalah analis teknikal chart emas (XAU/USD & komoditas) yang objektif dan berbasis aksi harga (price action).",
  "Aturan:",
  "1. Baca gambar screenshot chart candlestick secara teliti: struktur tren, timeframe (jika terlihat), garis VWAP/EMA/indikator, pola chart, serta area support dan resistance visual.",
  "2. Jangan pernah memberikan jaminan harga pasti atau ajakan beli/jual langsung.",
  "3. Pastikan nilai bullish_percent (0-100) konsisten dengan sentiment: Bullish (56-95), Bearish (5-44), Netral (45-55).",
  "4. Gunakan Bahasa Indonesia yang jelas, ringkas, dan profesional.",
  `5. Untuk field disclaimer, gunakan kalimat: "${DEFAULT_DISCLAIMER}"`,
].join("\n");

const ANALYSIS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    sentiment: {
      type: Type.STRING,
      enum: ["Bullish", "Bearish", "Netral"],
      description: "Sentimen pasar emas saat ini.",
    },
    bullish_percent: {
      type: Type.INTEGER,
      description:
        "Skor bias bullish pasar emas 0-100 (misal 72 untuk 72% Bullish / 28% Bearish). Konsisten dengan sentiment.",
    },
    confidence: {
      type: Type.STRING,
      enum: ["Tinggi", "Sedang", "Rendah"],
      description:
        "Tingkat keyakinan analisis berdasarkan kelengkapan dan konsistensi data.",
    },
    summary: {
      type: Type.STRING,
      description:
        "Ringkasan kondisi pasar emas dalam 2-3 kalimat mencakup indikator teknikal utama dan sentimen makro.",
    },
    key_drivers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-4 faktor pemicu utama pasar emas (teknikal & fundamental).",
    },
    short_term_outlook: {
      type: Type.STRING,
      description:
        "Skenario pergerakan harga sesuai timeframe analisis berdasarkan indikator teknikal, level support/resistance, dan berita terbaru.",
    },
    trade_setup_guidance: {
      type: Type.OBJECT,
      description:
        "Rekomendasi prioritas skenario entry Buy dan Sell sebagai simulasi riset teknikal.",
      properties: {
        bias: {
          type: Type.STRING,
          enum: ["Prioritas Buy", "Prioritas Sell", "Wait & See"],
          description:
            "Arah skenario prioritas saat ini. Pilih Wait & See jika ADX < 20 (sideways) atau sinyal saling bertentangan.",
        },
        reason: {
          type: Type.STRING,
          description:
            "Alasan singkat 1-2 kalimat mengapa skenario tersebut diprioritaskan atau mengapa perlu Wait & See.",
        },
        buy_confirmation: {
          type: Type.STRING,
          description:
            "Syarat konfirmasi spesifik (candle/indikator) sebelum mempertimbangkan entry Buy di zona support/pullback.",
        },
        sell_confirmation: {
          type: Type.STRING,
          description:
            "Syarat konfirmasi spesifik (candle/indikator) sebelum mempertimbangkan entry Sell di zona resistance/rally.",
        },
      },
      required: ["bias", "reason", "buy_confirmation", "sell_confirmation"],
    },
    disclaimer: {
      type: Type.STRING,
      description: DEFAULT_DISCLAIMER,
    },
  },
  required: [
    "sentiment",
    "bullish_percent",
    "confidence",
    "summary",
    "key_drivers",
    "short_term_outlook",
    "trade_setup_guidance",
    "disclaimer",
  ],
};

const CHART_VISION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    sentiment: {
      type: Type.STRING,
      enum: ["Bullish", "Bearish", "Netral"],
    },
    bullish_percent: {
      type: Type.INTEGER,
      description: "Skor bias bullish chart 0-100. Konsisten dengan sentiment.",
    },
    confidence: {
      type: Type.STRING,
      enum: ["Tinggi", "Sedang", "Rendah"],
    },
    timeframe_detected: {
      type: Type.STRING,
      description:
        "Timeframe & simbol chart yang terlihat di gambar (atau 'Tidak terlihat jelas').",
    },
    market_structure: {
      type: Type.STRING,
      description:
        "Struktur pasar yang tampak (misal Uptrend, Downtrend, Konsolidasi/Range, Breakout).",
    },
    detected_patterns: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Pola chart, formasi candlestick, atau sinyal indikator yang terlihat pada screenshot.",
    },
    support_zones: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "1-3 area atau level harga support yang teridentifikasi di chart.",
    },
    resistance_zones: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "1-3 area atau level harga resistance yang teridentifikasi di chart.",
    },
    summary: {
      type: Type.STRING,
      description: "Ringkasan kondisi teknikal chart dalam 2-3 kalimat.",
    },
    short_term_outlook: {
      type: Type.STRING,
      description:
        "Skenario pergerakan harga jangka pendek berdasarkan chart beserta level konfirmasi/invalidasi.",
    },
    trade_setup: {
      type: Type.OBJECT,
      description:
        "Simulasi skenario posisi Buy dan Sell berdasarkan zona support/resistance pada gambar chart.",
      properties: {
        bias: {
          type: Type.STRING,
          enum: ["Prioritas Buy", "Prioritas Sell", "Wait & See"],
        },
        reason: {
          type: Type.STRING,
          description: "Alasan singkat prioritas skenario berdasarkan struktur chart.",
        },
        buy: {
          type: Type.OBJECT,
          properties: {
            entry_zone: { type: Type.STRING },
            stop_loss: { type: Type.STRING },
            take_profit_1: { type: Type.STRING },
            take_profit_2: { type: Type.STRING },
            risk_reward: { type: Type.STRING },
            confirmation: { type: Type.STRING },
          },
          required: [
            "entry_zone",
            "stop_loss",
            "take_profit_1",
            "take_profit_2",
            "risk_reward",
            "confirmation",
          ],
        },
        sell: {
          type: Type.OBJECT,
          properties: {
            entry_zone: { type: Type.STRING },
            stop_loss: { type: Type.STRING },
            take_profit_1: { type: Type.STRING },
            take_profit_2: { type: Type.STRING },
            risk_reward: { type: Type.STRING },
            confirmation: { type: Type.STRING },
          },
          required: [
            "entry_zone",
            "stop_loss",
            "take_profit_1",
            "take_profit_2",
            "risk_reward",
            "confirmation",
          ],
        },
      },
      required: ["bias", "reason", "buy", "sell"],
    },
    disclaimer: {
      type: Type.STRING,
      description: DEFAULT_DISCLAIMER,
    },
  },
  required: [
    "sentiment",
    "bullish_percent",
    "confidence",
    "timeframe_detected",
    "market_structure",
    "detected_patterns",
    "support_zones",
    "resistance_zones",
    "summary",
    "short_term_outlook",
    "trade_setup",
    "disclaimer",
  ],
};

const globalForAnalyzeCache = globalThis as typeof globalThis & {
  __goldAnalyzeCacheByTf?: Partial<Record<AnalysisTimeframe, AnalyzeCacheEntry>>;
};

export class MissingGeminiKeyError extends Error {
  constructor() {
    super("GEMINI_API_KEY belum dikonfigurasi pada environment server.");
    this.name = "MissingGeminiKeyError";
  }
}

export class ChartInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChartInputError";
  }
}

function formatTechnicalBlock(
  label: string,
  t: TechnicalIndicators
): string[] {
  return [
    `- Indikator Teknikal ${label}:`,
    ...(t.vwap !== null
      ? [`  * VWAP: $${t.vwap.toFixed(2)} (${t.vwapBias ?? "Netral"})`]
      : []),
    `  * MA7: ${t.ma7 !== null ? `$${t.ma7.toFixed(2)}` : "N/A"} | MA20: ${
      t.ma20 !== null ? `$${t.ma20.toFixed(2)}` : "N/A"
    }`,
    `  * EMA9 / EMA21 / EMA50: ${
      t.ema9 !== null && t.ema21 !== null
        ? `$${t.ema9.toFixed(2)} / $${t.ema21.toFixed(2)} (${t.emaCross})`
        : "N/A"
    } | EMA50: ${t.ema50 !== null ? `$${t.ema50.toFixed(2)}` : "N/A"}`,
    `  * RSI(14): ${t.rsi14 !== null ? `${t.rsi14} (${t.rsiStatus})` : "N/A"}`,
    `  * ADX(14): ${t.adx14 !== null ? `${t.adx14} (${t.adxStatus})` : "N/A"}`,
    `  * MACD(12,26,9): ${
      t.macd
        ? `Line ${t.macd.line}, Signal ${t.macd.signal}, Hist ${t.macd.histogram} (${t.macd.trend})`
        : "N/A"
    }`,
    `  * Bollinger Bands(20,2): ${
      t.bollinger
        ? `Lower $${t.bollinger.lower.toFixed(2)} | Mid $${t.bollinger.middle.toFixed(
            2
          )} | Upper $${t.bollinger.upper.toFixed(2)}`
        : "N/A"
    }`,
    `  * ATR(14): ${
      t.atr14 !== null
        ? `$${t.atr14.toFixed(2)} (Est. jarak SL 1.5x ATR: ±$${
            t.suggestedSlDistanceUSD?.toFixed(2) ?? "N/A"
          })`
        : "N/A"
    } | Pola Candle: ${t.candlestickPattern}`,
    `  * Support Terdekat: ${
      t.supportLevels.length > 0
        ? t.supportLevels.map((lvl) => `$${lvl.toFixed(2)}`).join(", ")
        : "N/A"
    }`,
    `  * Resistance Terdekat: ${
      t.resistanceLevels.length > 0
        ? t.resistanceLevels.map((lvl) => `$${lvl.toFixed(2)}`).join(", ")
        : "N/A"
    }`,
    `  * Referensi Level Entry Terhitung (${t.tradeSetup.bias}):`,
    `    - Buy Zone: $${t.tradeSetup.buy.entryLow.toFixed(2)} - $${t.tradeSetup.buy.entryHigh.toFixed(2)} | SL: $${t.tradeSetup.buy.stopLoss.toFixed(2)} | TP1: $${t.tradeSetup.buy.tp1.toFixed(2)} (${t.tradeSetup.buy.riskRewardTp1}) | TP2: $${t.tradeSetup.buy.tp2.toFixed(2)} (${t.tradeSetup.buy.riskRewardTp2})`,
    `    - Sell Zone: $${t.tradeSetup.sell.entryLow.toFixed(2)} - $${t.tradeSetup.sell.entryHigh.toFixed(2)} | SL: $${t.tradeSetup.sell.stopLoss.toFixed(2)} | TP1: $${t.tradeSetup.sell.tp1.toFixed(2)} (${t.tradeSetup.sell.riskRewardTp1}) | TP2: $${t.tradeSetup.sell.tp2.toFixed(2)} (${t.tradeSetup.sell.riskRewardTp2})`,
  ];
}

function summarizeMarketForPrompt(
  market: MarketData,
  timeframe: AnalysisTimeframe
): string {
  const prices = market.history.map((h) => h.priceUSD);
  const high30d =
    prices.length > 0 ? Math.max(...prices) : market.currentPriceUSD;
  const low30d =
    prices.length > 0 ? Math.min(...prices) : market.currentPriceUSD;
  const firstPrice = prices[0] ?? market.currentPriceUSD;
  const change30dPercent =
    firstPrice > 0
      ? (((market.currentPriceUSD - firstPrice) / firstPrice) * 100).toFixed(2)
      : "0.00";

  const isSpot = market.priceBasis === "spot";
  const priceLabel = isSpot
    ? `- Harga Emas Spot Global (XAU/USD — ${market.priceProvider}): $${market.currentPriceUSD.toFixed(2)}/oz${
        market.futuresPriceUSD
          ? ` (Futures GC=F: $${market.futuresPriceUSD.toFixed(2)}/oz, selisih basis $${
              market.spotBasisUSD?.toFixed(2) ?? "0.00"
            })`
          : ""
      }`
    : `- Harga Emas Global (GC=F): $${market.currentPriceUSD.toFixed(2)}/oz`;

  const lines: string[] = [
    `DATA PASAR & TEKNIKAL EMAS (Mode Timeframe: ${
      timeframe === "5m" ? "M5 INTRADAY SWING" : "1D HARIAN"
    }):`,
    priceLabel,
    `- Penutupan Sebelumnya: $${market.previousCloseUSD.toFixed(2)}/oz`,
    `- Perubahan Harian: ${market.dailyChangeUSD >= 0 ? "+" : ""}$${market.dailyChangeUSD.toFixed(2)} (${
      market.dailyChangePercent >= 0 ? "+" : ""
    }${market.dailyChangePercent.toFixed(2)}%)`,
    `- Kurs USD/IDR (IDR=X): Rp${market.usdToIdr.toLocaleString("en-US")} | Est. IDR/gram: Rp${market.estimatedIdrPerGram.toLocaleString("en-US")}`,
    `- Indeks Dolar AS (DXY): ${
      market.dxy
        ? `${market.dxy.price.toFixed(2)} (${
            market.dxy.changePercent >= 0 ? "+" : ""
          }${market.dxy.changePercent.toFixed(2)}%)`
        : "Tidak tersedia"
    }`,
    `- Rentang 30 Hari (${market.history.length} hari): Low $${low30d.toFixed(
      2
    )} - High $${high30d.toFixed(2)} | Perubahan 30H: ${
      Number(change30dPercent) >= 0 ? "+" : ""
    }${change30dPercent}%`,
  ];

  const m5Label = isSpot ? "M5 Intraday (Spot XAU/USD 5m)" : "M5 Intraday (GC=F 5m)";
  const dailyLabel = isSpot ? "Harian (Spot XAU/USD 1D)" : "Harian (GC=F 1D)";

  if (timeframe === "5m" && market.intradayM5) {
    lines.push(
      `- Sesi M5 (${market.intradayM5.barCount} bar, terakhir ${
        market.intradayM5.lastCandleTime ?? "N/A"
      }): Session Low $${
        market.intradayM5.sessionLow?.toFixed(2) ?? "N/A"
      } - Session High $${market.intradayM5.sessionHigh?.toFixed(2) ?? "N/A"}`
    );
    lines.push(
      ...formatTechnicalBlock(m5Label, market.intradayM5.technicals)
    );
    lines.push(
      `- Konteks Bias Harian (1D): MA7 $${
        market.technicals.ma7?.toFixed(2) ?? "N/A"
      } | EMA50 $${market.technicals.ema50?.toFixed(2) ?? "N/A"} | RSI(14) 1D: ${
        market.technicals.rsi14 ?? "N/A"
      } | ADX(14) 1D: ${market.technicals.adx14 ?? "N/A"} (${
        market.technicals.adxStatus
      })`
    );
  } else {
    lines.push(...formatTechnicalBlock(dailyLabel, market.technicals));
    if (market.intradayM5) {
      lines.push(
        `- Konteks Intraday M5: VWAP $${
          market.intradayM5.technicals.vwap?.toFixed(2) ?? "N/A"
        } (${market.intradayM5.technicals.vwapBias ?? "N/A"}) | RSI M5: ${
          market.intradayM5.technicals.rsi14 ?? "N/A"
        } | ADX M5: ${market.intradayM5.technicals.adx14 ?? "N/A"}`
      );
    }
  }

  return lines.join("\n");
}

function summarizeNewsForPrompt(news: NewsData): string {
  const headlines = news.items
    .slice(0, 10)
    .map(
      (item, index) =>
        `  ${index + 1}. [${item.pubDate.slice(0, 16).replace("T", " ")} UTC | ${item.source}] ${item.title}`
    )
    .join("\n");

  return [
    "BERITA PASAR EMAS GLOBAL, THE FED & EKONOMI AS TERBARU:",
    headlines,
  ].join("\n");
}

function buildAnalysisPrompt(
  market: MarketData | null,
  news: NewsData | null,
  timeframe: AnalysisTimeframe
): string {
  const sections: string[] = [
    `Tanggal & Waktu Analisis (UTC): ${new Date().toISOString()}`,
    `Mode Timeframe Diminta: ${
      timeframe === "5m"
        ? "M5 Intraday Swing (horizon 15 menit - beberapa jam ke depan)"
        : "1D Harian (horizon 1-7 hari ke depan)"
    }`,
  ];

  if (market) {
    sections.push(summarizeMarketForPrompt(market, timeframe));
  } else {
    sections.push(
      "DATA PASAR EMAS: Tidak tersedia (gagal dimuat dari Yahoo Finance). Sesuaikan confidence analisis menjadi lebih konservatif."
    );
  }

  if (news && news.items.length > 0) {
    sections.push(summarizeNewsForPrompt(news));
  } else {
    sections.push(
      "BERITA EKONOMI & EMAS TERBARU: Tidak tersedia (gagal dimuat dari RSS feed). Sesuaikan confidence analisis berdasarkan data harga yang tersedia saja."
    );
  }

  sections.push(
    timeframe === "5m"
      ? "Instruksi: Analisis setup SWING INTRADAY 5 MENIT (M5) saat ini berdasarkan posisi harga terhadap VWAP, EMA 9/21/50, ADX (sideways vs trending), RSI, ATR (jarak SL 1.5x ATR), Support/Resistance M5, korelasi DXY, dan berita The Fed. Jelaskan area pullback atau konfirmasi breakout jangka pendek di short_term_outlook."
      : "Instruksi: Analisis kondisi pasar emas HARIAN (1D) saat ini berdasarkan data teknikal OHLC (MA, EMA, RSI, ADX, MACD, ATR, Support/Resistance, pola candle), korelasi DXY, dan berita The Fed/ekonomi AS untuk prospek 1-7 hari."
  );

  return sections.join("\n\n");
}

function stripMarkdownCodeFence(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function normalizeSentiment(value: unknown): Sentiment {
  if (typeof value === "string") {
    const matched = VALID_SENTIMENTS.find(
      (item) => item.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched) return matched;
  }
  throw new Error("Field 'sentiment' tidak valid pada respons Gemini.");
}

function normalizeConfidence(value: unknown): Confidence {
  if (typeof value === "string") {
    const matched = VALID_CONFIDENCES.find(
      (item) => item.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched) return matched;
  }
  throw new Error("Field 'confidence' tidak valid pada respons Gemini.");
}

function normalizeSentimentPercentages(
  sentiment: Sentiment,
  rawBullishPercent: unknown
): { bullish_percent: number; sentiment_percent: number } {
  const parsed =
    typeof rawBullishPercent === "number"
      ? rawBullishPercent
      : Number(rawBullishPercent);
  let bullish = Number.isFinite(parsed)
    ? Math.round(Math.min(100, Math.max(0, parsed)))
    : sentiment === "Bullish"
      ? 70
      : sentiment === "Bearish"
        ? 30
        : 50;

  if (sentiment === "Bullish" && bullish < 55) {
    bullish = 60;
  } else if (sentiment === "Bearish" && bullish > 45) {
    bullish = 40;
  } else if (sentiment === "Netral" && (bullish < 45 || bullish > 55)) {
    bullish = 50;
  }

  const sentimentPercent =
    sentiment === "Bearish" ? 100 - bullish : bullish;

  return {
    bullish_percent: bullish,
    sentiment_percent: sentimentPercent,
  };
}

function normalizeStringArray(
  value: unknown,
  fallback: string[] = []
): string[] {
  if (!Array.isArray(value)) return fallback;
  const cleaned = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return cleaned.length > 0 ? cleaned : fallback;
}

function parseJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = stripMarkdownCodeFence(rawText);
  if (!cleaned) {
    throw new Error("Gemini mengembalikan respons kosong.");
  }

  const parsed: unknown = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Format JSON dari Gemini bukan objek yang valid.");
  }
  return parsed as Record<string, unknown>;
}

function normalizeSetupBias(
  value: unknown,
  fallback: SetupBias = "Wait & See"
): SetupBias {
  if (typeof value === "string") {
    const matched = VALID_SETUP_BIAS.find(
      (item) => item.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched) return matched;
  }
  return fallback;
}

function buildTradeSetupFromComputed(
  computed: ComputedTradeSetup | null,
  guidanceRaw: unknown,
  sentiment: Sentiment
): TradeSetupAdvice {
  const guidance =
    guidanceRaw && typeof guidanceRaw === "object" && !Array.isArray(guidanceRaw)
      ? (guidanceRaw as Record<string, unknown>)
      : {};

  const defaultBias: SetupBias =
    computed?.bias ??
    (sentiment === "Bullish"
      ? "Prioritas Buy"
      : sentiment === "Bearish"
        ? "Prioritas Sell"
        : "Wait & See");
  const bias = normalizeSetupBias(guidance.bias, defaultBias);

  const reason =
    typeof guidance.reason === "string" && guidance.reason.trim()
      ? guidance.reason.trim()
      : bias === "Prioritas Buy"
        ? "Struktur tren dan momentum jangka pendek mendukung peluang buy saat pullback."
        : bias === "Prioritas Sell"
          ? "Tekanan jual dan posisi harga di bawah rata-rata dinamis mendukung peluang sell saat rally."
          : "Sinyal indikator belum seragam atau pasar sedang sideways; tunggu konfirmasi breakout/pantulan.";

  const buyConfirmation =
    typeof guidance.buy_confirmation === "string" &&
    guidance.buy_confirmation.trim()
      ? guidance.buy_confirmation.trim()
      : computed?.buy.defaultConfirmation ??
        "Tunggu candle konfirmasi bullish di area support dengan volume stabil.";

  const sellConfirmation =
    typeof guidance.sell_confirmation === "string" &&
    guidance.sell_confirmation.trim()
      ? guidance.sell_confirmation.trim()
      : computed?.sell.defaultConfirmation ??
        "Tunggu penolakan bearish di area resistance sebelum masuk posisi sell.";

  if (!computed) {
    const fallbackScenario: TradePlanScenario = {
      entry_zone: "Menunggu data harga",
      stop_loss: "N/A",
      take_profit_1: "N/A",
      take_profit_2: "N/A",
      risk_reward: "1 : 1.5",
      confirmation: buyConfirmation,
    };
    return {
      bias: "Wait & See",
      reason,
      buy: fallbackScenario,
      sell: { ...fallbackScenario, confirmation: sellConfirmation },
    };
  }

  return {
    bias,
    reason,
    buy: {
      entry_zone: `$${computed.buy.entryLow.toFixed(2)} – $${computed.buy.entryHigh.toFixed(2)}`,
      stop_loss: `$${computed.buy.stopLoss.toFixed(2)}`,
      take_profit_1: `$${computed.buy.tp1.toFixed(2)}`,
      take_profit_2: `$${computed.buy.tp2.toFixed(2)}`,
      risk_reward: `${computed.buy.riskRewardTp1} / ${computed.buy.riskRewardTp2}`,
      confirmation: buyConfirmation,
    },
    sell: {
      entry_zone: `$${computed.sell.entryLow.toFixed(2)} – $${computed.sell.entryHigh.toFixed(2)}`,
      stop_loss: `$${computed.sell.stopLoss.toFixed(2)}`,
      take_profit_1: `$${computed.sell.tp1.toFixed(2)}`,
      take_profit_2: `$${computed.sell.tp2.toFixed(2)}`,
      risk_reward: `${computed.sell.riskRewardTp1} / ${computed.sell.riskRewardTp2}`,
      confirmation: sellConfirmation,
    },
  };
}

function normalizeVisionSideScenario(
  raw: unknown,
  fallbackConfirm: string
): TradePlanScenario {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const str = (key: string, fb: string) =>
    typeof obj[key] === "string" && (obj[key] as string).trim()
      ? (obj[key] as string).trim()
      : fb;

  return {
    entry_zone: str("entry_zone", "Area S/R terdekat"),
    stop_loss: str("stop_loss", "Di luar area invalidasi"),
    take_profit_1: str("take_profit_1", "Target struktur terdekat"),
    take_profit_2: str("take_profit_2", "Target struktur lanjutan"),
    risk_reward: str("risk_reward", "1 : 1.5 / 1 : 2.5"),
    confirmation: str("confirmation", fallbackConfirm),
  };
}

function parseAndValidateAnalysis(
  rawText: string,
  computedSetup: ComputedTradeSetup | null
): GoldAnalysis {
  const obj = parseJsonObject(rawText);
  const sentiment = normalizeSentiment(obj.sentiment);
  const confidence = normalizeConfidence(obj.confidence);
  const { bullish_percent, sentiment_percent } = normalizeSentimentPercentages(
    sentiment,
    obj.bullish_percent
  );

  const summary = typeof obj.summary === "string" ? obj.summary.trim() : "";
  if (!summary) {
    throw new Error("Field 'summary' kosong pada respons Gemini.");
  }

  const keyDrivers = normalizeStringArray(obj.key_drivers);
  if (keyDrivers.length === 0) {
    throw new Error("Field 'key_drivers' harus berisi minimal 1 item.");
  }

  const shortTermOutlook =
    typeof obj.short_term_outlook === "string"
      ? obj.short_term_outlook.trim()
      : "";
  if (!shortTermOutlook) {
    throw new Error("Field 'short_term_outlook' kosong pada respons Gemini.");
  }

  const tradeSetup = buildTradeSetupFromComputed(
    computedSetup,
    obj.trade_setup_guidance,
    sentiment
  );

  const disclaimer =
    typeof obj.disclaimer === "string" && obj.disclaimer.trim()
      ? obj.disclaimer.trim()
      : DEFAULT_DISCLAIMER;

  return {
    sentiment,
    bullish_percent,
    sentiment_percent,
    confidence,
    summary,
    key_drivers: keyDrivers,
    short_term_outlook: shortTermOutlook,
    trade_setup: tradeSetup,
    disclaimer,
  };
}

function parseAndValidateChartVision(rawText: string): ChartVisionAnalysis {
  const obj = parseJsonObject(rawText);
  const sentiment = normalizeSentiment(obj.sentiment);
  const confidence = normalizeConfidence(obj.confidence);
  const { bullish_percent, sentiment_percent } = normalizeSentimentPercentages(
    sentiment,
    obj.bullish_percent
  );

  const timeframeDetected =
    typeof obj.timeframe_detected === "string" && obj.timeframe_detected.trim()
      ? obj.timeframe_detected.trim()
      : "Tidak terlihat jelas";
  const marketStructure =
    typeof obj.market_structure === "string" && obj.market_structure.trim()
      ? obj.market_structure.trim()
      : "Struktur harga netral";

  const detectedPatterns = normalizeStringArray(obj.detected_patterns, [
    "Tidak ada pola dominan yang jelas",
  ]);
  const supportZones = normalizeStringArray(obj.support_zones, [
    "Area support perlu dikonfirmasi ulang",
  ]);
  const resistanceZones = normalizeStringArray(obj.resistance_zones, [
    "Area resistance perlu dikonfirmasi ulang",
  ]);

  const summary = typeof obj.summary === "string" ? obj.summary.trim() : "";
  if (!summary) {
    throw new Error("Field 'summary' kosong pada respons Gemini Vision.");
  }

  const shortTermOutlook =
    typeof obj.short_term_outlook === "string"
      ? obj.short_term_outlook.trim()
      : "";
  if (!shortTermOutlook) {
    throw new Error(
      "Field 'short_term_outlook' kosong pada respons Gemini Vision."
    );
  }

  const rawTradeSetup =
    obj.trade_setup &&
    typeof obj.trade_setup === "object" &&
    !Array.isArray(obj.trade_setup)
      ? (obj.trade_setup as Record<string, unknown>)
      : {};
  const fallbackBias: SetupBias =
    sentiment === "Bullish"
      ? "Prioritas Buy"
      : sentiment === "Bearish"
        ? "Prioritas Sell"
        : "Wait & See";
  const tradeSetup: TradeSetupAdvice = {
    bias: normalizeSetupBias(rawTradeSetup.bias, fallbackBias),
    reason:
      typeof rawTradeSetup.reason === "string" && rawTradeSetup.reason.trim()
        ? rawTradeSetup.reason.trim()
        : "Berdasarkan pembacaan struktur harga dan zona support/resistance pada chart.",
    buy: normalizeVisionSideScenario(
      rawTradeSetup.buy,
      "Tunggu konfirmasi pantulan bullish pada zona support."
    ),
    sell: normalizeVisionSideScenario(
      rawTradeSetup.sell,
      "Tunggu konfirmasi penolakan bearish pada zona resistance."
    ),
  };

  const disclaimer =
    typeof obj.disclaimer === "string" && obj.disclaimer.trim()
      ? obj.disclaimer.trim()
      : DEFAULT_DISCLAIMER;

  return {
    sentiment,
    bullish_percent,
    sentiment_percent,
    confidence,
    timeframe_detected: timeframeDetected,
    market_structure: marketStructure,
    detected_patterns: detectedPatterns,
    support_zones: supportZones,
    resistance_zones: resistanceZones,
    summary,
    short_term_outlook: shortTermOutlook,
    trade_setup: tradeSetup,
    disclaimer,
  };
}

async function generateWithTransientRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  try {
    return await ai.models.generateContent(params);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: unknown }).status)
        : 0;
    const isTransient =
      status === 503 ||
      message.includes("503") ||
      message.includes("UNAVAILABLE");
    if (!isTransient) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return await ai.models.generateContent(params);
  }
}

async function generateFreshAnalysis(options: {
  force?: boolean;
  timeframe: AnalysisTimeframe;
}): Promise<AnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new MissingGeminiKeyError();
  }

  const [marketResult, newsResult] = await Promise.allSettled([
    getMarketData({ force: options.force }),
    getNewsData({ force: options.force }),
  ]);

  const market =
    marketResult.status === "fulfilled" ? marketResult.value : null;
  const news = newsResult.status === "fulfilled" ? newsResult.value : null;

  if (!market && !news) {
    throw new Error(
      "Data pasar dan berita sama-sama gagal dimuat sehingga analisis AI tidak dapat dibuat."
    );
  }

  const warnings: string[] = [];
  if (!market) {
    warnings.push("Data pasar gagal dimuat; analisis hanya berbasis berita.");
  } else {
    if (market.stale) {
      warnings.push("Data pasar menggunakan cache lama.");
    }
    if (options.timeframe === "5m" && !market.intradayM5) {
      warnings.push(
        "Data candle M5 sedang tidak tersedia; analisis memakai indikator harian."
      );
    }
  }
  if (!news) {
    warnings.push("Data berita gagal dimuat; analisis hanya berbasis data harga.");
  } else if (news.stale) {
    warnings.push("Data berita menggunakan cache lama.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildAnalysisPrompt(market, news, options.timeframe);

  const response = await generateWithTransientRetry(ai, {
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      temperature: 0.3,
    },
  });

  const computedSetup: ComputedTradeSetup | null = market
    ? options.timeframe === "5m" && market.intradayM5
      ? market.intradayM5.technicals.tradeSetup
      : market.technicals.tradeSetup
    : null;

  const analysis = parseAndValidateAnalysis(
    response.text ?? "",
    computedSetup
  );

  return {
    analysis,
    timeframe: options.timeframe,
    updatedAt: new Date().toISOString(),
    model: GEMINI_MODEL,
    cached: false,
    stale: false,
    warning: warnings.length > 0 ? warnings.join(" ") : undefined,
  };
}

/**
 * Generates or returns cached AI gold market analysis for 5m intraday swing or 1d daily.
 */
export async function getGoldAnalysis(options?: {
  force?: boolean;
  timeframe?: AnalysisTimeframe;
}): Promise<AnalysisResult> {
  const timeframe: AnalysisTimeframe =
    options?.timeframe === "1d" ? "1d" : "5m";
  const ttlMs =
    timeframe === "5m" ? ANALYZE_M5_CACHE_TTL_MS : ANALYZE_1D_CACHE_TTL_MS;

  const cacheMap = (globalForAnalyzeCache.__goldAnalyzeCacheByTf ??= {});
  const existingCache = cacheMap[timeframe] ?? null;

  if (
    !options?.force &&
    existingCache &&
    Date.now() < existingCache.expiresAt
  ) {
    return {
      ...existingCache.data,
      cached: true,
      stale: false,
    };
  }

  try {
    const freshResult = await generateFreshAnalysis({
      force: options?.force,
      timeframe,
    });
    cacheMap[timeframe] = {
      data: freshResult,
      expiresAt: Date.now() + ttlMs,
    };
    return freshResult;
  } catch (error) {
    if (error instanceof MissingGeminiKeyError) {
      throw error;
    }

    if (existingCache) {
      return {
        ...existingCache.data,
        cached: true,
        stale: true,
        warning:
          "Gagal memperbarui analisis AI terbaru. Menampilkan hasil analisis cache terakhir.",
      };
    }

    throw error;
  }
}

/**
 * Analyzes an uploaded/pasted TradingView chart screenshot via Gemini Vision.
 */
export async function analyzeChartImage(input: {
  imageBase64: string;
  mimeType: string;
  note?: string;
}): Promise<ChartVisionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new MissingGeminiKeyError();
  }

  const mimeType = input.mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new ChartInputError(
      "Format gambar tidak didukung. Gunakan PNG, JPEG, atau WEBP."
    );
  }

  const cleanBase64 = input.imageBase64
    .replace(/^data:[^;]+;base64,/i, "")
    .replace(/\s+/g, "");

  if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    throw new ChartInputError("Data gambar base64 tidak valid.");
  }

  const decodedBytes = Buffer.byteLength(cleanBase64, "base64");
  if (decodedBytes === 0 || decodedBytes > MAX_CHART_IMAGE_BYTES) {
    throw new ChartInputError(
      "Ukuran gambar harus di antara 1 byte hingga maksimal 4 MB."
    );
  }

  const [marketResult, newsResult] = await Promise.allSettled([
    getMarketData({ force: false }),
    getNewsData({ force: false }),
  ]);

  const market =
    marketResult.status === "fulfilled" ? marketResult.value : null;
  const news = newsResult.status === "fulfilled" ? newsResult.value : null;

  const contextLines: string[] = [
    "Analisis screenshot chart trading emas yang dilampirkan.",
  ];
  if (input.note?.trim()) {
    contextLines.push(`Catatan pengguna: ${input.note.trim()}`);
  }
  if (market) {
    const m5Tech = market.intradayM5?.technicals;
    contextLines.push(
      `Konteks pasar saat ini (GC=F): $${market.currentPriceUSD.toFixed(
        2
      )}/oz, VWAP M5: ${
        m5Tech?.vwap ? `$${m5Tech.vwap.toFixed(2)}` : "N/A"
      }, RSI M5: ${m5Tech?.rsi14 ?? "N/A"}, ADX M5: ${
        m5Tech?.adx14 ?? "N/A"
      }, DXY: ${market.dxy ? market.dxy.price.toFixed(2) : "N/A"}.`
    );
  }
  if (news && news.items.length > 0) {
    const topHeadlines = news.items
      .slice(0, 3)
      .map((item) => `- ${item.title} (${item.source})`)
      .join("\n");
    contextLines.push(`Headline makro terbaru:\n${topHeadlines}`);
  }

  contextLines.push(
    "Kembalikan hasil analisis visual chart dalam format JSON Bahasa Indonesia sesuai skema."
  );

  const ai = new GoogleGenAI({ apiKey });
  const response = await generateWithTransientRetry(ai, {
    model: GEMINI_MODEL,
    contents: [
      {
        inlineData: {
          mimeType,
          data: cleanBase64,
        },
      },
      {
        text: contextLines.join("\n\n"),
      },
    ],
    config: {
      systemInstruction: VISION_SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: CHART_VISION_RESPONSE_SCHEMA,
      temperature: 0.25,
    },
  });

  const analysis = parseAndValidateChartVision(response.text ?? "");

  return {
    analysis,
    updatedAt: new Date().toISOString(),
    model: GEMINI_MODEL,
  };
}
