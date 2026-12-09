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
    <div className="wrap pt-20 pb-10 space-y-10">
      <section className="max-w-2xl mx-auto text-center">
        <span className="eyebrow">The Wallet Check</span>
        <h1 className="mt-4 text-[40px] md:text-[56px] leading-[1.02]">How many of your tokens are in the <span className="accent-word">graveyard</span>?</h1>
        <p className="text-ink/60 mt-4 text-[15px]">
          Connect a Solana wallet and sign a message to prove it&apos;s yours, or paste any address. We look at the tokens it traded
          and holds, mark each one alive or dead with the same rule as the survival chart, and add up what the dead ones cost.
        </p>
        <div className="mt-8 flex flex-wrap justify-center items-center gap-2">
          <WalletMultiButton style={{ background: "#000", color: "#fff", height: 44, borderRadius: 999, fontSize: 14, fontWeight: 500, padding: "0 22px", fontFamily: "inherit" }} />
          {publicKey ? (
            <button
              onClick={runSigned}
              disabled={busy || !signMessage}
              className="pill pill-light disabled:opacity-50"
            >
              {busy ? "Checking…" : "Sign and check my wallet"}
            </button>
          ) : null}
        </div>
        <form onSubmit={runPasted} className="mt-4 flex gap-2 p-1.5 rounded-full bg-panel">
          <input
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            placeholder="…or paste a wallet address"
            className="flex-1 bg-transparent px-4 py-2 text-sm font-mono outline-none"
          />
          <button disabled={busy || !addr.trim()} className="pill pill-dark disabled:opacity-50">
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
          className="pill pill-dark !h-8 !px-4 text-[12px]"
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
      <div className="panel p-3 overflow-x-auto">
        <table className="w-full text-sm num">
          <thead className="text-xs text-muted text-left">
            <tr>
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
              <tr key={x.mint} className="border-t border-line">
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
    <div className="panel px-5 py-4">
      <div className="text-[12px] text-muted">{k}</div>
      <div className={`text-[26px] tracking-[-0.03em] mt-1 ${tone === "dead" ? "text-accent" : tone === "alive" ? "text-alive" : ""}`}>{v}</div>
    </div>
  );
}
