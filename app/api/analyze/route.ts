import { NextRequest, NextResponse } from "next/server";
import {
  getGoldAnalysis,
  MissingGeminiKeyError,
  type AnalysisTimeframe,
} from "@/lib/analyze";

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "true";
  const rawTf = request.nextUrl.searchParams.get("timeframe");
  const timeframe: AnalysisTimeframe = rawTf === "1d" ? "1d" : "5m";

  try {
    const result = await getGoldAnalysis({ force, timeframe });
    const headers: Record<string, string> = {
      "Cache-Control": "no-store",
      "X-Cache": result.stale ? "STALE" : result.cached ? "HIT" : "MISS",
      "X-Updated-At": result.updatedAt,
      "X-Model": result.model,
      "X-Timeframe": result.timeframe,
    };

    if (result.warning) {
      headers["X-Analyze-Warning"] = result.warning;
    }

    return NextResponse.json(result.analysis, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("[/api/analyze] Error:", error);
    const status = error instanceof MissingGeminiKeyError ? 500 : 503;

    return NextResponse.json(
      {
        error: "Gagal menghasilkan analisis pasar AI.",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      {
        status,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
