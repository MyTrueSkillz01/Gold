export interface OhlcBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface TechnicalIndicators {
  ma7: number | null;
  ma20: number | null;
  ema9: number | null;
  ema21: number | null;
  emaCross: "Bullish" | "Bearish" | "Netral";
  rsi14: number | null;
  rsiStatus: "Overbought" | "Oversold" | "Netral";
  macd: {
    line: number;
    signal: number;
    histogram: number;
    trend: "Bullish" | "Bearish" | "Netral";
  } | null;
  bollinger: {
    upper: number;
    middle: number;
    lower: number;
  } | null;
  atr14: number | null;
  supportLevels: number[];
  resistanceLevels: number[];
  candlestickPattern: string;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeSma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) {
    sum += values[i];
  }
  return round2(sum / period);
}

function computeEmaSeries(values: number[], period: number): number[] {
  if (values.length < period) return [];
  const multiplier = 2 / (period + 1);

  let initialSum = 0;
  for (let i = 0; i < period; i++) {
    initialSum += values[i];
  }
  let ema = initialSum / period;
  const series: number[] = [ema];

  for (let i = period; i < values.length; i++) {
    ema = (values[i] - ema) * multiplier + ema;
    series.push(ema);
  }
  return series;
}

function computeRsi14(closes: number[]): number | null {
  const period = 14;
  if (closes.length <= period) return null;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return round2(100 - 100 / (1 + rs));
}

function computeMacd(closes: number[]): TechnicalIndicators["macd"] {
  if (closes.length < 35) return null;

  const ema12 = computeEmaSeries(closes, 12);
  const ema26 = computeEmaSeries(closes, 26);
  // ema12 starts at index 11, ema26 starts at index 25 => offset = 14
  const offset = 26 - 12;
  const macdSeries: number[] = [];
  for (let i = 0; i < ema26.length; i++) {
    macdSeries.push(ema12[i + offset] - ema26[i]);
  }

  const signalSeries = computeEmaSeries(macdSeries, 9);
  if (signalSeries.length === 0) return null;

  const line = macdSeries[macdSeries.length - 1];
  const signal = signalSeries[signalSeries.length - 1];
  const histogram = line - signal;

  const trend: "Bullish" | "Bearish" | "Netral" =
    histogram > 0.25 ? "Bullish" : histogram < -0.25 ? "Bearish" : "Netral";

  return {
    line: round2(line),
    signal: round2(signal),
    histogram: round2(histogram),
    trend,
  };
}

function computeBollinger(
  closes: number[],
  period = 20
): TechnicalIndicators["bollinger"] {
  if (closes.length < period) return null;
  const slice = closes.slice(-period);
  const mean = slice.reduce((acc, v) => acc + v, 0) / period;
  const variance =
    slice.reduce((acc, v) => acc + (v - mean) ** 2, 0) / period;
  const stdDev = Math.sqrt(variance);

  return {
    upper: round2(mean + 2 * stdDev),
    middle: round2(mean),
    lower: round2(mean - 2 * stdDev),
  };
}

function computeAtr14(bars: OhlcBar[]): number | null {
  const period = 14;
  if (bars.length <= period) return null;

  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const curr = bars[i];
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prevClose),
      Math.abs(curr.low - prevClose)
    );
    trs.push(tr);
  }

  let atr = trs.slice(0, period).reduce((acc, v) => acc + v, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return round2(atr);
}

function deduplicateLevels(
  levels: number[],
  minGapPercent = 0.0025
): number[] {
  const result: number[] = [];
  for (const level of levels) {
    const tooClose = result.some(
      (existing) => Math.abs(existing - level) / Math.max(existing, 1) < minGapPercent
    );
    if (!tooClose) {
      result.push(round2(level));
    }
  }
  return result;
}

