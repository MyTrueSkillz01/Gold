import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { getMarketData, type MarketData } from "@/lib/market";
import { getNewsData, type NewsData } from "@/lib/news";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
export const ANALYZE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
export const DEFAULT_DISCLAIMER =
  "Analisis ini dihasilkan oleh AI sebagai alat bantu riset, bukan saran finansial.";

export type Sentiment = "Bullish" | "Bearish" | "Netral";
export type Confidence = "Tinggi" | "Sedang" | "Rendah";

export interface GoldAnalysis {
  sentiment: Sentiment;
  confidence: Confidence;
  summary: string;
  key_drivers: string[];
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

interface AnalyzeCacheEntry {
  data: AnalysisResult;
  expiresAt: number;
}

const VALID_SENTIMENTS: readonly Sentiment[] = ["Bullish", "Bearish", "Netral"];
const VALID_CONFIDENCES: readonly Confidence[] = ["Tinggi", "Sedang", "Rendah"];

const SYSTEM_INSTRUCTION = [
  "Peran: Anda adalah analis pasar komoditas emas yang objektif, ringkas, dan berbasis data.",
  "Aturan:",
  "1. Jangan pernah memberikan jaminan harga pasti atau ajakan beli/jual secara langsung.",
  "2. Fokus pada sentimen pasar, pemicu utama, dan skenario tren jangka pendek (1-7 hari) berdasarkan pergerakan harga vs Moving Average 7 hari (MA7) dan berita ekonomi terbaru.",
  "3. Gunakan Bahasa Indonesia yang jelas, natural, dan profesional.",
  "4. Selalu hasilkan output JSON valid sesuai skema yang ditentukan.",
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
    confidence: {
      type: Type.STRING,
      enum: ["Tinggi", "Sedang", "Rendah"],
      description: "Tingkat keyakinan analisis berdasarkan kelengkapan dan konsistensi data.",
    },
    summary: {
      type: Type.STRING,
      description: "Ringkasan kondisi pasar emas hari ini dalam 2-3 kalimat.",
    },
    key_drivers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3 faktor pemicu utama pasar emas saat ini.",
    },
    short_term_outlook: {
      type: Type.STRING,
      description:
        "Analisis arah tren jangka pendek (1-7 hari) berdasarkan pergerakan harga vs MA7 dan berita terbaru.",
    },
    disclaimer: {
      type: Type.STRING,
      description: DEFAULT_DISCLAIMER,
    },
  },
  required: [
    "sentiment",
    "confidence",
    "summary",
    "key_drivers",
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

function summarizeMarketForPrompt(market: MarketData): string {
  const prices = market.history.map((h) => h.priceUSD);
  const high30d = prices.length > 0 ? Math.max(...prices) : market.currentPriceUSD;
  const low30d = prices.length > 0 ? Math.min(...prices) : market.currentPriceUSD;
  const firstPrice = prices[0] ?? market.currentPriceUSD;
  const change30dPercent =
    firstPrice > 0
      ? (((market.currentPriceUSD - firstPrice) / firstPrice) * 100).toFixed(2)
      : "0.00";

  const ma7DiffPercent =
    market.latestMa7USD && market.latestMa7USD > 0
      ? (((market.currentPriceUSD - market.latestMa7USD) / market.latestMa7USD) * 100).toFixed(2)
      : null;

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
    "DATA PASAR EMAS (Yahoo Finance):",
    `- Harga Emas Global (GC=F): $${market.currentPriceUSD.toFixed(2)}/oz`,
    `- Penutupan Sebelumnya: $${market.previousCloseUSD.toFixed(2)}/oz`,
    `- Perubahan Harian: ${market.dailyChangeUSD >= 0 ? "+" : ""}$${market.dailyChangeUSD.toFixed(2)} (${
      market.dailyChangePercent >= 0 ? "+" : ""
    }${market.dailyChangePercent.toFixed(2)}%)`,
    `- Kurs USD/IDR (IDR=X): Rp${market.usdToIdr.toLocaleString("en-US")}`,
    `- Estimasi Harga Spot Global dalam IDR: Rp${market.estimatedIdrPerGram.toLocaleString("en-US")}/gram`,
    `- MA7 Terakhir: ${
      market.latestMa7USD !== null ? `$${market.latestMa7USD.toFixed(2)}/oz` : "N/A"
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
    "Instruksi: Analisis kondisi pasar emas saat ini berdasarkan data harga vs MA7 dan berita di atas, lalu kembalikan JSON sesuai skema."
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

function parseAndValidateAnalysis(rawText: string): GoldAnalysis {
  const cleaned = stripMarkdownCodeFence(rawText);
  if (!cleaned) {
    throw new Error("Gemini mengembalikan respons kosong.");
  }

  const parsed: unknown = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Format JSON dari Gemini bukan objek yang valid.");
  }

  const obj = parsed as Record<string, unknown>;
  const sentiment = normalizeSentiment(obj.sentiment);
  const confidence = normalizeConfidence(obj.confidence);

  const summary = typeof obj.summary === "string" ? obj.summary.trim() : "";
  if (!summary) {
    throw new Error("Field 'summary' kosong pada respons Gemini.");
  }

  const keyDrivers = Array.isArray(obj.key_drivers)
    ? obj.key_drivers
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];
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
    confidence,
    summary,
    key_drivers: keyDrivers,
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
