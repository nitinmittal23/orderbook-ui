import type { CSSProperties } from "react";

const identities: Record<string, { name: string; color: string; glyph: string }> = {
  ETH: { name: "Ethereum", color: "#7987db", glyph: "Ξ" },
  BTC: { name: "Bitcoin", color: "#f7931a", glyph: "₿" },
  POL: { name: "Polygon", color: "#8247e5", glyph: "P" },
  USDC: { name: "USD Coin", color: "#2775ca", glyph: "$" },
  USDT: { name: "Tether", color: "#26a17b", glyph: "₮" },
  SOL: { name: "Solana", color: "#7969da", glyph: "≋" },
  BNB: { name: "BNB", color: "#c99400", glyph: "◇" },
};
export const assetName = (symbol: string) => identities[symbol]?.name ?? symbol;

export function AssetIcon({ symbol }: { symbol: string }) {
  const identity = identities[symbol];
  return <span className="asset-icon" style={{ "--asset-color": identity?.color ?? "#536b83" } as CSSProperties} aria-hidden="true">
    {symbol === "ETH" ? <svg viewBox="0 0 24 24" fill="none"><path d="m12 2 6 10-6 3.5L6 12 12 2Z" fill="white" opacity=".9"/><path d="m12 2 6 10-6 3.5V2Z" fill="white" opacity=".4"/><path d="m6 13.5 6 8.5 6-8.5-6 3.5-6-3.5Z" fill="white"/></svg> : identity?.glyph ?? symbol.slice(0, 1)}
  </span>;
}
