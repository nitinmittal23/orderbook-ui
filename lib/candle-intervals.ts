export const CANDLE_INTERVALS = [
  { value: "1s", label: "1 second" },
  { value: "1m", label: "1 minute" },
  { value: "3m", label: "3 minutes" },
  { value: "5m", label: "5 minutes" },
  { value: "15m", label: "15 minutes" },
  { value: "30m", label: "30 minutes" },
  { value: "1h", label: "1 hour" },
  { value: "4h", label: "4 hours" },
  { value: "6h", label: "6 hours" },
  { value: "12h", label: "12 hours" },
  { value: "1d", label: "1 day" },
  { value: "1w", label: "1 week" },
] as const;

export type CandleInterval = typeof CANDLE_INTERVALS[number]["value"];
export const QUICK_INTERVALS: readonly CandleInterval[] = ["1m", "5m", "1h", "1d", "1w"];
