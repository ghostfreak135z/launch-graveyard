import "server-only";
import { cg } from "./cg";
import { isAlive } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

const SKIP = new Set([
  "11111111111111111111111111111111",
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

export interface WalletRow {
  mint: string;
  symbol: string;
  name: string;
  launchpad: string | null;
  status: "alive" | "dead";
  graduated: boolean | null;
  liq: number;
  vol: number;
  holdingUsd: number | null;
  boughtUsd: number;
  realized: number;
  unrealized: number;
}

export interface WalletReport {
  address: string;
  rows: WalletRow[];
  totals: {
    traded: number;
    launchpadTokens: number;
    dead: number;
    deadLaunchpad: number;
    pnlDead: number;
    pnlAlive: number;
    boughtDead: number;
  };
}

function launchpadOf(mint: string, lp: any, dexes: string[]): string | null {
  for (const d of dexes) {
    if (d === "pump-fun" || d === "pumpswap") return "pump.fun";
    if (d === "raydium-launchlab") return "LetsBonk (Raydium LaunchLab)";
    if (d === "meteora-dbc") return "Meteora DBC";
    if (d === "boop-fun") return "Boop";
  }
  if (mint.endsWith("pump")) return "pump.fun";
  if (mint.endsWith("bonk")) return "LetsBonk (Raydium LaunchLab)";
  return lp ? "Other launchpad" : null;
}

export async function walletReport(address: string): Promise<WalletReport> {
  const [pnl, bal] = await Promise.all([
    cg<any>(`/onchain/wallets/${address}/pnl`, { networks: "solana", per_page: 150, sort: "total_buy_usd_desc" }, { revalidate: 900 }).catch(() => null),
    cg<any>(`/onchain/wallets/${address}/balances`, { networks: "solana" }, { revalidate: 900 }).catch(() => null),
  ]);
  const stats: any[] = pnl?.data?.attributes?.token_stats || [];
  const balances: any[] = bal?.data?.attributes?.balances || [];
  const byMint = new Map<string, Partial<WalletRow>>();
  for (const s of stats) {
    if (SKIP.has(s.address)) continue;
    byMint.set(s.address, {
      mint: s.address,
      symbol: s.symbol,
      name: s.name,
      boughtUsd: Number(s.total_buy_usd || 0),
      realized: Number(s.realized_pnl_usd || 0),
      unrealized: Number(s.unrealized_pnl_usd || 0),
      holdingUsd: null,
    });
  }
  for (const b of balances) {
    if (SKIP.has(b.address)) continue;
    const r: Partial<WalletRow> = byMint.get(b.address) ?? { mint: b.address, symbol: b.symbol, name: b.name, boughtUsd: 0, realized: 0, unrealized: 0 };
    r.holdingUsd = b.value_usd != null ? Number(b.value_usd) : null;
    byMint.set(b.address, r);
  }
  const mints = [...byMint.keys()].slice(0, 180);
  const chunks: string[][] = [];
  for (let i = 0; i < mints.length; i += 30) chunks.push(mints.slice(i, i + 30));
  const multi = await Promise.all(
    chunks.map((c) =>
      cg<any>(`/onchain/networks/solana/tokens/multi/${c.join(",")}`, { include: "top_pools" }, { revalidate: 900 }).catch(() => null),
    ),
  );
  const poolDex = new Map<string, string>();
  for (const m of multi) for (const p of m?.included || []) poolDex.set(p.id, p.relationships?.dex?.data?.id);
  const rows: WalletRow[] = [];
  for (const m of multi)
    for (const t of m?.data || []) {
      const a = t.attributes;
      const base = byMint.get(a.address);
      if (!base) continue;
      const dexes = (t.relationships?.top_pools?.data || []).map((p: any) => poolDex.get(p.id)).filter(Boolean);
      const liq = Number(a.total_reserve_in_usd || 0);
      const vol = Number(a.volume_usd?.h24 || 0);
      rows.push({
        mint: a.address,
        symbol: base.symbol || a.symbol,
        name: base.name || a.name,
        launchpad: launchpadOf(a.address, a.launchpad_details, dexes),
        status: isAlive({ liq, vol }) ? "alive" : "dead",
        graduated: a.launchpad_details ? !!a.launchpad_details.completed : null,
        liq,
        vol,
        holdingUsd: base.holdingUsd ?? null,
        boughtUsd: base.boughtUsd ?? 0,
        realized: base.realized ?? 0,
        unrealized: base.unrealized ?? 0,
      });
    }
  rows.sort((x, y) => y.boughtUsd - x.boughtUsd);
  const dead = rows.filter((r) => r.status === "dead");
  const pnl0 = (r: WalletRow) => r.realized + r.unrealized;
  return {
    address,
    rows,
    totals: {
      traded: rows.length,
      launchpadTokens: rows.filter((r) => r.launchpad).length,
      dead: dead.length,
      deadLaunchpad: dead.filter((r) => r.launchpad).length,
      pnlDead: dead.reduce((s, r) => s + pnl0(r), 0),
      pnlAlive: rows.filter((r) => r.status === "alive").reduce((s, r) => s + pnl0(r), 0),
      boughtDead: dead.reduce((s, r) => s + r.boughtUsd, 0),
    },
  };
}
