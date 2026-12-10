"use client";

import { useEffect, useRef } from "react";
import { useThemeState } from "@/lib/theme";

export type TradingViewGoldSymbol = "OANDA:XAUUSD" | "BINANCE:PAXGUSDT";

interface TradingViewChartProps {
  symbol: TradingViewGoldSymbol;
}

export function TradingViewChart({ symbol }: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isClient, isDark } = useThemeState();

  useEffect(() => {
    if (!isClient) return;
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      container.innerHTML = "";

      const widgetHost = document.createElement("div");
      widgetHost.className = "tradingview-widget-container__widget";
      widgetHost.style.height = "100%";
      widgetHost.style.width = "100%";

      const script = document.createElement("script");
      script.src =
        "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
      script.type = "text/javascript";
      script.async = true;
      script.innerHTML = JSON.stringify({
        autosize: true,
        symbol,
        interval: "5",
        timezone: "Asia/Jakarta",
        theme: isDark ? "dark" : "light",
        style: "1",
        locale: "id",
        allow_symbol_change: true,
        calendar: false,
        hide_top_toolbar: false,
        hide_legend: false,
        save_image: false,
        support_host: "https://www.tradingview.com",
        studies: ["STD;VWAP", "STD;EMA", "STD;RSI"],
      });

      container.appendChild(widgetHost);
      container.appendChild(script);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      container.innerHTML = "";
    };
  }, [isClient, symbol, isDark]);

  return (
    <div className="relative flex-1 min-h-[460px] w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 sm:min-h-[540px] lg:min-h-[680px] 2xl:min-h-[760px] dark:border-zinc-800 dark:bg-zinc-950">
      {isClient ? (
        <div
          ref={containerRef}
          className="tradingview-widget-container absolute inset-0 h-full w-full"
        />
      ) : (
        <div className="absolute inset-0 h-full w-full animate-pulse bg-slate-100 dark:bg-zinc-900" />
      )}
    </div>
  );
}
