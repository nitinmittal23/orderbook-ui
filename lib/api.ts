import type { CandleInterval } from "./candle-intervals";
import type { AccountOrder, AccountTrade, Balance, BookTicker, Candle, Depth, Market, MarketStats, OrderKind, PlacementResult, RecentTrade } from "./types";

const root = "/api/proxy";

class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  const response = await fetch(`${root}${path}`, { ...init, headers, cache: "no-store" });
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code: string | undefined;
    if (contentType.includes("application/json")) {
      try {
        const parsed = await response.json();
        const detail = parsed?.message ?? parsed?.error;
        if (typeof detail === "string" && detail.length <= 300) message = detail;
        if (typeof parsed?.code === "string") code = parsed.code;
      } catch {}
    } else if (contentType.startsWith("text/plain")) {
      const detail = (await response.text()).trim();
      if (detail && detail.length <= 300 && !detail.startsWith("<")) message = detail;
    }
    throw new ApiRequestError(message, response.status, code);
  }
  if (!contentType.includes("application/json")) {
    throw new ApiRequestError("Unexpected response from the trading API", 502);
  }
  return response.json() as Promise<T>;
}

type OrderRequestKey = { requestId: string; userId: string };
export type OrderRequest = OrderRequestKey & (
  | { action: "place"; kind: OrderKind; body: Record<string, string> }
  | { action: "cancel"; base: string; quote: string; orderId: string }
);
export type OrderRequestResult = PlacementResult | { order_id: string };
type OrderReceipt =
  | { state: "pending" }
  | { state: "applied"; http_status: number; body: OrderRequestResult }
  | { state: "rejected"; http_status: number; body: { message: string; code: string } };

type OrderRequestStatus = OrderReceipt | { state: "missing" | "unavailable" };

async function lookupOrderRequest(request: OrderRequestKey): Promise<OrderRequestStatus> {
  try {
    return await apiFetch<OrderReceipt>(`/account/order-requests/${encodeURIComponent(request.requestId)}`, {
      headers: { "x-user-id": request.userId },
      signal: AbortSignal.timeout(2000),
    });
  } catch (error) {
    const missing = error instanceof ApiRequestError
      && error.status === 404 && error.code === "REQUEST_NOT_FOUND";
    return { state: missing ? "missing" : "unavailable" };
  }
}

function readOrderOutcome(receipt: OrderRequestStatus): OrderRequestResult | null {
  if (receipt.state === "applied") return receipt.body;
  if (receipt.state === "rejected") {
    throw new ApiRequestError(receipt.body.message, receipt.http_status, receipt.body.code);
  }
  return null;
}

export async function checkOrderRequest(request: OrderRequestKey): Promise<OrderRequestResult | null> {
  return readOrderOutcome(await lookupOrderRequest(request));
}

export async function retryOrderRequest(request: OrderRequest): Promise<OrderRequestResult | null> {
  const receipt = await lookupOrderRequest(request);
  // Only a backend that recognizes the request lookup can safely deduplicate a retry.
  return receipt.state === "missing" ? sendOrderRequest(request) : readOrderOutcome(receipt);
}

export async function sendOrderRequest(request: OrderRequest): Promise<OrderRequestResult | null> {
  const path = request.action === "place"
    ? `/orders/${request.kind}`
    : `/markets/${request.base}/${request.quote}/orders/${request.orderId}`;

  try {
    return await apiFetch<OrderRequestResult>(path, {
      method: request.action === "place" ? "POST" : "DELETE",
      headers: { "x-user-id": request.userId, "idempotency-key": request.requestId },
      body: request.action === "place" ? JSON.stringify(request.body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    const definitive = error instanceof ApiRequestError
      && error.status < 500 && error.status !== 408 && error.code !== "DUPLICATE_REQUEST_ID";
    if (definitive) throw error;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 350));
    const result = await checkOrderRequest(request);
    if (result) return result;
  }
  return null;
}

export const marketApi = {
  list: () => apiFetch<{ markets: Market[] }>("/markets"),
  bookEventsUrl: (base: string, quote: string) =>
    `${root}/markets/${encodeURIComponent(base)}/${encodeURIComponent(quote)}/book-events`,
  stats: (base: string, quote: string) => apiFetch<MarketStats>(`/markets/${base}/${quote}/stats`),
  ticker: (base: string, quote: string) => apiFetch<BookTicker>(`/markets/${base}/${quote}/book-ticker`),
  depth: (base: string, quote: string, signal?: AbortSignal) =>
    apiFetch<Depth>(`/markets/${base}/${quote}/depth?limit=30`, { signal }),
  trades: (base: string, quote: string) => apiFetch<{ trades: RecentTrade[] }>(`/markets/${base}/${quote}/trades?limit=50`),
  candles: (base: string, quote: string, interval: CandleInterval, signal?: AbortSignal) => apiFetch<{ candles: Candle[] }>(`/markets/${base}/${quote}/candles?interval=${interval}&limit=100`, { signal }),
  balance: (asset: string, userId: string) => apiFetch<Balance>(`/balances/${asset}`, { headers: { "x-user-id": userId } }),
  accountOrders: (userId: string) => apiFetch<{ orders: AccountOrder[] }>("/account/orders", { headers: { "x-user-id": userId } }),
  accountTrades: (userId: string) => apiFetch<{ trades: AccountTrade[] }>("/account/trades", { headers: { "x-user-id": userId } }),
  accountBalances: (userId: string) => apiFetch<{ balances: Balance[] }>("/account/balances", { headers: { "x-user-id": userId } }),
};
