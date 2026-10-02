"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import type { CandleInterval } from "@/lib/candle-intervals";
import { priceDigits } from "@/lib/markets";
import type { Candle } from "@/lib/types";

function movingAverage(candles: Candle[], period: number) {
  let sum = 0;
  return candles.flatMap((candle, index) => {
    sum += Number(candle.close);
    if (index >= period) sum -= Number(candles[index - period].close);
    return index >= period - 1 ? [{ time: candle.time as UTCTimestamp, value: sum / period }] : [];
  });
}

const recentRange = (count: number) => ({ from: Math.max(0, count - 100) - (count < 40 ? 40 - count : 0), to: count + 5 });

export function CandleChart({ candles, base, priceTick, interval, loading, error }: { candles: Candle[]; base: string; priceTick: string; interval: CandleInterval; loading: boolean; error: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const priceSeries = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeries = useRef<ISeriesApi<"Histogram"> | null>(null);
  const fastAverageSeries = useRef<ISeriesApi<"Line"> | null>(null);
  const slowAverageSeries = useRef<ISeriesApi<"Line"> | null>(null);
  const hasInitialRange = useRef(false);
  const [hoveredTime, setHoveredTime] = useState<number | null>(null);
  const [showAverages, setShowAverages] = useState(true);
  const averages = useMemo(() => ({ fast: movingAverage(candles, 7), slow: movingAverage(candles, 25) }), [candles]);
  const shownCandle = hoveredTime === null ? candles.at(-1) : candles.find(c => c.time === hoveredTime) ?? candles.at(-1);
  const precision = priceDigits(priceTick);
  const formatPrice = (value: string | number) => Number(value).toLocaleString(undefined, { minimumFractionDigits: precision, maximumFractionDigits: precision });
  const formatVolume = (value: string) => Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
  const change = shownCandle && +shownCandle.open ? ((+shownCandle.close - +shownCandle.open) / +shownCandle.open) * 100 : null;
  const fastValue = shownCandle && averages.fast.find(point => point.time === shownCandle.time)?.value;
  const slowValue = shownCandle && averages.slow.find(point => point.time === shownCandle.time)?.value;

  useEffect(() => {
    if (!host.current) return;
    const instance = createChart(host.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, fontSize: 12, fontFamily: "Arial, sans-serif", panes: { enableResize: false } },
      rightPriceScale: { autoScale: true, minimumWidth: 72, scaleMargins: { top: 0.1, bottom: 0.1 } },
      timeScale: { rightOffset: 6, barSpacing: 7, timeVisible: interval !== "1d" && interval !== "1w", secondsVisible: interval === "1s" },
      handleScale: { axisPressedMouseMove: { price: false, time: true } },
    });
    const priceFormat = { type: "price", precision, minMove: Number(priceTick) } as const;
    const averageOptions = { lineWidth: 1, priceFormat, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false } as const;
    const price = instance.addSeries(CandlestickSeries, { borderVisible: false, priceFormat });
    const volume = instance.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false }, 1);
    const fastAverage = instance.addSeries(LineSeries, averageOptions);
    const slowAverage = instance.addSeries(LineSeries, averageOptions);
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.15, bottom: 0.02 } });
    instance.panes()[0].setStretchFactor(4);
    instance.panes()[1].setStretchFactor(1);
    hasInitialRange.current = false;
    chart.current = instance;
    priceSeries.current = price;
    volumeSeries.current = volume;
    fastAverageSeries.current = fastAverage;
    slowAverageSeries.current = slowAverage;
    instance.subscribeCrosshairMove(param => setHoveredTime(typeof param.time === "number" ? param.time : null));

    const applyTheme = () => {
      const styles = getComputedStyle(document.documentElement);
      const text = styles.getPropertyValue("--muted").trim();
      const grid = styles.getPropertyValue("--chart-grid").trim();
      const line = styles.getPropertyValue("--line").trim();
      const accent = styles.getPropertyValue("--accent").trim();
      const buy = styles.getPropertyValue("--buy").trim();
      const sell = styles.getPropertyValue("--sell").trim();
      const maFast = styles.getPropertyValue("--ma-fast").trim();
      const maSlow = styles.getPropertyValue("--ma-slow").trim();
      instance.applyOptions({
        layout: { textColor: text, panes: { separatorColor: line, separatorHoverColor: line } },
        grid: { vertLines: { color: grid }, horzLines: { color: grid } },
        rightPriceScale: { borderColor: line },
        timeScale: { borderColor: line },
        crosshair: { vertLine: { color: accent, labelBackgroundColor: accent }, horzLine: { color: accent, labelBackgroundColor: accent } },
      });
      price.applyOptions({ upColor: buy, downColor: sell, wickUpColor: buy, wickDownColor: sell });
      fastAverage.applyOptions({ color: maFast });
      slowAverage.applyOptions({ color: maSlow });
    };
    applyTheme();
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { themeObserver.disconnect(); instance.remove(); };
  }, [interval, precision, priceTick]);

  useEffect(() => {
    if (!priceSeries.current || !volumeSeries.current) return;
    priceSeries.current.setData(candles.map(c => ({ time: c.time as UTCTimestamp, open: +c.open, high: +c.high, low: +c.low, close: +c.close })));
    volumeSeries.current.setData(candles.map(c => ({ time: c.time as UTCTimestamp, value: +c.volume, color: +c.close >= +c.open ? "rgba(32,201,151,.65)" : "rgba(255,94,120,.65)" })));
    fastAverageSeries.current?.setData(averages.fast);
    slowAverageSeries.current?.setData(averages.slow);
    if (candles.length && !hasInitialRange.current) {
      chart.current?.timeScale().setVisibleLogicalRange(recentRange(candles.length));
      hasInitialRange.current = true;
    }
  }, [candles, averages, interval, precision, priceTick]);

  useEffect(() => {
    fastAverageSeries.current?.applyOptions({ visible: showAverages });
    slowAverageSeries.current?.applyOptions({ visible: showAverages });
  }, [showAverages, interval, precision, priceTick]);

  function resetView() {
    priceSeries.current?.priceScale().applyOptions({ autoScale: true });
    chart.current?.timeScale().setVisibleLogicalRange(recentRange(candles.length));
  }

  return <div className="chart-canvas chart-frame" aria-busy={loading}>
    {shownCandle && <div className="chart-readout">
      <div className="chart-readout-values">
        <span className="chart-readout-time">{hoveredTime === null ? "Latest" : new Date(shownCandle.time * 1000).toLocaleString(undefined, { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", ...(interval === "1s" ? { second: "2-digit" } : {}) })}</span>
        <span>O <strong>{formatPrice(shownCandle.open)}</strong></span>
        <span>H <strong>{formatPrice(shownCandle.high)}</strong></span>
        <span>L <strong>{formatPrice(shownCandle.low)}</strong></span>
        <span>C <strong className={change !== null && change < 0 ? "sell" : "buy"}>{formatPrice(shownCandle.close)}</strong></span>
        <span>Change <strong className={change !== null && change < 0 ? "sell" : "buy"}>{change === null ? "—" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`}</strong></span>
        <span>Vol ({base}) <strong>{formatVolume(shownCandle.volume)}</strong></span>
      </div>
      <div className="chart-indicator-row">
        <span className="chart-ma-fast">MA 7 <strong>{fastValue === undefined ? "—" : formatPrice(fastValue)}</strong></span>
        <span className="chart-ma-slow">MA 25 <strong>{slowValue === undefined ? "—" : formatPrice(slowValue)}</strong></span>
        <span className="chart-tools"><button type="button" className="chart-ma-toggle" onClick={resetView} title="Show recent candles and reset price scale">Reset view</button><button type="button" className="chart-ma-toggle" aria-pressed={showAverages} onClick={() => setShowAverages(value => !value)}>{showAverages ? "Hide averages" : "Show averages"}</button></span>
      </div>
    </div>}
    {error && candles.length > 0 && <div className="chart-data-error" role="status">{error} Showing last received data.</div>}
    <div className="chart-plot">
      <div ref={host} className="chart-host" aria-label={`${base} candlesticks and volume`} />
      {!candles.length && <div className="chart-empty chart-empty-overlay" role="status"><div className="chart-grid" /><span>{loading ? "Loading chart…" : error ? "Chart unavailable" : "No trades in this interval"}</span><small>{loading ? "Fetching candle history." : error || "Candles will appear when trades are available."}</small></div>}
    </div>
  </div>;
}
