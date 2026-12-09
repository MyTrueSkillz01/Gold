import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { getMarketData, type MarketData } from "@/lib/market";
import { getNewsData, type NewsData } from "@/lib/news";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
export const ANALYZE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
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

export interface GoldAnalysis {
  sentiment: Sentiment;
  bullish_percent: number;
  sentiment_percent: number;
  confidence: Confidence;
  summary: string;
  key_drivers: string[];
  short_term_outlook: string;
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
  disclaimer: string;
}

export interface AnalysisResult {
  analysis: GoldAnalysis;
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

const SYSTEM_INSTRUCTION = [
  "Peran: Anda adalah analis pasar komoditas emas yang objektif, ringkas, dan berbasis data teknikal serta fundamental.",
  "Aturan:",
  "1. Jangan pernah memberikan jaminan harga pasti atau ajakan beli/jual secara langsung.",
  "2. Fokus pada sentimen pasar, skor probabilitas bullish (bullish_percent 0-100), pemicu utama, indikator teknikal OHLC (MA7, MA20, EMA 9/21, RSI14, MACD, Bollinger Bands, Support/Resistance, pola candlestick), dan berita ekonomi AS/The Fed.",
  "3. Pastikan nilai bullish_percent konsisten dengan sentiment: Bullish (56-95), Bearish (5-44), Netral (45-55).",
  "4. Gunakan Bahasa Indonesia yang jelas, natural, dan profesional.",
  "5. Selalu hasilkan output JSON valid sesuai skema yang ditentukan.",
  `6. Untuk field disclaimer, gunakan kalimat: "${DEFAULT_DISCLAIMER}"`,
].join("\n");

const VISION_SYSTEM_INSTRUCTION = [
  "Peran: Anda adalah analis teknikal chart emas (XAU/USD & komoditas) yang objektif dan berbasis aksi harga (price action).",
  "Aturan:",
  "1. Baca gambar screenshot chart candlestick secara teliti: struktur tren, timeframe (jika terlihat), garis moving average/indikator, pola chart, serta area support dan resistance visual.",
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
      description: "Sentimen pasar emas jangka pendek saat ini.",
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
        "Ringkasan kondisi pasar emas hari ini dalam 2-3 kalimat mencakup indikator teknikal dan sentimen makro.",
    },
    key_drivers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-4 faktor pemicu utama pasar emas (teknikal & fundamental).",
    },
    short_term_outlook: {
      type: Type.STRING,
      description:
        "Analisis arah tren jangka pendek (1-7 hari) berdasarkan indikator OHLC, level support/resistance, dan berita terbaru.",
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
    "disclaimer",
  ],
};

