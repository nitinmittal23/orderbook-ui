import Link from "next/link";
import { DEFAULT_PAIR } from "@/lib/markets";

export function MarketNavigation({ active }: { active: "markets" | "spot" }) {
  return <nav aria-label="Main navigation">
    <Link href="/" className={active === "markets" ? "nav-active" : undefined} aria-current={active === "markets" ? "page" : undefined}>Markets</Link>
    <Link href={`/trade/${DEFAULT_PAIR}`} className={active === "spot" ? "nav-active" : undefined} aria-current={active === "spot" ? "page" : undefined}>Spot</Link>
  </nav>;
}
