export interface OhlcBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export type SetupBias = "Prioritas Buy" | "Prioritas Sell" | "Wait & See";

export interface ComputedSideSetup {
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  riskRewardTp1: string;
  riskRewardTp2: string;
  defaultConfirmation: string;
}

export interface ComputedTradeSetup {
  bias: SetupBias;
  buy: ComputedSideSetup;
  sell: ComputedSideSetup;
}

export interface TechnicalIndicators {
  ma7: number | null;
  ma20: number | null;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  emaCross: "Bullish" | "Bearish" | "Netral";
  rsi14: number | null;
  rsiStatus: "Overbought" | "Oversold" | "Netral";
  adx14: number | null;
  adxStatus: "Sideways" | "Mulai Trending" | "Tren Kuat";
  vwap: number | null;
  vwapBias: "Di atas VWAP" | "Di bawah VWAP" | "Dekat VWAP" | null;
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
  suggestedSlDistanceUSD: number | null;
  supportLevels: number[];
  resistanceLevels: number[];
  candlestickPattern: string;
  tradeSetup: ComputedTradeSetup;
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

function computeAdx14(bars: OhlcBar[]): number | null {
  const period = 14;
  if (bars.length < period * 2 + 1) return null;

  const trList: number[] = [];
  const plusDmList: number[] = [];
  const minusDmList: number[] = [];

  for (let i = 1; i < bars.length; i++) {
    const curr = bars[i];
    const prev = bars[i - 1];
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;

    const plusDm = upMove > downMove && upMove > 0 ? upMove : 0;
    const minusDm = downMove > upMove && downMove > 0 ? downMove : 0;

    trList.push(tr);
    plusDmList.push(plusDm);
    minusDmList.push(minusDm);
  }

  let smoothTr = 0;
  let smoothPlusDm = 0;
  let smoothMinusDm = 0;
  for (let i = 0; i < period; i++) {
    smoothTr += trList[i];
    smoothPlusDm += plusDmList[i];
    smoothMinusDm += minusDmList[i];
  }

  const dxList: number[] = [];
  for (let i = period; i < trList.length; i++) {
    if (i > period) {
      smoothTr = smoothTr - smoothTr / period + trList[i];
      smoothPlusDm = smoothPlusDm - smoothPlusDm / period + plusDmList[i];
      smoothMinusDm = smoothMinusDm - smoothMinusDm / period + minusDmList[i];
    }

    if (smoothTr <= 0) continue;
    const plusDi = (smoothPlusDm / smoothTr) * 100;
    const minusDi = (smoothMinusDm / smoothTr) * 100;
    const diSum = plusDi + minusDi;
    const dx = diSum > 0 ? (Math.abs(plusDi - minusDi) / diSum) * 100 : 0;
    dxList.push(dx);
  }

  if (dxList.length < period) return null;

  let adx = 0;
  for (let i = 0; i < period; i++) {
    adx += dxList[i];
  }
  adx /= period;

  for (let i = period; i < dxList.length; i++) {
    adx = (adx * (period - 1) + dxList[i]) / period;
  }

  return round2(adx);
}

function computeIntradayVwap(bars: OhlcBar[]): number | null {
  if (bars.length === 0) return null;
  const latestDay = bars[bars.length - 1].date.slice(0, 10);
  const sameDayBars = bars.filter((b) => b.date.slice(0, 10) === latestDay);
  const window = sameDayBars.length >= 12 ? sameDayBars : bars.slice(-48);

  let pvSum = 0;
  let volSum = 0;
  for (const bar of window) {
    const typicalPrice = (bar.high + bar.low + bar.close) / 3;
    const vol =
      typeof bar.volume === "number" && Number.isFinite(bar.volume) && bar.volume > 0
        ? bar.volume
        : 1;
    pvSum += typicalPrice * vol;
    volSum += vol;
  }

  if (volSum <= 0) return null;
  return round2(pvSum / volSum);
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
  minGapPercent = 0.002
): number[] {
  const result: number[] = [];
  for (const level of levels) {
    const tooClose = result.some(
      (existing) =>
        Math.abs(existing - level) / Math.max(existing, 1) < minGapPercent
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
  const window = bars.slice(-48);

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
    .filter(
      (lvl) => Number.isFinite(lvl) && lvl > 0 && lvl < currentPrice * 0.9994
    )
    .sort((a, b) => b - a);
  const resistancesRaw = candidates
    .filter((lvl) => Number.isFinite(lvl) && lvl > currentPrice * 1.0006)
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

function formatRatio(reward: number, risk: number): string {
  if (risk <= 0) return "1 : 1.5";
  const ratio = Math.max(1.0, Math.round((reward / risk) * 10) / 10);
  return `1 : ${ratio.toFixed(1)}`;
}

function computeTradeSetup(params: {
  currentPriceUSD: number;
  atr14: number | null;
  adx14: number | null;
  rsi14: number | null;
  emaCross: "Bullish" | "Bearish" | "Netral";
  ema50: number | null;
  ma7: number | null;
  vwap: number | null;
  macdTrend: "Bullish" | "Bearish" | "Netral" | null;
  supportLevels: number[];
  resistanceLevels: number[];
  isIntraday: boolean;
}): ComputedTradeSetup {
  const {
    currentPriceUSD,
    atr14,
    adx14,
    rsi14,
    emaCross,
    ema50,
    ma7,
    vwap,
    macdTrend,
    supportLevels,
    resistanceLevels,
    isIntraday,
  } = params;

  const unitAtr =
    atr14 !== null && atr14 > 0
      ? atr14
      : round2(Math.max(1, currentPriceUSD * 0.0025));

  // Confluence score for initial bias
  let bias: SetupBias = "Wait & See";
  if (adx14 === null || adx14 >= 20) {
    let score = 0;
    if (vwap !== null) {
      if (currentPriceUSD > vwap * 1.0005) score += 1;
      else if (currentPriceUSD < vwap * 0.9995) score -= 1;
    } else if (ma7 !== null) {
      if (currentPriceUSD > ma7) score += 1;
      else if (currentPriceUSD < ma7) score -= 1;
    }
    if (emaCross === "Bullish") score += 1;
    else if (emaCross === "Bearish") score -= 1;

    if (ema50 !== null) {
      if (currentPriceUSD > ema50) score += 1;
      else if (currentPriceUSD < ema50) score -= 1;
    }

    if (macdTrend === "Bullish") score += 1;
    else if (macdTrend === "Bearish") score -= 1;

    if (rsi14 !== null) {
      if (rsi14 >= 72) score -= 1;
      else if (rsi14 <= 28) score += 1;
    }

    if (score >= 2) bias = "Prioritas Buy";
    else if (score <= -2) bias = "Prioritas Sell";
  }

  // Buy (Long) setup below/near support & pullback zone
  const rawBuyCandidate =
    supportLevels[0] &&
    supportLevels[0] < currentPriceUSD - 0.08 * unitAtr &&
    supportLevels[0] >= currentPriceUSD - 1.2 * unitAtr
      ? supportLevels[0]
      : currentPriceUSD - 0.25 * unitAtr;

  const buyEntryHigh = round2(
    Math.min(currentPriceUSD - 0.1 * unitAtr, rawBuyCandidate)
  );
  const buyEntryLow = round2(Math.max(0.01, buyEntryHigh - 0.35 * unitAtr));
  const buyEntryMid = (buyEntryLow + buyEntryHigh) / 2;
  const buyStopLoss = round2(Math.max(0.01, buyEntryLow - 1.35 * unitAtr));
  const buyRisk = Math.max(0.5, buyEntryMid - buyStopLoss);

  const buyTp1 =
    resistanceLevels[0] && resistanceLevels[0] >= buyEntryMid + 1.3 * buyRisk
      ? round2(resistanceLevels[0])
      : round2(buyEntryMid + 1.5 * buyRisk);
  const buyTp2 =
    resistanceLevels[1] &&
    resistanceLevels[1] >= buyEntryMid + 2.2 * buyRisk &&
    resistanceLevels[1] > buyTp1 + 0.3 * buyRisk
      ? round2(resistanceLevels[1])
      : round2(Math.max(buyTp1 + 0.8 * buyRisk, buyEntryMid + 2.5 * buyRisk));

  // Sell (Short) setup near resistance & rally zone
  const rawSellCandidate =
    resistanceLevels[0] &&
    resistanceLevels[0] > currentPriceUSD + 0.08 * unitAtr &&
    resistanceLevels[0] <= currentPriceUSD + 1.2 * unitAtr
      ? resistanceLevels[0]
      : currentPriceUSD + 0.25 * unitAtr;

  const sellEntryLow = round2(
    Math.max(currentPriceUSD + 0.1 * unitAtr, rawSellCandidate)
  );
  const sellEntryHigh = round2(sellEntryLow + 0.35 * unitAtr);
  const sellEntryMid = (sellEntryLow + sellEntryHigh) / 2;
  const sellStopLoss = round2(sellEntryHigh + 1.35 * unitAtr);
  const sellRisk = Math.max(0.5, sellStopLoss - sellEntryMid);

  const sellTp1 =
    supportLevels[0] && supportLevels[0] <= sellEntryMid - 1.3 * sellRisk
      ? round2(supportLevels[0])
      : round2(Math.max(0.01, sellEntryMid - 1.5 * sellRisk));
  const sellTp2 =
    supportLevels[1] &&
    supportLevels[1] <= sellEntryMid - 2.2 * sellRisk &&
    supportLevels[1] < sellTp1 - 0.3 * sellRisk
      ? round2(supportLevels[1])
      : round2(
          Math.max(
            0.01,
            Math.min(sellTp1 - 0.8 * sellRisk, sellEntryMid - 2.5 * sellRisk)
          )
        );

  const tfName = isIntraday ? "M5" : "Harian (1D)";
  const buyAnchor = isIntraday && vwap !== null ? "VWAP/EMA 9" : "MA7/EMA 9";

  return {
    bias,
    buy: {
      entryLow: buyEntryLow,
      entryHigh: buyEntryHigh,
      stopLoss: buyStopLoss,
      tp1: buyTp1,
      tp2: buyTp2,
      riskRewardTp1: formatRatio(buyTp1 - buyEntryMid, buyRisk),
      riskRewardTp2: formatRatio(buyTp2 - buyEntryMid, buyRisk),
      defaultConfirmation: `Tunggu candle ${tfName} membentuk rejection bullish di zona support dan close di atas ${buyAnchor} dengan RSI > 45.`,
    },
    sell: {
      entryLow: sellEntryLow,
      entryHigh: sellEntryHigh,
      stopLoss: sellStopLoss,
      tp1: sellTp1,
      tp2: sellTp2,
      riskRewardTp1: formatRatio(sellEntryMid - sellTp1, sellRisk),
      riskRewardTp2: formatRatio(sellEntryMid - sellTp2, sellRisk),
      defaultConfirmation: `Tunggu candle ${tfName} gagal menembus resistance (rejection bearish) dan bertahan di bawah ${buyAnchor} dengan RSI < 55.`,
    },
  };
}

export function computeTechnicalIndicators(
  bars: OhlcBar[],
  currentPriceUSD: number,
  options?: { includeVwap?: boolean }
): TechnicalIndicators {
  const closes = bars.map((b) => b.close);

  const ma7 = computeSma(closes, 7);
  const ma20 = computeSma(closes, 20);
  const ema9Series = computeEmaSeries(closes, 9);
  const ema21Series = computeEmaSeries(closes, 21);
  const ema50Series = computeEmaSeries(closes, 50);

  const ema9 =
    ema9Series.length > 0 ? round2(ema9Series[ema9Series.length - 1]) : null;
  const ema21 =
    ema21Series.length > 0 ? round2(ema21Series[ema21Series.length - 1]) : null;
  const ema50 =
    ema50Series.length > 0 ? round2(ema50Series[ema50Series.length - 1]) : null;

  let emaCross: "Bullish" | "Bearish" | "Netral" = "Netral";
  if (ema9 !== null && ema21 !== null) {
    if (ema9 > ema21 * 1.0002) emaCross = "Bullish";
    else if (ema9 < ema21 * 0.9998) emaCross = "Bearish";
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

  const adx14 = computeAdx14(bars);
  const adxStatus: "Sideways" | "Mulai Trending" | "Tren Kuat" =
    adx14 !== null
      ? adx14 >= 25
        ? "Tren Kuat"
        : adx14 >= 20
          ? "Mulai Trending"
          : "Sideways"
      : "Sideways";

  const vwap = options?.includeVwap ? computeIntradayVwap(bars) : null;
  let vwapBias: TechnicalIndicators["vwapBias"] = null;
  if (vwap !== null && vwap > 0) {
    const diffRatio = (currentPriceUSD - vwap) / vwap;
    if (diffRatio > 0.0005) vwapBias = "Di atas VWAP";
    else if (diffRatio < -0.0005) vwapBias = "Di bawah VWAP";
    else vwapBias = "Dekat VWAP";
  }

  const macd = computeMacd(closes);
  const bollinger = computeBollinger(closes, 20);
  const atr14 = computeAtr14(bars);
  const suggestedSlDistanceUSD = atr14 !== null ? round2(atr14 * 1.5) : null;
  const { supportLevels, resistanceLevels } = computeSupportResistance(
    bars,
    currentPriceUSD
  );
  const candlestickPattern = detectCandlestickPattern(bars);
  const tradeSetup = computeTradeSetup({
    currentPriceUSD,
    atr14,
    adx14,
    rsi14,
    emaCross,
    ema50,
    ma7,
    vwap,
    macdTrend: macd?.trend ?? null,
    supportLevels,
    resistanceLevels,
    isIntraday: Boolean(options?.includeVwap),
  });

  return {
    ma7,
    ma20,
    ema9,
    ema21,
    ema50,
    emaCross,
    rsi14,
    rsiStatus,
    adx14,
    adxStatus,
    vwap,
    vwapBias,
    macd,
    bollinger,
    atr14,
    suggestedSlDistanceUSD,
    supportLevels,
    resistanceLevels,
    candlestickPattern,
    tradeSetup,
  };
}
