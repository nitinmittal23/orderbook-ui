import { redirect } from "next/navigation";
import { TradingTerminal } from "@/components/TradingTerminal";

export default async function TradePage({ params }: { params: Promise<{ pair: string }> }) {
  const { pair } = await params;
  const canonical = pair.replaceAll("-", "_").toUpperCase();
  if (pair !== canonical) redirect(`/trade/${encodeURIComponent(canonical)}`);
  return <TradingTerminal key={canonical} pair={canonical} />;
}
