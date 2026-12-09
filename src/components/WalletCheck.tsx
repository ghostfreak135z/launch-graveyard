"use client";

import { useMemo, useState } from "react";
import bs58 from "bs58";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { WalletModalProvider, WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import Link from "next/link";
import { Attribution, OursNote } from "./Attribution";
import type { WalletReport } from "@/lib/wallet";

const usd = (x: number | null | undefined, sign = false) => {
  if (x == null) return "–";
  if (Math.abs(x) < 0.5) return "$0";
  const s = sign && x > 0 ? "+" : x < 0 ? "-" : "";
  const a = Math.abs(x);
  return `${s}$${a >= 1e6 ? (a / 1e6).toFixed(2) + "M" : a >= 1e3 ? (a / 1e3).toFixed(1) + "k" : a.toFixed(0)}`;
};

export function WalletCheck() {
  // Wallets that follow the Wallet Standard (Phantom, Solflare, Backpack) register themselves, so no adapter list is needed.
  const wallets = useMemo(() => [], []);
  return (
    <ConnectionProvider endpoint={process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.mainnet-beta.solana.com"}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <Inner />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

type Result = WalletReport & { verified: boolean };

function Inner() {
  const { publicKey, signMessage } = useWallet();
  const [addr, setAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);

  async function runPasted(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`/api/wallet?address=${encodeURIComponent(addr.trim())}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed");
      setRes(j);
    } catch (e) {
      setErr(String((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  async function runSigned() {
    if (!publicKey || !signMessage) return;
    setBusy(true);
    setErr(null);
    try {
      const address = publicKey.toBase58();
      const message = `Launch Graveyard wallet check\n\nSign to prove you own this wallet. This is not a transaction and costs nothing.\n\nWallet: ${address}\nIssued at: ${new Date().toISOString()}`;
      const sig = await signMessage(new TextEncoder().encode(message));
      const r = await fetch("/api/wallet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, message, signature: bs58.encode(sig) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed");
      setRes(j);
    } catch (e) {
      setErr(String((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="max-w-2xl">
        <p className="text-xs uppercase tracking-[0.2em] text-accent">Wallet check</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">How many of your tokens are in the graveyard?</h1>
        <p className="text-muted mt-3 text-sm">
          Connect a Solana wallet and sign a message to prove it&apos;s yours, or paste any address. We look at the tokens it traded
          and holds, mark each one alive or dead with the same rule as the survival chart, and add up what the dead ones cost.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <WalletMultiButton style={{ background: "#c9b37e", color: "#000", height: 40, borderRadius: 8, fontSize: 14 }} />
          {publicKey ? (
            <button
              onClick={runSigned}
              disabled={busy || !signMessage}
              className="border border-line rounded-lg px-4 h-10 text-sm hover:border-accent disabled:opacity-50"
            >
              {busy ? "Checking…" : "Sign and check my wallet"}
            </button>
          ) : null}
        </div>
        <form onSubmit={runPasted} className="mt-4 flex gap-2">
          <input
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            placeholder="…or paste a wallet address"
            className="flex-1 bg-panel border border-line rounded-md px-3 py-2 text-sm font-mono"
          />
          <button disabled={busy || !addr.trim()} className="border border-line rounded-md px-4 text-sm hover:border-accent disabled:opacity-50">
            {busy ? "Checking…" : "Check"}
          </button>
        </form>
        {err ? <p className="text-dead text-sm mt-2">{err}</p> : null}
      </section>
      {res ? <Report r={res} /> : null}
    </div>
  );
}

function Report({ r }: { r: Result }) {
  const t = r.totals;
  const share = t.traded ? t.dead / t.traded : 0;
  const shareText = `${t.dead} of the ${t.traded} tokens my wallet traded are dead. PnL on the dead ones: ${usd(t.pnlDead, true)}. Check yours on Launch Graveyard (data from @coingecko API).`;
  return (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4 num">
        <Stat k="Tokens traded or held" v={String(t.traded)} />
        <Stat k="Dead now" v={`${t.dead} (${Math.round(share * 100)}%)`} tone="dead" />
        <Stat k="PnL on dead tokens" v={usd(t.pnlDead, true)} tone={t.pnlDead < 0 ? "dead" : "alive"} />
        <Stat k="PnL on survivors" v={usd(t.pnlAlive, true)} tone={t.pnlAlive < 0 ? "dead" : "alive"} />
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span className="font-mono">{r.address}</span>
        {r.verified ? (
          <span className="chip text-alive border-alive/40">ownership verified by signature</span>
        ) : (
          <span className="chip">not verified</span>
        )}
        <OursNote>alive / dead</OursNote>
        <a
          className="border border-line rounded-md px-3 py-1 hover:border-accent text-ink"
          target="_blank"
          rel="noreferrer"
          href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`}
        >
          Share my graveyard
        </a>
        <span className="ml-auto">
          <Attribution />
        </span>
      </div>
      <div className="panel overflow-x-auto">
        <table className="w-full text-sm num">
          <thead className="text-xs text-muted text-left">
            <tr className="border-b border-line">
              <th className="p-3 font-normal">Token</th>
              <th className="p-3 font-normal">Launchpad</th>
              <th className="p-3 font-normal">Status</th>
              <th className="p-3 font-normal text-right">Bought</th>
              <th className="p-3 font-normal text-right">Holding now</th>
              <th className="p-3 font-normal text-right">Realized PnL</th>
              <th className="p-3 font-normal text-right">Unrealized PnL</th>
              <th className="p-3 font-normal text-right">Liquidity</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.mint} className="border-b border-line/60">
                <td className="px-3 py-2">
                  <Link href={`/token/${x.mint}`} className="hover:text-accent">
                    {x.symbol}
                  </Link>{" "}
                  <span className="text-muted text-xs">{(x.name || "").slice(0, 24)}</span>
                </td>
                <td className="px-3 py-2 text-xs text-muted">{x.launchpad ?? "–"}</td>
                <td className={`px-3 py-2 ${x.status === "alive" ? "text-alive" : "text-dead"}`}>{x.status === "alive" ? "Alive" : "Dead"}</td>
                <td className="px-3 py-2 text-right">{usd(x.boughtUsd)}</td>
                <td className="px-3 py-2 text-right">{usd(x.holdingUsd)}</td>
                <td className={`px-3 py-2 text-right ${x.realized < 0 ? "text-dead" : ""}`}>{usd(x.realized, true)}</td>
                <td className={`px-3 py-2 text-right ${x.unrealized < 0 ? "text-dead" : ""}`}>{usd(x.unrealized, true)}</td>
                <td className="px-3 py-2 text-right text-muted">{usd(x.liq)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!r.rows.length ? <p className="p-4 text-sm text-muted">No token activity found for this wallet.</p> : null}
      </div>
      <p className="text-xs text-muted">
        Up to 150 tokens by amount bought, plus the wallet&apos;s 50 largest current holdings. PnL from CoinGecko&apos;s wallet PnL endpoint.
      </p>
    </section>
  );
}

function Stat({ k, v, tone }: { k: string; v: string; tone?: "alive" | "dead" }) {
  return (
    <div className="panel p-4">
      <div className="text-xs text-muted">{k}</div>
      <div className={`text-2xl mt-1 ${tone === "dead" ? "text-dead" : tone === "alive" ? "text-alive" : ""}`}>{v}</div>
    </div>
  );
}
