"use client";

import { FormEvent, useId, useState } from "react";
import type { Balance, BookTicker, Market, OrderKind, Side } from "@/lib/types";

type OrderValues = { price: string; stopPrice: string; quantity: string; budget: string };

function compact(value: string | number | null | undefined, digits = 8) {
  return value == null ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: digits });
}

function trimDecimal(value: string) {
  return value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
}

function percentageQuantity(available: number, price: number, step: string, percentage: number) {
  const increment = Number(step);
  if (!Number.isFinite(available) || !Number.isFinite(price) || price <= 0 || increment <= 0) return "";
  const places = Math.min((step.split(".")[1] ?? "").length, 12);
  const steps = Math.floor((available * percentage / 100 / price) / increment + 1e-9);
  return trimDecimal((steps * increment).toFixed(places));
}

export function OrderEntry({ market, balances, ticker, lastPrice, blocked, onPlace }: {
  market: Market;
  balances: Record<string, Balance>;
  ticker: BookTicker | null;
  lastPrice: string | null | undefined;
  blocked: boolean;
  onPlace: (kind: OrderKind, body: Record<string, string>, requestId: string) => Promise<boolean>;
}) {
  const [kind, setKind] = useState<OrderKind>("limit");
  const [side, setSide] = useState<Side>("buy");
  const [submitting, setSubmitting] = useState(false);

  async function place(side: Side, values: OrderValues) {
    setSubmitting(true);
    try {
      const requestId = crypto.randomUUID();
      const common = { base: market.base, quote: market.quote, side, quantity: values.quantity, client_order_id: requestId };
      const body = kind === "limit" ? { ...common, price: values.price }
        : kind === "stop-limit" ? { ...common, stop_price: values.stopPrice, limit_price: values.price }
        : side === "buy" ? { ...common, max_quote_amount: values.budget } : common;
      return await onPlace(kind, body, requestId);
    } finally {
      setSubmitting(false);
    }
  }

  return <section className="ticket-panel panel" aria-label="Place spot order">
    <div className="panel-heading"><h2>Place order</h2><span className="ticket-pair">{market.base}/{market.quote}</span></div>
    <div className="order-side-switch" role="group" aria-label="Order side">
      <button type="button" aria-pressed={side === "buy"} onClick={() => setSide("buy")}>Buy</button>
      <button type="button" aria-pressed={side === "sell"} onClick={() => setSide("sell")}>Sell</button>
    </div>
    <div className="order-tabs" role="tablist" aria-label="Order type">{(["limit", "market", "stop-limit"] as OrderKind[]).map(item => <button type="button" role="tab" aria-selected={kind === item} key={item} className={kind === item ? "active" : ""} onClick={() => setKind(item)}>{item === "stop-limit" ? "Stop limit" : item}</button>)}</div>
    <OrderSideForm key={`buy-${kind}`} hidden={side !== "buy"} side="buy" kind={kind} market={market} balance={balances[market.quote]} ticker={ticker} lastPrice={lastPrice} submitting={submitting} blocked={blocked} onPlace={place} />
    <OrderSideForm key={`sell-${kind}`} hidden={side !== "sell"} side="sell" kind={kind} market={market} balance={balances[market.base]} ticker={ticker} lastPrice={lastPrice} submitting={submitting} blocked={blocked} onPlace={place} />
  </section>;
}

function OrderSideForm({ side, kind, market, balance, ticker, lastPrice, submitting, blocked, hidden, onPlace }: {
  side: Side;
  kind: OrderKind;
  market: Market;
  balance?: Balance;
  ticker: BookTicker | null;
  lastPrice: string | null | undefined;
  submitting: boolean;
  blocked: boolean;
  hidden: boolean;
  onPlace: (side: Side, values: OrderValues) => Promise<boolean>;
}) {
  const [price, setPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [budget, setBudget] = useState("");
  const [selectedPercent, setSelectedPercent] = useState<number | null>(null);
  const bestPrice = side === "buy" ? ticker?.best_ask : ticker?.best_bid;
  const referencePrice = Number(kind === "market" ? bestPrice ?? lastPrice : price || bestPrice || lastPrice);
  const orderPrice = kind === "market" ? referencePrice : Number(price);
  const available = Number(balance?.available ?? 0);
  const maxQuantity = percentageQuantity(available, side === "buy" ? orderPrice : 1, market.quantity_step, 100);
  const estimatedTotal = Number(quantity) > 0 && orderPrice > 0 ? Number(quantity) * orderPrice : null;

  function choosePercent(percent: number) {
    const next = percentageQuantity(available, side === "buy" ? orderPrice : 1, market.quantity_step, percent);
    setQuantity(next);
    if (kind === "market" && side === "buy") setBudget(trimDecimal((available * percent / 100).toFixed(8)));
    setSelectedPercent(percent);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onPlace(side, { price, stopPrice, quantity, budget })) {
      setQuantity("");
      setBudget("");
      setSelectedPercent(null);
    }
  }

  return <form className="order-side-form" hidden={hidden} onSubmit={submit}>
    <div className="order-side-heading"><span>Available balance</span><strong>{compact(balance?.available)} {side === "buy" ? market.quote : market.base}</strong></div>
    {kind === "stop-limit" && <TicketField label="Stop price" unit={market.quote} value={stopPrice} onChange={setStopPrice} required />}
    {kind === "market" ? <div className="order-market-price"><span>Price</span><strong>Market price</strong></div> : <TicketField label="Price" unit={market.quote} value={price} onChange={setPrice} placeholder={bestPrice ?? undefined} action={bestPrice ? { label: "Best", onClick: () => setPrice(bestPrice) } : undefined} required />}
    <TicketField label="Amount" unit={market.base} value={quantity} onChange={value => { setQuantity(value); setSelectedPercent(null); }} required />
    <div className="order-percentages" aria-label={`${side} amount shortcuts`}>{[25, 50, 75, 100].map(percent => <button type="button" key={percent} className={selectedPercent === percent ? "active" : ""} onClick={() => choosePercent(percent)} disabled={available <= 0 || (side === "buy" && !(orderPrice > 0))}>{percent}%</button>)}</div>
    {kind === "market" && side === "buy" && <TicketField label="Max spend" unit={market.quote} value={budget} onChange={setBudget} required />}
    <div className="order-total"><span>{kind === "market" ? "Est. total" : "Total"}</span><strong>{estimatedTotal == null ? "—" : compact(estimatedTotal, 6)} {market.quote}</strong></div>
    <div className="order-capacity"><span>Max {side}</span><strong>{maxQuantity || "—"} {market.base}</strong></div>
    <button className={`submit-order ${side}`} disabled={blocked || submitting || !quantity || (kind !== "market" && !price) || (kind === "stop-limit" && !stopPrice) || (kind === "market" && side === "buy" && !budget)}>{submitting ? "Submitting…" : `${side === "buy" ? "Buy" : "Sell"} ${market.base}`}</button>
  </form>;
}

function TicketField({ label, unit, value, onChange, placeholder, action, required }: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  action?: { label: string; onClick: () => void };
  required?: boolean;
}) {
  const id = useId();
  return <div className="ticket-field"><label htmlFor={id}>{label}</label><input id={id} type="number" inputMode="decimal" min="0" step="any" value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder ?? "0.00"} required={required} /><b>{unit}</b>{action && <button type="button" onClick={action.onClick}>{action.label}</button>}</div>;
}