function computeSupportResistance(
  bars: OhlcBar[],
  currentPrice: number
): { supportLevels: number[]; resistanceLevels: number[] } {
  const candidates: number[] = [];
  const window = bars.slice(-30);

  if (window.length > 0) {
    const last = window[window.length - 1];
    const pivot = (last.high + last.low + last.close) / 3;
    const r1 = 2 * pivot - last.low;
    const s1 = 2 * pivot - last.high;
    const r2 = pivot + (last.high - last.low);
    const s2 = pivot - (last.high - last.low);
    candidates.push(s1, s2, r1, r2);

    const periodHigh = Math.max(...window.map((b) => b.high));
    const periodLow = Math.min(...window.map((b) => b.low));
    candidates.push(periodHigh, periodLow);

    for (let i = 1; i < window.length - 1; i++) {
      if (
        window[i].high > window[i - 1].high &&
        window[i].high > window[i + 1].high
      ) {
        candidates.push(window[i].high);
      }
      if (
        window[i].low < window[i - 1].low &&
        window[i].low < window[i + 1].low
      ) {
        candidates.push(window[i].low);
      }
    }
  }

  const supportsRaw = candidates
    .filter((lvl) => Number.isFinite(lvl) && lvl > 0 && lvl < currentPrice * 0.999)
    .sort((a, b) => b - a);
  const resistancesRaw = candidates
    .filter((lvl) => Number.isFinite(lvl) && lvl > currentPrice * 1.001)
    .sort((a, b) => a - b);

  return {
    supportLevels: deduplicateLevels(supportsRaw).slice(0, 2),
    resistanceLevels: deduplicateLevels(resistancesRaw).slice(0, 2),
  };
}

function detectCandlestickPattern(bars: OhlcBar[]): string {
  if (bars.length === 0) return "Tidak terdeteksi";
  const curr = bars[bars.length - 1];
  const prev = bars.length >= 2 ? bars[bars.length - 2] : null;

  const range = Math.max(curr.high - curr.low, 0.0001);
  const body = Math.abs(curr.close - curr.open);
  const upperWick = curr.high - Math.max(curr.open, curr.close);
  const lowerWick = Math.min(curr.open, curr.close) - curr.low;
  const isBullish = curr.close >= curr.open;

  if (prev) {
    const prevBullish = prev.close >= prev.open;
    if (
      !prevBullish &&
      isBullish &&
      curr.open <= prev.close &&
      curr.close >= prev.open &&
      body > Math.abs(prev.close - prev.open)
    ) {
      return "Bullish Engulfing";
    }
    if (
      prevBullish &&
      !isBullish &&
      curr.open >= prev.close &&
      curr.close <= prev.open &&
      body > Math.abs(prev.close - prev.open)
    ) {
      return "Bearish Engulfing";
    }
  }

  if (body / range <= 0.12) {
    return "Doji";
  }
  if (lowerWick >= body * 2 && upperWick <= body * 0.6) {
    return "Hammer";
  }
  if (upperWick >= body * 2 && lowerWick <= body * 0.6) {
    return "Shooting Star";
  }

  return isBullish ? "Bullish Candle" : "Bearish Candle";
}

export function computeTechnicalIndicators(
  bars: OhlcBar[],
  currentPriceUSD: number
): TechnicalIndicators {
  const closes = bars.map((b) => b.close);

  const ma7 = computeSma(closes, 7);
  const ma20 = computeSma(closes, 20);
  const ema9Series = computeEmaSeries(closes, 9);
  const ema21Series = computeEmaSeries(closes, 21);

  const ema9 =
    ema9Series.length > 0 ? round2(ema9Series[ema9Series.length - 1]) : null;
  const ema21 =
    ema21Series.length > 0 ? round2(ema21Series[ema21Series.length - 1]) : null;

  let emaCross: "Bullish" | "Bearish" | "Netral" = "Netral";
  if (ema9 !== null && ema21 !== null) {
    if (ema9 > ema21 * 1.0005) emaCross = "Bullish";
    else if (ema9 < ema21 * 0.9995) emaCross = "Bearish";
  }

  const rsi14 = computeRsi14(closes);
  const rsiStatus: "Overbought" | "Oversold" | "Netral" =
    rsi14 !== null
      ? rsi14 >= 70
        ? "Overbought"
        : rsi14 <= 30
          ? "Oversold"
          : "Netral"
      : "Netral";

  const macd = computeMacd(closes);
  const bollinger = computeBollinger(closes, 20);
  const atr14 = computeAtr14(bars);
  const { supportLevels, resistanceLevels } = computeSupportResistance(
    bars,
    currentPriceUSD
  );
  const candlestickPattern = detectCandlestickPattern(bars);

  return {
    ma7,
    ma20,
    ema9,
    ema21,
    emaCross,
    rsi14,
    rsiStatus,
    macd,
    bollinger,
    atr14,
    supportLevels,
    resistanceLevels,
    candlestickPattern,
  };
}
