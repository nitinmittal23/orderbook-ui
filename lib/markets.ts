import type { Market } from "./types";

export const DEFAULT_PAIR = "ETH_USDC";
export const priceDigits = (priceTick: string) => Math.min((priceTick.split(".")[1] ?? "").replace(/0+$/, "").length, 8);
export const tradePath = (market: Pick<Market, "base" | "quote">) => `/trade/${encodeURIComponent(`${market.base}_${market.quote}`.toUpperCase())}`;
