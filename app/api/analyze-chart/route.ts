import { NextRequest, NextResponse } from "next/server";
import {
  analyzeChartImage,
  ChartInputError,
  MissingGeminiKeyError,
} from "@/lib/analyze";

interface AnalyzeChartRequestBody {
  imageBase64?: unknown;
  mimeType?: unknown;
  note?: unknown;
}

export async function POST(request: NextRequest) {
  let body: AnalyzeChartRequestBody;
  try {
    body = (await request.json()) as AnalyzeChartRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Body request harus berupa JSON yang valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (typeof body.imageBase64 !== "string" || typeof body.mimeType !== "string") {
    return NextResponse.json(
      { error: "Field 'imageBase64' dan 'mimeType' wajib diisi." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const note = typeof body.note === "string" ? body.note.slice(0, 200) : undefined;

  try {
    const result = await analyzeChartImage({
      imageBase64: body.imageBase64,
      mimeType: body.mimeType,
      note,
    });

    return NextResponse.json(result.analysis, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Model": result.model,
        "X-Updated-At": result.updatedAt,
      },
    });
  } catch (error) {
    console.error("[/api/analyze-chart] Error:", error);
    const status =
      error instanceof ChartInputError
        ? 400
        : error instanceof MissingGeminiKeyError
          ? 500
          : 503;

    return NextResponse.json(
      {
        error: "Gagal menganalisis screenshot chart.",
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
