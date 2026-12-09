import { NextRequest, NextResponse } from "next/server";
import { getMarketData } from "@/lib/market";

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "true";

  try {
    const data = await getMarketData({ force });
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[/api/market] Error:", error);
    return NextResponse.json(
      {
        error: "Gagal memuat data pasar emas dan kurs USD/IDR dari Yahoo Finance.",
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
