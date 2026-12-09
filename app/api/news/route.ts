import { NextRequest, NextResponse } from "next/server";
import { getNewsData } from "@/lib/news";

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "true";

  try {
    const data = await getNewsData({ force });
    const headers: Record<string, string> = {
      "Cache-Control": "no-store",
      "X-Cache": data.stale ? "STALE" : data.cached ? "HIT" : "MISS",
      "X-Updated-At": data.updatedAt,
    };

    if (data.warning) {
      headers["X-News-Warning"] = data.warning;
    }

    return NextResponse.json(data.items, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("[/api/news] Error:", error);
    return NextResponse.json(
      {
        error: "Gagal memuat berita emas terbaru dari Google News RSS.",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
