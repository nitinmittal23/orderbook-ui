"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownUp, ArrowUpRight, ChevronRight, Search, X } from "lucide-react";
import { Brand } from "./Brand";
import { AssetIcon, assetName } from "./AssetIcon";
import { MarketNavigation } from "./MarketNavigation";
import { ThemeToggle } from "./ThemeToggle";
import { marketApi } from "@/lib/api";
import { priceDigits, tradePath } from "@/lib/markets";
import type { Market, MarketStats } from "@/lib/types";

const number = (value: string | number | null | undefined, digits = 4) => value == null ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: digits });
const volume = (value: string | undefined) => value == null ? "—" : Number(value).toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 2 });
type View = "markets" | "assets";
type Sort = "name" | "price" | "change" | "volume";
type MarketRow = { market: Market; price: string | null; change: number | null; stats?: MarketStats };
function Change({ value }: { value: number | null }) {
  return <span className={value == null ? "directory-muted" : value < 0 ? "sell" : value > 0 ? "buy" : "directory-muted"}>{value == null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(2)}%`}</span>;
}

export function MarketsOverview() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [stats, setStats] = useState<Record<number, MarketStats>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [asset, setAsset] = useState("");
  const [quote, setQuote] = useState("");
  const [view, setView] = useState<View>("markets");
  const [sort, setSort] = useState<{ key: Sort; descending: boolean }>({ key: "name", descending: false });
  useEffect(() => {
    let disposed = false;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const result = await marketApi.list();
        if (disposed) return;
        setMarkets(result.markets);
        setError("");
        setLoading(false);
        const snapshots = await Promise.allSettled(result.markets.map(async market => ({ id: market.id, value: await marketApi.stats(market.base, market.quote) })));
        if (disposed) return;
        const next: Record<number, MarketStats> = {};
        for (const result of snapshots) if (result.status === "fulfilled") next[result.value.id] = result.value.value;
        setStats(next);
      } catch (error) {
        if (!disposed) setError(error instanceof Error ? error.message : "Unable to load markets.");
      } finally {
        pending = false;
        if (!disposed) setLoading(false);
      }
    }
    const refreshIfVisible = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const interval = window.setInterval(refreshIfVisible, 10000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => { disposed = true; window.clearInterval(interval); document.removeEventListener("visibilitychange", refreshIfVisible); };
  }, []);

  const assets = [...new Set(markets.flatMap(m => [m.base, m.quote]))].sort();
  const quotes = [...new Set(markets.map(m => m.quote))].sort();
  const highlightQuote = quote || (quotes.includes("USDC") ? "USDC" : quotes[0]);
  const rows: MarketRow[] = markets.map(market => {
    const snapshot = stats[market.id];
    const price = snapshot?.last_price ?? market.last_trade_price;
    const change = snapshot?.open_24h && price != null && +snapshot.open_24h > 0 ? (+price - +snapshot.open_24h) / +snapshot.open_24h * 100 : null;
    return { market, price, change, stats: snapshot };
  });
  const active = rows.filter(row => row.market.enabled);
  const ranked = active.filter(row => row.market.quote === highlightQuote);
  const byVolume = ranked.filter(row => row.stats).sort((a, b) => +b.stats!.volume_24h_quote - +a.stats!.volume_24h_quote);
  const gainers = active.filter(row => row.change != null && row.change > 0).sort((a, b) => b.change! - a.change!);
  const losers = active.filter(row => row.change != null && row.change < 0).sort((a, b) => a.change! - b.change!);
  const search = query.trim().toUpperCase().replace(/[/_-]/g, "_");
  const matches = (row: MarketRow) => `${row.market.base}_${row.market.quote} ${assetName(row.market.base)} ${assetName(row.market.quote)}`.toUpperCase().includes(search);
  const compare = (a: MarketRow, b: MarketRow) => {
    if (sort.key === "name") return (sort.descending ? -1 : 1) * `${a.market.base}/${a.market.quote}`.localeCompare(`${b.market.base}/${b.market.quote}`);
    const value = (row: MarketRow) => sort.key === "price" ? row.price == null ? null : +row.price : sort.key === "change" ? row.change : row.stats ? +row.stats.volume_24h_quote : null;
    const first = value(a), second = value(b);
    if (first == null) return second == null ? 0 : 1;
    if (second == null) return -1;
    return (sort.descending ? -1 : 1) * (first - second);
  };
  const visible = rows.filter(row => (!asset || row.market.base === asset || row.market.quote === asset) && (!quote || row.market.quote === quote) && matches(row)).sort(compare);
  const assetRows = assets.map(symbol => {
    const pairs = rows.filter(row => (row.market.base === symbol || row.market.quote === symbol) && (!quote || row.market.quote === quote));
    const reference = pairs.filter(row => row.market.base === symbol).sort((a, b) => Number(b.market.enabled) - Number(a.market.enabled) || Number(b.market.quote === highlightQuote) - Number(a.market.quote === highlightQuote) || a.market.quote.localeCompare(b.market.quote))[0];
    return { symbol, pairs, reference };
  }).filter(item => item.pairs.length && (`${item.symbol} ${assetName(item.symbol)}`.toUpperCase().includes(search) || item.pairs.some(matches))).sort((a, b) => sort.key === "name" ? (sort.descending ? -1 : 1) * a.symbol.localeCompare(b.symbol) : a.reference && b.reference ? compare(a.reference, b.reference) : a.reference ? -1 : b.reference ? 1 : 0);
  const sortBy = (key: Sort) => setSort(previous => ({ key, descending: previous.key === key ? !previous.descending : key !== "name" }));
  const showMarkets = (symbol: string) => { setView("markets"); setAsset(symbol); setQuery(""); };
  const resultCount = view === "markets" ? visible.length : assetRows.length;
  const sortHeading = (key: Sort, label: string) => <th aria-sort={sort.key === key ? sort.descending ? "descending" : "ascending" : "none"}><button className={sort.key === key ? "is-sorted" : ""} onClick={() => sortBy(key)}>{label}<ArrowDownUp size={12} /></button></th>;

  return <main className="terminal-shell directory-shell">
    <header className="topbar">
      <Link href="/" className="brand-link" aria-label="ASTRA markets"><Brand /></Link>
      <MarketNavigation active="markets" />
      <div className="topbar-right"><ThemeToggle /></div>
    </header>
    <div className="market-directory">
      <section className="directory-heading">
        <div><h1>Market overview</h1><p>Your view of the market. Every asset, every pair.</p></div>
        <span className={`directory-feed ${error ? "feed-error" : ""}`}><i />{loading ? "Connecting to markets" : error ? "Connection interrupted" : "Updates every 10s"}</span>
      </section>
      {error && <p className="markets-error" role="alert">Market data unavailable. Retrying automatically.</p>}
      <section className="market-highlights" aria-label="Market highlights">
        <div className="market-highlight market-at-glance"><div className="highlight-heading"><h2>Exchange at a glance</h2><span>Spot</span></div><div className="exchange-counts"><div><strong>{loading ? "—" : assets.length}</strong><span>Listed assets</span></div><div><strong>{loading ? "—" : markets.length}</strong><span>Trading pairs</span></div></div><div className="exchange-availability"><span className="availability-dot" />{loading ? "Loading exchange activity…" : `${active.length} markets available to trade`}<ArrowUpRight size={14} /></div></div>
        <Highlight title="Top volume" note={highlightQuote ?? "24h"} rows={byVolume.slice(0, 3)} loading={loading} metric="volume" empty="Volume data is not available yet." />
        <Highlight title="Top gainers" note="24h" rows={gainers.slice(0, 3)} loading={loading} empty="No markets are up over 24h." />
        <Highlight title="Top losers" note="24h" rows={losers.slice(0, 3)} loading={loading} empty="No markets are down over 24h." />
      </section>
      <section className="directory-list" aria-label="Browse the exchange">
        <div className="directory-controls">
          <div className="directory-tabs" role="tablist" aria-label="Market views">
            {([ ["markets", "Markets", markets.length], ["assets", "Assets", assets.length] ] as const).map(([tab, label, count]) => <button key={tab} id={`${tab}-view`} role="tab" aria-selected={view === tab} aria-controls="directory-results" onClick={() => { setView(tab); setAsset(""); }} className={view === tab ? "active" : ""}>{label}<span>{loading ? "—" : count}</span></button>)}
          </div>
          <label className="directory-search"><Search size={18} /><input aria-label="Search markets" placeholder="Search assets or pairs" value={query} onChange={event => setQuery(event.target.value)} />{query && <button aria-label="Clear search" onClick={() => setQuery("")}><X size={14} /></button>}</label>
        </div>
        <div className="directory-filters" aria-label="Quote currency"><button aria-pressed={!quote} onClick={() => setQuote("")}>All</button>{quotes.map(symbol => <button key={symbol} aria-pressed={quote === symbol} onClick={() => setQuote(symbol)}>{symbol}</button>)}{asset && <button className="selected-asset" onClick={() => setAsset("")} aria-label={`Clear ${asset} asset filter`}>{asset}<X size={12} /></button>}<span>Spot trading</span></div>
        <div id="directory-results" role="tabpanel" aria-labelledby={`${view}-view`}>
          <div className="directory-table-title"><div><h2>{view === "markets" ? "Spot markets" : "All assets"}</h2><p>{view === "markets" ? "Live prices and 24-hour activity across our trading pairs." : "Explore listed assets and the markets where they trade."}</p></div><span>{loading ? "" : `${resultCount} ${view === "markets" ? "pairs" : "assets"}`}</span></div>
          <div className="directory-table-scroll"><table className="directory-table"><thead><tr>{sortHeading("name", view === "markets" ? "Trading pair" : "Asset")}{sortHeading("price", "Price")}{sortHeading("change", "24h change")}{view === "markets" ? <><th>24h high / low</th>{sortHeading("volume", "24h volume")}</> : <><th>Reference pair</th><th>Markets</th></>}<th>Action</th></tr></thead><tbody>
            {view === "markets" ? visible.map(row => <tr key={row.market.id}>
              <td>{row.market.enabled ? <Link className="directory-identity" href={tradePath(row.market)}><AssetIcon symbol={row.market.base} /><span><strong>{row.market.base}<em> / {row.market.quote}</em></strong><small>{assetName(row.market.base)}</small></span></Link> : <div className="directory-identity"><AssetIcon symbol={row.market.base} /><span><strong>{row.market.base} / {row.market.quote}</strong><small>Trading paused</small></span></div>}</td>
              <td><strong>{number(row.price, priceDigits(row.market.price_tick))}</strong><small>{row.market.quote}</small></td><td className="directory-change"><Change value={row.change} /></td>
              <td><span>{number(row.stats?.high_24h, priceDigits(row.market.price_tick))}</span><small>{number(row.stats?.low_24h, priceDigits(row.market.price_tick))}</small></td>
              <td><span title={row.stats?.volume_24h_quote}>{volume(row.stats?.volume_24h_quote)}</span><small>{row.market.quote}</small></td>
              <td>{row.market.enabled ? <Link className="directory-action" href={tradePath(row.market)} aria-label={`Trade ${row.market.base}/${row.market.quote}`}>Trade<ArrowUpRight size={15} /></Link> : <span className="directory-muted">Paused</span>}</td>
            </tr>) : assetRows.map(({ symbol, pairs, reference }) => <tr key={symbol}>
              <td><button className="directory-identity asset-market-button" onClick={() => showMarkets(symbol)}><AssetIcon symbol={symbol} /><span><strong>{symbol}</strong><small>{assetName(symbol)}</small></span></button></td>
              <td><strong>{reference ? number(reference.price, priceDigits(reference.market.price_tick)) : "—"}</strong><small>{reference?.market.quote ?? "Quote asset"}</small></td><td className="directory-change"><Change value={reference?.change ?? null} /></td>
              <td>{reference ? <span>{reference.market.base}<span className="directory-muted"> / {reference.market.quote}</span></span> : <span className="directory-muted">—</span>}</td><td>{pairs.length}<small>{pairs.length === 1 ? "pair" : "pairs"}</small></td>
              <td><button className="directory-action" onClick={() => showMarkets(symbol)}>Markets<ChevronRight size={15} /></button></td>
            </tr>)}
          </tbody></table></div>
          {loading ? <div className="directory-empty" role="status">Loading markets…</div> : !resultCount && <div className="directory-empty"><Search size={24} /><strong>{error ? "Market data is unavailable" : !markets.length ? "Markets are on their way" : "No results found"}</strong><span>{error ? "We’ll reconnect automatically." : !markets.length ? "Listed assets and pairs will appear here." : "Try another asset, pair, or quote currency."}</span>{(query || quote || asset) && <button onClick={() => { setQuery(""); setQuote(""); setAsset(""); }}>Clear filters</button>}</div>}
          <footer className="directory-footer"><span>Prices and volumes are shown in each pair’s quote currency.</span><span>24-hour rolling statistics</span></footer>
        </div>
      </section>
    </div>
  </main>;
}

function Highlight({ title, note, rows, loading, metric = "change", empty }: { title: string; note: string; rows: MarketRow[]; loading: boolean; metric?: "volume" | "change"; empty: string }) {
  return <div className="market-highlight"><div className="highlight-heading"><h2>{title}</h2><span>{note}</span></div><div className="highlight-rows">{rows.map(row => <Link key={row.market.id} href={tradePath(row.market)} className="highlight-row"><span className="highlight-identity"><AssetIcon symbol={row.market.base} /><span>{row.market.base}<small>{row.market.quote}</small></span></span><span className="highlight-price">{number(row.price, priceDigits(row.market.price_tick))}</span><span className="highlight-value">{metric === "volume" ? volume(row.stats?.volume_24h_quote) : <Change value={row.change} />}</span></Link>)}{!rows.length && <div className="highlight-empty">{loading ? <><i /><i /><i /></> : empty}</div>}</div></div>;
}
