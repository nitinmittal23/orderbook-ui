"use client";

import { ChevronDown, CircleUserRound, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MarketNavigation } from "./MarketNavigation";
import { priceDigits, tradePath } from "@/lib/markets";
import { Brand } from "./Brand";
import { ThemedSelect } from "./ThemedSelect";
import { MarketChart } from "./MarketChart";
import { ThemeToggle } from "./ThemeToggle";
import { OrderEntry } from "./OrderEntry";
import { AssetIcon, assetName } from "./AssetIcon";
import { checkOrderRequest, marketApi, retryOrderRequest, sendOrderRequest } from "@/lib/api";
import type { OrderRequest } from "@/lib/api";
import type { AccountOrder, AccountTrade, Balance, BookTicker, Depth, Market, MarketStats, OrderKind, RecentTrade, Side } from "@/lib/types";

const pendingRequestKey = "astra-pending-order-v1";

function restoreOrderRequest(): OrderRequest | null {
  try {
    const stored = window.sessionStorage.getItem(pendingRequestKey);
    return stored ? JSON.parse(stored) as OrderRequest : null;
  } catch {
    return null;
  }
}

function storeOrderRequest(request: OrderRequest | null) {
  try {
    if (request) window.sessionStorage.setItem(pendingRequestKey, JSON.stringify(request));
    else window.sessionStorage.removeItem(pendingRequestKey);
  } catch {}
}

const emptyDepth: Depth = { base: "", quote: "", bids: [], asks: [] };
const compact = (value?: string | number | null, digits = 8) => value == null ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: digits });
const formatTime = (value: string) => new Date(value).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
const formatMarketPrice = (value: string | number | null | undefined, priceTick: string) => {
  if (value == null) return "—";
  const digits = priceDigits(priceTick);
  return Number(value).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
const formatMarketVolume = (value: string | null | undefined) => value == null ? "—" : Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });

