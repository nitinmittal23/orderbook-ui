"use client";

import { ArrowLeft, CheckCircle2, Database, Landmark, UserPlus, WalletCards, XCircle } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

type Notice = { ok: boolean; text: string } | null;
type Submit = (event: FormEvent<HTMLFormElement>, name: string, path: string, body: object) => Promise<void>;

export function AdminConsole() {
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, name: string, path: string, body: object) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(name); setNotice(null);
    try {
      await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
      setNotice({ ok: true, text: `${name} completed successfully.` });
      form.reset();
    } catch (error) { setNotice({ ok: false, text: error instanceof Error ? error.message : `${name} failed.` }); }
    finally { setBusy(null); }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header"><Brand /><div className="admin-header-actions"><ThemeToggle /><Link href="/"><ArrowLeft size={16} /> Back to exchange</Link></div></header>
      <section className="admin-hero"><span className="eyebrow">Internal operations</span><h1>Exchange control room</h1><p>Set up assets, trading pairs, accounts, and deposits for ASTRA.</p></section>
      {notice && <div className={`admin-notice ${notice.ok ? "ok" : "error"}`}>{notice.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}{notice.text}</div>}
      <div className="admin-grid">
        <AdminCard icon={<Database />} step="01" title="Add asset" copy="Register an asset and its immutable atomic precision."><AssetForm busy={busy} submit={submit} /></AdminCard>
        <AdminCard icon={<Landmark />} step="02" title="Add market" copy="Open a base/quote pair with its trading increments."><MarketForm busy={busy} submit={submit} /></AdminCard>
        <AdminCard icon={<UserPlus />} step="03" title="Create user" copy="Create a trading identity before crediting funds."><UserForm busy={busy} submit={submit} /></AdminCard>
        <AdminCard icon={<WalletCards />} step="04" title="Add deposit" copy="Credit an asset to a user's available balance."><DepositForm busy={busy} submit={submit} /></AdminCard>
      </div>
      <footer className="admin-footer"><span>ASTRA operations console</span><span>Authorization intentionally deferred for local development</span></footer>
    </main>
  );
}

function AdminCard({ icon, step, title, copy, children }: { icon: React.ReactNode; step: string; title: string; copy: string; children: React.ReactNode }) { return <section className="admin-card"><div className="admin-card-top"><span className="admin-icon">{icon}</span><b>{step}</b></div><h2>{title}</h2><p>{copy}</p>{children}</section>; }
function Field({ label, name, placeholder, type = "text" }: { label: string; name: string; placeholder?: string; type?: string }) { return <label className="admin-field"><span>{label}</span><input name={name} type={type} placeholder={placeholder} required /></label>; }
function SubmitButton({ busy, name }: { busy: string | null; name: string }) { return <button className="admin-submit" disabled={busy !== null}>{busy === name ? "Working…" : name}</button>; }
function AssetForm({ busy, submit }: { busy: string | null; submit: Submit }) { return <form className="admin-form" onSubmit={e => { const d = new FormData(e.currentTarget); submit(e, "Add asset", "/admin/assets", { symbol: d.get("symbol"), name: d.get("name"), decimals: Number(d.get("decimals")) }); }}><div className="field-pair"><Field label="Symbol" name="symbol" placeholder="ETH" /><Field label="Decimals" name="decimals" type="number" placeholder="18" /></div><Field label="Display name" name="name" placeholder="Ethereum" /><SubmitButton busy={busy} name="Add asset" /></form>; }
function MarketForm({ busy, submit }: { busy: string | null; submit: Submit }) { return <form className="admin-form" onSubmit={e => { const d = new FormData(e.currentTarget); submit(e, "Add market", "/admin/markets", { base: d.get("base"), quote: d.get("quote"), price_tick: d.get("price_tick"), quantity_step: d.get("quantity_step") }); }}><div className="field-pair"><Field label="Base" name="base" placeholder="ETH" /><Field label="Quote" name="quote" placeholder="USDC" /></div><div className="field-pair"><Field label="Price tick" name="price_tick" placeholder="0.01" /><Field label="Quantity step" name="quantity_step" placeholder="0.0001" /></div><SubmitButton busy={busy} name="Add market" /></form>; }
function UserForm({ busy, submit }: { busy: string | null; submit: Submit }) { return <form className="admin-form" onSubmit={e => { const d = new FormData(e.currentTarget); submit(e, "Create user", "/users", { display_name: d.get("display_name"), email: d.get("email") }); }}><Field label="Display name" name="display_name" placeholder="Alice" /><Field label="Email" name="email" type="email" placeholder="alice@example.com" /><SubmitButton busy={busy} name="Create user" /></form>; }
function DepositForm({ busy, submit }: { busy: string | null; submit: Submit }) { return <form className="admin-form" onSubmit={e => { const d = new FormData(e.currentTarget); submit(e, "Add deposit", `/admin/users/${d.get("user_id")}/deposits`, { asset: d.get("asset"), amount: d.get("amount"), reference_id: d.get("reference_id") }); }}><div className="field-pair"><Field label="User ID" name="user_id" placeholder="1" /><Field label="Asset" name="asset" placeholder="USDC" /></div><Field label="Amount" name="amount" placeholder="10000" /><Field label="Reference ID" name="reference_id" placeholder="manual-deposit-001" /><SubmitButton busy={busy} name="Add deposit" /></form>; }
