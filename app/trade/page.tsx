import { redirect } from "next/navigation";
import { DEFAULT_PAIR } from "@/lib/markets";

export default function TradeIndex() {
  redirect(`/trade/${DEFAULT_PAIR}`);
}
