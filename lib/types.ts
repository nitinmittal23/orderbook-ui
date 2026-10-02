export type Side = "buy" | "sell";
export type OrderKind = "limit" | "market" | "stop-limit";

export interface Market { id: number; base: string; quote: string; price_tick: string; quantity_step: string; last_trade_price: string | null; enabled: boolean }
export interface DepthLevel { price: string; quantity: string }
export interface Depth { base: string; quote: string; bids: DepthLevel[]; asks: DepthLevel[] }
export interface BookTicker { base: string; quote: string; best_bid: string | null; best_ask: string | null }
export interface RecentTrade { trade_id: string; sequence: string; price: string; quantity: string; taker_side: Side; executed_at: string }
export interface Candle { time: number; open: string; high: string; low: string; close: string; volume: string }
export interface Balance { asset: string; available: string; locked: string }
export interface TradeFill { maker_order_id: string; taker_order_id: string; taker_side: Side; price: string; quantity: string }
export interface PlacementResult { order_id: string; trades: TradeFill[]; unfilled_quantity: string; client_order_id: string }

export interface AccountOrder { order_id: string; base: string; quote: string; side: Side; kind: OrderKind; status: string; original_quantity: string; remaining_quantity: string; price: string | null; created_at: string }
export interface AccountTrade { trade_id: string; base: string; quote: string; side: Side; price: string; quantity: string; executed_at: string }

export interface MarketStats { base: string; quote: string; last_price: string | null; open_24h: string | null; high_24h: string | null; low_24h: string | null; volume_24h_base: string; volume_24h_quote: string }
