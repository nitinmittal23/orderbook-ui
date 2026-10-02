import type { CandleInterval } from "./candle-intervals";
import type { AccountOrder, AccountTrade, Balance, BookTicker, Candle, Depth, Market, MarketStats, PlacementResult, RecentTrade } from "./types";

const root = "/api/proxy";

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${root}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!response.ok) {
    const text = await response.text();
    let message = text || `Request failed (${response.status})`;
    try { const parsed = JSON.parse(text); message = parsed.message ?? parsed.error ?? message; } catch {}
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const marketApi = {
  list: () => apiFetch<{ markets: Market[] }>("/markets"),
  stats: (base: string, quote: string) => apiFetch<MarketStats>(`/markets/${base}/${quote}/stats`),
  ticker: (base: string, quote: string) => apiFetch<BookTicker>(`/markets/${base}/${quote}/book-ticker`),
  depth: (base: string, quote: string) => apiFetch<Depth>(`/markets/${base}/${quote}/depth?limit=30`),
  trades: (base: string, quote: string) => apiFetch<{ trades: RecentTrade[] }>(`/markets/${base}/${quote}/trades?limit=50`),
  candles: (base: string, quote: string, interval: CandleInterval, signal?: AbortSignal) => apiFetch<{ candles: Candle[] }>(`/markets/${base}/${quote}/candles?interval=${interval}&limit=100`, { signal }),
  balance: (asset: string, userId: string) => apiFetch<Balance>(`/balances/${asset}`, { headers: { "x-user-id": userId } }),
  place: (kind: string, body: object, userId: string) => apiFetch<PlacementResult | { order_id: string; client_order_id: string }>(`/orders/${kind}`, { method: "POST", headers: { "x-user-id": userId }, body: JSON.stringify(body) }),
  accountOrders: (userId: string) => apiFetch<{ orders: AccountOrder[] }>("/account/orders", { headers: { "x-user-id": userId } }),
  accountTrades: (userId: string) => apiFetch<{ trades: AccountTrade[] }>("/account/trades", { headers: { "x-user-id": userId } }),
  accountBalances: (userId: string) => apiFetch<{ balances: Balance[] }>("/account/balances", { headers: { "x-user-id": userId } }),
  cancel: (base: string, quote: string, orderId: string, userId: string) => apiFetch(`/markets/${base}/${quote}/orders/${orderId}`, { method: "DELETE", headers: { "x-user-id": userId } }),
};