const globalForAnalyzeCache = globalThis as typeof globalThis & {
  __goldAnalyzeCache?: AnalyzeCacheEntry | null;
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

function summarizeMarketForPrompt(market: MarketData): string {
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

  const ma7DiffPercent =
    market.latestMa7USD && market.latestMa7USD > 0
      ? (
          ((market.currentPriceUSD - market.latestMa7USD) /
            market.latestMa7USD) *
          100
        ).toFixed(2)
      : null;

  const t = market.technicals;
  const technicalLines = [
    `- Indikator Teknikal OHLC (GC=F Harian):`,
    `  * MA7: ${t.ma7 !== null ? `$${t.ma7.toFixed(2)}` : "N/A"} | MA20: ${
      t.ma20 !== null ? `$${t.ma20.toFixed(2)}` : "N/A"
    }`,
    `  * EMA9 / EMA21: ${
      t.ema9 !== null && t.ema21 !== null
        ? `$${t.ema9.toFixed(2)} / $${t.ema21.toFixed(2)} (${t.emaCross})`
        : "N/A"
    }`,
    `  * RSI(14): ${t.rsi14 !== null ? `${t.rsi14} (${t.rsiStatus})` : "N/A"}`,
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
    `  * ATR(14): ${t.atr14 !== null ? `$${t.atr14.toFixed(2)}` : "N/A"} | Pola Candle Terakhir: ${
      t.candlestickPattern
    }`,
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
  ].join("\n");

  const recentRows = market.history
    .slice(-7)
    .map(
      (point) =>
        `  - ${point.date}: $${point.priceUSD.toFixed(2)} | MA7: ${
          point.ma7 !== null ? `$${point.ma7.toFixed(2)}` : "N/A"
        } | Est. IDR/g: Rp${point.estimatedIdrPerGram.toLocaleString("en-US")}`
    )
    .join("\n");

  return [
    "DATA PASAR & TEKNIKAL CHART EMAS (Yahoo Finance OHLC):",
    `- Harga Emas Global (GC=F): $${market.currentPriceUSD.toFixed(2)}/oz`,
    `- Penutupan Sebelumnya: $${market.previousCloseUSD.toFixed(2)}/oz`,
    `- Perubahan Harian: ${market.dailyChangeUSD >= 0 ? "+" : ""}$${market.dailyChangeUSD.toFixed(2)} (${
      market.dailyChangePercent >= 0 ? "+" : ""
    }${market.dailyChangePercent.toFixed(2)}%)`,
    `- Kurs USD/IDR (IDR=X): Rp${market.usdToIdr.toLocaleString("en-US")}`,
    `- Estimasi Harga Spot Global dalam IDR: Rp${market.estimatedIdrPerGram.toLocaleString("en-US")}/gram`,
    `- MA7 Terakhir: ${
      market.latestMa7USD !== null
        ? `$${market.latestMa7USD.toFixed(2)}/oz`
        : "N/A"
    }${
      ma7DiffPercent !== null
        ? ` (posisi harga saat ini ${Number(ma7DiffPercent) >= 0 ? "+" : ""}${ma7DiffPercent}% terhadap MA7)`
        : ""
    }`,
    `- Rentang 30 Hari (${market.history.length} hari perdagangan): Low $${low30d.toFixed(
      2
    )} - High $${high30d.toFixed(2)} | Perubahan 30H: ${
      Number(change30dPercent) >= 0 ? "+" : ""
    }${change30dPercent}%`,
    technicalLines,
    "- Pergerakan 7 Hari Terakhir:",
    recentRows,
  ].join("\n");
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
  news: NewsData | null
): string {
  const sections: string[] = [
    `Tanggal & Waktu Analisis (UTC): ${new Date().toISOString()}`,
  ];

  if (market) {
    sections.push(summarizeMarketForPrompt(market));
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
    "Instruksi: Analisis kondisi pasar emas saat ini berdasarkan data teknikal chart OHLC (MA, EMA, RSI, MACD, Support/Resistance, pola candle) dan berita The Fed/ekonomi AS di atas, tentukan sentiment serta bullish_percent (0-100), lalu kembalikan JSON sesuai skema."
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

function parseAndValidateAnalysis(rawText: string): GoldAnalysis {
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
    disclaimer,
  };
}

async function generateFreshAnalysis(options?: {
  force?: boolean;
}): Promise<AnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new MissingGeminiKeyError();
  }

  const [marketResult, newsResult] = await Promise.allSettled([
    getMarketData({ force: options?.force }),
    getNewsData({ force: options?.force }),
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
  } else if (market.stale) {
    warnings.push("Data pasar menggunakan cache lama.");
  }
  if (!news) {
    warnings.push("Data berita gagal dimuat; analisis hanya berbasis data harga.");
  } else if (news.stale) {
    warnings.push("Data berita menggunakan cache lama.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildAnalysisPrompt(market, news);

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      temperature: 0.3,
    },
  });

  const analysis = parseAndValidateAnalysis(response.text ?? "");

  return {
    analysis,
    updatedAt: new Date().toISOString(),
    model: GEMINI_MODEL,
    cached: false,
    stale: false,
    warning: warnings.length > 0 ? warnings.join(" ") : undefined,
  };
}

/**
 * Generates or returns cached AI gold market analysis using Gemini API (gemini-3.5-flash-lite).
 */
export async function getGoldAnalysis(options?: {
  force?: boolean;
}): Promise<AnalysisResult> {
  const existingCache = globalForAnalyzeCache.__goldAnalyzeCache ?? null;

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
    const freshResult = await generateFreshAnalysis({ force: options?.force });
    globalForAnalyzeCache.__goldAnalyzeCache = {
      data: freshResult,
      expiresAt: Date.now() + ANALYZE_CACHE_TTL_MS,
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
    contextLines.push(
      `Konteks harga acuan saat ini (GC=F): $${market.currentPriceUSD.toFixed(
        2
      )}/oz, RSI14: ${market.technicals.rsi14 ?? "N/A"}, MA7: ${
        market.latestMa7USD ? `$${market.latestMa7USD.toFixed(2)}` : "N/A"
      }.`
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
  const response = await ai.models.generateContent({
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