export function TradingTerminal({ pair }: { pair: string }) {
  const router = useRouter();
  const [markets, setMarkets] = useState<Market[]>([]);
  const selected = markets.find(m => `${m.base}_${m.quote}`.toUpperCase() === pair) ?? null;
  const selectMarket = (market: Market) => router.push(tradePath(market));
  const [depth, setDepth] = useState<Depth>(emptyDepth);
  const [ticker, setTicker] = useState<BookTicker | null>(null);
  const [snapshot, setSnapshot] = useState<MarketStats | null>(null);
  const [trades, setTrades] = useState<RecentTrade[]>([]);
  const [userId, setUserId] = useState("1");
  const [balanceSnapshot, setBalanceSnapshot] = useState<{ key: string; items: Record<string, Balance> } | null>(null);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [accountOrders, setAccountOrders] = useState<{ key: string; items: AccountOrder[] } | null>(null);
  const [accountTrades, setAccountTrades] = useState<{ key: string; items: AccountTrade[] } | null>(null);
  const [accountBalances, setAccountBalances] = useState<{ key: string; items: Balance[] } | null>(null);
  const [accountTab, setAccountTab] = useState<"open" | "history" | "trades" | "balances">("open");
  const [pendingRequest, setPendingRequest] = useState<OrderRequest | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const pendingRequestRef = useRef<OrderRequest | null>(null);
  const requestBusyRef = useRef(false);
  const cancellingId = pendingRequest?.action === "cancel" && requestBusy ? pendingRequest.orderId : null;
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<"connecting" | "connected" | "unavailable">("connecting");
  const [bookLive, setBookLive] = useState(false);
  const marketRequest = useRef<Promise<void> | null>(null);
  const depthRequest = useRef({ running: false, pending: false, failed: false });

  useEffect(() => {
    let disposed = false;
    let retry: number | undefined;
    const stored = localStorage.getItem("astra-user-id");
    const pending = restoreOrderRequest();
    if (stored || pending) queueMicrotask(() => {
      if (stored) setUserId(stored);
      if (pending && !pendingRequestRef.current) {
        pendingRequestRef.current = pending;
        setPendingRequest(pending);
      }
    });
    async function loadMarkets() {
      try {
        const { markets } = await marketApi.list();
        if (disposed) return;
        setMarkets(markets.filter(m => m.enabled));
        setConnection("connected");
      } catch {
        if (disposed) return;
        setConnection("unavailable");
        retry = window.setTimeout(loadMarkets, 2000);
      } finally {
        if (!disposed) setLoading(false);
      }
    }

    void loadMarkets();
    return () => {
      disposed = true;
      window.clearTimeout(retry);
    };
  }, []);

  // The page keys this component by pair, so one instance only ever loads one market.
  const refresh = useCallback((): Promise<void> => {
    if (!selected) return Promise.resolve();
    if (marketRequest.current) return marketRequest.current;
    const { base, quote } = selected;
    const promise = (async () => {
      const results = await Promise.allSettled([
        marketApi.ticker(base, quote), marketApi.trades(base, quote), marketApi.stats(base, quote),
      ]);
      setConnection(results.every(result => result.status === "fulfilled") ? "connected" : "unavailable");
      if (results[0].status === "fulfilled") setTicker(results[0].value);
      if (results[1].status === "fulfilled") setTrades(results[1].value.trades.map(trade => ({ ...trade, taker_side: trade.taker_side.toLowerCase() as Side })));
      if (results[2].status === "fulfilled") setSnapshot(results[2].value);
    })();
    marketRequest.current = promise;
    void promise.finally(() => { marketRequest.current = null; });
    return promise;
  }, [selected]);

  const refreshDepth = useCallback(async () => {
    if (!selected) return;
    const request = depthRequest.current;
    request.pending = true;
    if (request.running) return;

    request.running = true;
    try {
      // One more read covers updates that arrived during the previous fetch.
      while (request.pending) {
        request.pending = false;
        try {
          setDepth(await marketApi.depth(selected.base, selected.quote, AbortSignal.timeout(4000)));
          request.failed = false;
        } catch {
          request.failed = true;
        }
      }
    } finally {
      request.running = false;
    }
  }, [selected]);

  const refreshBalances = useCallback(async () => {
    if (!selected || !userId.trim()) return;
    const accountId = userId.trim();
    localStorage.setItem("astra-user-id", accountId);
    const values = await Promise.allSettled([
      marketApi.balance(selected.base, accountId), marketApi.balance(selected.quote, accountId),
      marketApi.accountOrders(accountId), marketApi.accountTrades(accountId), marketApi.accountBalances(accountId),
    ]);
    if (values[0].status === "fulfilled" || values[1].status === "fulfilled") {
      const next: Record<string, Balance> = {};
      if (values[0].status === "fulfilled") next[selected.base] = values[0].value;
      if (values[1].status === "fulfilled") next[selected.quote] = values[1].value;
      setBalanceSnapshot({ key: accountId, items: next });
    }
    if (values[2].status === "fulfilled") setAccountOrders({ key: accountId, items: values[2].value.orders });
    if (values[3].status === "fulfilled") setAccountTrades({ key: accountId, items: values[3].value.trades });
    if (values[4].status === "fulfilled") setAccountBalances({ key: accountId, items: values[4].value.balances });
  }, [selected, userId]);

  useEffect(() => {
    if (!selected) return;
    const refreshIfVisible = () => { if (!document.hidden) void refresh(); };
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(refreshIfVisible, 1000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); document.removeEventListener("visibilitychange", refreshIfVisible); };
  }, [refresh, selected]);

  useEffect(() => {
    if (!selected) return;

    const onBookChanged = () => { void refreshDepth(); };
    const refreshIfVisible = () => { if (!document.hidden) void refreshDepth(); };
    const connect = () => {
      const stream = new EventSource(marketApi.bookEventsUrl(selected.base, selected.quote));
      stream.addEventListener("book_changed", onBookChanged);
      stream.onopen = () => {
        setBookLive(true);
        onBookChanged();
      };
      stream.onerror = () => { setBookLive(false); };
      return stream;
    };
    let stream = connect();

    void refreshDepth();
    const timer = window.setInterval(() => {
      // An HTTP error during takeover can close EventSource permanently.
      if (!document.hidden && stream.readyState === EventSource.CLOSED) stream = connect();
      if (!depthRequest.current.running && (stream.readyState !== EventSource.OPEN || depthRequest.current.failed)) {
        refreshIfVisible();
      }
    }, 1000);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      stream.close();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refreshDepth, selected]);

  useEffect(() => {
    if (!selected) return;
    const refreshIfVisible = () => { if (!document.hidden) void refreshBalances(); };
    const initial = window.setTimeout(() => { void refreshBalances(); }, 0);
    const timer = window.setInterval(refreshIfVisible, 4000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); document.removeEventListener("visibilitychange", refreshIfVisible); };
  }, [refreshBalances, selected]);

  const balances = balanceSnapshot?.key === userId.trim() ? balanceSnapshot.items : {};
  const latestTrade = trades[0];
  const lastPrice = snapshot?.last_price ?? selected?.last_trade_price;
  const change24h = snapshot?.open_24h && lastPrice && +snapshot.open_24h > 0
    ? ((+lastPrice - +snapshot.open_24h) / +snapshot.open_24h) * 100 : null;

  const visibleBids = useMemo(() => withTotals(depth.bids.slice(0, 14)), [depth.bids]);
  const visibleAsks = useMemo(() => withTotals(depth.asks.slice(0, 14)), [depth.asks]);
  const maxDepth = Math.max(1, visibleBids.at(-1)?.total ?? 0, visibleAsks.at(-1)?.total ?? 0);
  const visibleOrders = accountOrders?.key === userId.trim() ? accountOrders.items : [];
  const activeOrders = visibleOrders.filter(order => ["open", "partially-filled", "pending-trigger"].includes(order.status));
  const historyOrders = visibleOrders.filter(order => ["filled", "cancelled", "expired"].includes(order.status));
  const myTrades = accountTrades?.key === userId.trim() ? accountTrades.items : [];
  const holdings = accountBalances?.key === userId.trim() ? accountBalances.items : [];
  const spread = ticker?.best_ask && ticker?.best_bid ? +ticker.best_ask - +ticker.best_bid : null;

  async function resolveOrderRequest(request: OrderRequest, action: "send" | "check" | "retry") {
    if (requestBusyRef.current) return false;
    if (pendingRequestRef.current && pendingRequestRef.current.requestId !== request.requestId) return false;
    requestBusyRef.current = true;
    pendingRequestRef.current = request;
    setRequestBusy(true);
    setPendingRequest(request);
    storeOrderRequest(request);
    setStatus(null);

    try {
      const result = await (action === "check" ? checkOrderRequest(request)
        : action === "retry" ? retryOrderRequest(request) : sendOrderRequest(request));
      if (!result) return false;
      finishOrderRequest(request);

      const fills = "trades" in result ? result.trades.length : 0;
      const text = request.action === "cancel"
        ? `Order #${result.order_id} cancelled and remaining funds unlocked.`
        : `Order #${result.order_id} accepted${fills ? ` · ${fills} fill${fills === 1 ? "" : "s"}` : ""}`;
      setStatus({ tone: "ok", text });
      void Promise.allSettled([refresh(), refreshDepth(), refreshBalances()]);
      return true;
    } catch (error) {
      finishOrderRequest(request);
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "Order request failed" });
      return false;
    } finally {
      requestBusyRef.current = false;
      setRequestBusy(false);
    }
  }

  function finishOrderRequest(request: OrderRequest) {
    if (pendingRequestRef.current?.requestId !== request.requestId) return;
    pendingRequestRef.current = null;
    setPendingRequest(null);
    storeOrderRequest(null);
  }

  function placeOrder(kind: OrderKind, body: Record<string, string>, requestId: string) {
    return resolveOrderRequest({ action: "place", kind, body, requestId, userId: userId.trim() }, "send");
  }

  function cancelOrder(orderId: string, base: string, quote: string) {
    return resolveOrderRequest({
      action: "cancel", base, quote, orderId, requestId: crypto.randomUUID(), userId: userId.trim(),
    }, "send");
  }

  return (
    <main className="terminal-shell">
      <header className="topbar">
        <Link href="/" className="brand-link" aria-label="ASTRA markets"><Brand /></Link>
        <MarketNavigation active="spot" />
        <div className="topbar-right">
          <span className={`connection ${connection}`} role="status">{connection === "connecting" ? "Connecting…" : connection === "connected" ? "Data connected" : "Data unavailable"}</span>
          <ThemeToggle />
          <details className="account-menu">
            <summary aria-label={`Trading account ${userId || "not selected"}`}><CircleUserRound size={17} aria-hidden="true" /><span>Account</span><strong>#{userId || "—"}</strong><ChevronDown size={14} aria-hidden="true" /></summary>
            <div className="account-popover">
              <h2>Trading account</h2>
              <p>This account is used for your balances, new orders, and cancellations. Account #1 is the default.</p>
              <label className="user-field"><span>Account ID</span><input aria-label="Trading account ID" inputMode="numeric" value={userId} onChange={e => setUserId(e.target.value)} onBlur={refreshBalances} /></label>
              <small>Enter an existing account ID to switch accounts. This selector is not a sign-in.</small>
            </div>
          </details>
        </div>
      </header>

      {!selected ? (
        <section className="onboarding-empty">
          <Brand compact /><h1>{loading ? "Finding markets…" : connection === "unavailable" ? "Market data unavailable" : "Market unavailable"}</h1>
          <p>{loading ? "Connecting to market data." : connection === "unavailable" ? "Retrying automatically." : `${pair} is not an active trading pair.`}</p>
          {!loading && <Link className="market-trade-link" href="/">Browse markets</Link>}
        </section>
      ) : (
        <div className="terminal-grid">
          <section className="market-strip" aria-label={`${selected.base}/${selected.quote} market summary`}>
            <div className="market-identity">
              <AssetIcon symbol={selected.base} />
              <div className="market-identity-copy">
                <span className="market-context">{assetName(selected.base)} · Spot</span>
                <div className="market-pair"><ThemedSelect label="Trading pair" variant="pair" value={String(selected.id)} options={markets.map(m => ({ value: String(m.id), label: `${m.base}/${m.quote}` }))} onChange={value => { const market = markets.find(m => String(m.id) === value); if (market) selectMarket(market); }} /></div>
              </div>
            </div>
            <div className="market-last"><span className="market-label">Last price</span><div><strong>{formatMarketPrice(lastPrice, selected.price_tick)}</strong><span>{selected.quote}</span></div></div>
            <div className="market-snapshot">
              <Metric label="24h change" value={change24h == null ? "—" : `${change24h >= 0 ? "+" : ""}${change24h.toFixed(2)}%`} tone={change24h == null ? undefined : change24h < 0 ? "sell" : "buy"} />
              <Metric label="24h high" value={formatMarketPrice(snapshot?.high_24h, selected.price_tick)} />
              <Metric label="24h low" value={formatMarketPrice(snapshot?.low_24h, selected.price_tick)} />
              <Metric label={`24h vol (${selected.base})`} value={formatMarketVolume(snapshot?.volume_24h_base)} />
              <Metric label={`24h vol (${selected.quote})`} value={formatMarketVolume(snapshot?.volume_24h_quote)} />
            </div>
            <button className="refresh-button" onClick={() => { void refresh(); void refreshDepth(); }} title="Refresh market data" aria-label="Refresh market data"><RefreshCw size={16} /></button>
          </section>
          <MarketChart market={selected} />

          <section className="orderbook-panel panel">
            <div className="panel-heading"><h2>Order book</h2><span className={bookLive ? "live-dot" : "depth-status"}>{bookLive ? "Live depth" : "Polling depth"}</span></div>
            <div className="depth-head"><span>Price ({selected.quote})</span><span>Size</span><span>Total ({selected.base})</span></div>
            <div className="depth-side asks">
              {visibleAsks.map(level => <DepthRow key={level.price} level={level} side="sell" max={maxDepth} />)}
              <EmptyRows count={14 - visibleAsks.length} />
            </div>
            <div className="spread-row" data-side={latestTrade?.taker_side}><strong>{formatMarketPrice(latestTrade?.price ?? lastPrice, selected.price_tick)}</strong><span>Spread {compact(spread, 6)}</span></div>
            <div className="depth-side bids">
              {visibleBids.map((level, i) => <DepthRow key={`${level.price}-${i}`} level={level} side="buy" max={maxDepth} />)}
              <EmptyRows count={14 - visibleBids.length} />
            </div>
          </section>

          <OrderEntry market={selected} balances={balances} ticker={ticker} lastPrice={lastPrice} blocked={pendingRequest !== null} onPlace={placeOrder} />

          <section className="market-trades-panel panel">
            <div className="panel-heading"><h2>Recent trades</h2></div>
            <div className="market-trades-head"><span>Price ({selected.quote})</span><span>Amount ({selected.base})</span><span>Time</span></div>
            <div className="market-trades-list">{trades.map(trade => <div className="market-trade-row" data-side={trade.taker_side} key={trade.trade_id}><span className="market-trade-price">{formatMarketPrice(trade.price, selected.price_tick)}</span><span>{compact(trade.quantity)}</span><time>{formatTime(trade.executed_at)}</time></div>)}{!trades.length && <div className="list-empty">No market trades yet</div>}</div>
          </section>

          <section className="activity-panel panel">
            <div className="panel-heading"><h2>Your activity</h2></div>
            <div className="activity-tabs" role="tablist" aria-label="Your account">
              {([ ["open", "Open orders"], ["history", "Order history"], ["trades", "My trades"], ["balances", "Holdings"] ] as const).map(([tab, label]) => <button key={tab} id={`${tab}-tab`} role="tab" aria-selected={accountTab === tab} aria-controls="account-content" className={accountTab === tab ? "active" : ""} onClick={() => { setAccountTab(tab); void refreshBalances(); }}>{label}{tab === "open" && activeOrders.length ? <span className="order-count">{activeOrders.length}</span> : null}</button>)}
            </div>
            <div id="account-content" role="tabpanel" aria-labelledby={`${accountTab}-tab`}>
              <div className="activity-intro"><span>Trading account #{userId || "—"} · All markets</span><strong>{accountTab === "open" ? `${activeOrders.length} open` : accountTab === "history" ? `${historyOrders.length} orders` : accountTab === "trades" ? `${myTrades.length} trades` : `${holdings.length} assets`}</strong></div>
              {accountTab === "open" || accountTab === "history" ? <div className="account-table-scroll"><div className={`account-table ${accountTab === "history" ? "history-table" : "open-table"}`}>
                <div className="account-order-head"><span>Market / order</span><span>Side / type</span><span>{accountTab === "open" ? "Remaining" : "Quantity"}</span><span>Price</span><span>Status</span><span>Placed</span>{accountTab === "open" && <span></span>}</div>
                {(accountTab === "open" ? activeOrders : historyOrders).map(order => <div className="account-order-row" key={order.order_id}><span><strong>{order.base}/{order.quote}</strong><small>#{order.order_id}</small></span><span className={order.side}>{order.side} · {order.kind}</span><span>{compact(accountTab === "open" ? order.remaining_quantity : order.original_quantity)} {order.base}</span><span>{compact(order.price)} {order.quote}</span><span className="order-status">{order.status.replaceAll("-", " ")}</span><time>{new Date(order.created_at).toLocaleString()}</time>{accountTab === "open" && <button disabled={pendingRequest !== null} onClick={() => void cancelOrder(order.order_id, order.base, order.quote)}>{cancellingId === order.order_id ? "Cancelling…" : "Cancel"}</button>}</div>)}
                {!(accountTab === "open" ? activeOrders : historyOrders).length && <div className="list-empty">{accountTab === "open" ? "No open orders for this account" : "No completed or cancelled orders yet"}</div>}
              </div></div> : null}
              {accountTab === "trades" ? <div className="account-table-scroll"><div className="account-table trades-table"><div className="account-trade-head"><span>Market</span><span>Side</span><span>Price</span><span>Quantity</span><span>Executed</span></div>{myTrades.map(trade => <div className="account-trade-row" key={trade.trade_id}><strong>{trade.base}/{trade.quote}</strong><span className={trade.side}>{trade.side}</span><span>{compact(trade.price)} {trade.quote}</span><span>{compact(trade.quantity)} {trade.base}</span><time>{new Date(trade.executed_at).toLocaleString()}</time></div>)}{!myTrades.length && <div className="list-empty">No trades for this account yet</div>}</div></div> : null}
              {accountTab === "balances" ? <div className="account-table-scroll"><div className="account-table balances-table"><div className="balance-head"><span>Asset</span><span>Total balance</span><span>Available</span><span>In orders</span><span>Action</span></div>{holdings.map(balance => {
                const tradeMarket = markets.find(m => m.base === balance.asset && m.quote === selected.quote) ?? markets.find(m => m.base === balance.asset);
                return <div className="holding-row" key={balance.asset}><strong>{balance.asset}</strong><span className="holding-total">{compact(+balance.available + +balance.locked)}</span><span>{compact(balance.available)}</span><span>{compact(balance.locked)}</span>{tradeMarket ? <button onClick={() => { selectMarket(tradeMarket); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Trade</button> : <span>—</span>}</div>;
              })}{!holdings.length && <div className="list-empty">No balances for this account yet</div>}</div></div> : null}
            </div>
          </section>
        </div>
      )}
      {pendingRequest && !requestBusy && <div className="toast order-request-toast" role="status">
        <span>{pendingRequest.action === "cancel" ? "Cancellation" : "Order"} status unknown for account #{pendingRequest.userId}.</span>
        <div className="order-request-actions">
          <button type="button" onClick={() => void resolveOrderRequest(pendingRequest, "check")}>Check status</button>
          <button type="button" onClick={() => void resolveOrderRequest(pendingRequest, "retry")}>Retry same request</button>
        </div>
      </div>}
      {status && <div className={`toast ${status.tone}`}><span>{status.text}</span><button onClick={() => setStatus(null)}><X size={15} /></button></div>}
    </main>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) { return <div className="market-metric"><span>{label}</span><strong className={tone}>{value}</strong></div>; }
function withTotals(levels: { price: string; quantity: string }[]) { let total = 0; return levels.map(level => ({ ...level, total: total += +level.quantity })); }
function DepthRow({ level, side, max }: { level: { price: string; quantity: string; total: number }; side: Side; max: number }) { const width = Math.max(3, (level.total / max) * 100); return <div className="depth-row"><i className={side} style={{ width: `${width}%` }} /><span className={side}>{compact(level.price)}</span><span>{compact(level.quantity)}</span><span>{compact(level.total)}</span></div>; }
function EmptyRows({ count }: { count: number }) { return <>{Array.from({ length: count }, (_, i) => <div className="depth-row ghost" key={i}><span>—</span><span>—</span><span>—</span></div>)}</>; }
