"use client";

import { useEffect, useState } from "react";
import { marketApi } from "@/lib/api";
import { CANDLE_INTERVALS, QUICK_INTERVALS, type CandleInterval } from "@/lib/candle-intervals";
import type { Candle, Market } from "@/lib/types";
import { ThemedSelect } from "./ThemedSelect";
import { CandleChart } from "./CandleChart";

export function MarketChart({ market }: { market: Market }) {
  const [interval, setInterval] = useState<CandleInterval>("1m");
  const label = CANDLE_INTERVALS.find(item => item.value === interval)!.label;
  return <section className="chart-panel panel" aria-label={`${market.base}/${market.quote} price chart`}>
    <div className="panel-heading chart-heading">
      <div><h2>{market.base}/{market.quote}</h2><span>{label} candles · UTC</span></div>
      <div className="chart-intervals" role="group" aria-label="Candle interval">
        {QUICK_INTERVALS.map(value => <button key={value} type="button" aria-pressed={interval === value} className={interval === value ? "active" : ""} onClick={() => setInterval(value)}>{value}</button>)}
        <ThemedSelect label="More candle intervals" value={interval} active={!QUICK_INTERVALS.includes(interval)} displayValue={QUICK_INTERVALS.includes(interval) ? "More" : interval} options={CANDLE_INTERVALS.filter(item => !QUICK_INTERVALS.includes(item.value)).map(item => ({ value: item.value, label: item.label, detail: item.value }))} onChange={value => setInterval(value as CandleInterval)} />
      </div>
    </div>
    <CandleHistory key={`${market.base}/${market.quote}:${interval}`} market={market} interval={interval} />
  </section>;
}

function CandleHistory({ market, interval }: { market: Market; interval: CandleInterval }) {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    let pending = false;
    const controller = new AbortController();
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const response = await marketApi.candles(market.base, market.quote, interval, controller.signal);
        if (!disposed) { setCandles(response.candles); setError(""); }
      } catch {
        if (!disposed) setError("Chart data unavailable. Retrying automatically.");
      } finally {
        pending = false;
        if (!disposed) setLoading(false);
      }
    }
    const refreshIfVisible = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const timer = window.setInterval(refreshIfVisible, 1000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => { disposed = true; controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", refreshIfVisible); };
  }, [market.base, market.quote, interval]);

  return <CandleChart candles={candles} base={market.base} priceTick={market.price_tick} interval={interval} loading={loading} error={error} />;
}
