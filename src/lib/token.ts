import "server-only";
import { cg } from "./cg";
import { DEFAULT_RULE, isAlive } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface TokenReport {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  launchpad: string | null;
  createdAt: string | null;
  liq: number;
  vol: number;
  fdv: number | null;
  priceUsd: number | null;
  launch: { completed: boolean; graduation: number | null; completedAt: string | null; migratedPool: string | null } | null;
  gt: number | null;
  holders: number | null;
  top10: number | null;
  mintAuth: string | null;
  freezeAuth: string | null;
  socials: { label: string; href: string }[];
  topPool: { address: string; name: string; dex: string; liq: number } | null;
  candles: { t: number; c: number; v: number }[];
  candleUnit: "day" | "4h";
  holdersSeries: { t: string; n: number }[];
  topHolders: { address: string; label: string | null; pct: number }[];
  verdict: { label: string; tone: "alive" | "dead" | "pending"; reasons: string[] };
}

const LAUNCHPAD_NAMES: Record<string, string> = {
  "pump-fun": "pump.fun",
  "raydium-launchlab": "LetsBonk (Raydium LaunchLab)",
  "meteora-dbc": "Meteora DBC",
  "boop-fun": "Boop",
};

export async function tokenReport(mint: string): Promise<TokenReport | null> {
  const base = `/onchain/networks/solana/tokens/${mint}`;
  const tok = await cg<any>(base, { include: "top_pools" }, { revalidate: 300 }).catch(() => null);
  if (!tok?.data) return null;
  const a = tok.data.attributes;
  let pools: any[] = tok.included || [];
  if (!pools.length) {
    // Dead tokens often have no "top pools" left; list every pool for the token instead.
    const all = await cg<any>(`${base}/pools`, { include: "dex" }, { revalidate: 900 }).catch(() => null);
    pools = all?.data || [];
  }
  const top = pools
    .map((p) => ({
      address: p.attributes.address as string,
      name: p.attributes.name as string,
      dex: p.relationships?.dex?.data?.id as string,
      liq: Number(p.attributes.reserve_in_usd || 0),
      created: p.attributes.pool_created_at as string,
    }))
    .sort((x, y) => y.liq - x.liq);
  const launchPoolDex = top.find((p) => LAUNCHPAD_NAMES[p.dex])?.dex;

  const [info, holdersChart, topHolders] = await Promise.all([
    cg<any>(`${base}/info`, {}, { revalidate: 3600 }).catch(() => null),
    cg<any>(`${base}/holders_chart`, { days: 30 }, { revalidate: 3600 }).catch(() => null),
    cg<any>(`${base}/top_holders`, {}, { revalidate: 3600 }).catch(() => null),
  ]);
  const i = info?.data?.attributes ?? {};
  const gtCat: string | undefined = (i.gt_category_ids || []).find((c: string) => LAUNCHPAD_NAMES[c]);
  const launchpad = LAUNCHPAD_NAMES[gtCat || launchPoolDex || ""] ?? null;

  const chartPool = a.launchpad_details?.migrated_destination_pool_address || top[0]?.address || null;
  const oldest = top.map((p) => Date.parse(p.created)).filter(Number.isFinite).sort()[0];
  const young = oldest ? Date.now() - oldest < 10 * 86400e3 : false;
  let candles: TokenReport["candles"] = [];
  if (chartPool) {
    const o = await cg<any>(
      `/onchain/networks/solana/pools/${chartPool}/ohlcv/${young ? "hour" : "day"}`,
      young ? { aggregate: 4, limit: 90 } : { limit: 90 },
      { revalidate: 900 },
    ).catch(() => null);
    candles = ((o?.data?.attributes?.ohlcv_list as number[][]) || [])
      .map((c) => ({ t: c[0], c: c[4], v: c[5] }))
      .reverse();
  }

  const liq = Number(a.total_reserve_in_usd || 0);
  const vol = Number(a.volume_usd?.h24 || 0);
  const holdersSeries: TokenReport["holdersSeries"] = (holdersChart?.data?.attributes?.token_holders_list || []).map(
    (x: [string, number]) => ({ t: x[0], n: x[1] }),
  );
  const lp = a.launchpad_details;
  const alive = isAlive({ liq, vol });
  const reasons: string[] = [];
  reasons.push(`Liquidity across all pools is $${Math.round(liq).toLocaleString()} (rule: at least $${DEFAULT_RULE.minLiq.toLocaleString()}).`);
  reasons.push(`24h volume is $${Math.round(vol).toLocaleString()} (rule: at least $${DEFAULT_RULE.minVol.toLocaleString()}).`);
  if (candles.length) {
    const peak = candles.reduce((m, c) => (c.c > m.c ? c : m), candles[0]);
    const last = candles[candles.length - 1];
    if (peak.c > 0 && last.c < peak.c) reasons.push(`Price is ${Math.round((1 - last.c / peak.c) * 100)}% below its highest close in this chart.`);
    const active = candles.filter((c) => c.v >= 100);
    if (active.length) {
      const days = Math.floor((Date.now() / 1000 - active[active.length - 1].t) / 86400);
      if (days >= 1) reasons.push(`Last candle with $100+ volume was ${days} day${days === 1 ? "" : "s"} ago.`);
    }
  }
  if (holdersSeries.length > 1) {
    const peakH = Math.max(...holdersSeries.map((h) => h.n));
    const nowH = holdersSeries[holdersSeries.length - 1].n;
    if (peakH > nowH) reasons.push(`Holders fell from ${peakH.toLocaleString()} to ${nowH.toLocaleString()}.`);
  }
  let verdict: TokenReport["verdict"];
  if (alive) verdict = { label: "Alive", tone: "alive", reasons };
  else if (lp && !lp.completed && liq < DEFAULT_RULE.minLiq && vol < DEFAULT_RULE.minVol)
    verdict = { label: "Died on the bonding curve", tone: "dead", reasons: [`Reached ${Number(lp.graduation_percentage || 0).toFixed(1)}% of its bonding curve and never graduated.`, ...reasons] };
  else if (lp?.completed) verdict = { label: "Graduated, then died", tone: "dead", reasons };
  else verdict = { label: "Dead", tone: "dead", reasons };

  const socials: TokenReport["socials"] = [];
  for (const w of i.websites || []) socials.push({ label: "Website", href: w });
  if (i.twitter_handle) socials.push({ label: "X", href: `https://x.com/${i.twitter_handle}` });
  if (i.telegram_handle) socials.push({ label: "Telegram", href: `https://t.me/${i.telegram_handle}` });

  return {
    mint,
    name: a.name,
    symbol: a.symbol,
    image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    launchpad,
    createdAt: oldest ? new Date(oldest).toISOString() : null,
    liq,
    vol,
    fdv: a.fdv_usd ? Number(a.fdv_usd) : null,
    priceUsd: a.price_usd ? Number(a.price_usd) : null,
    launch: lp
      ? { completed: !!lp.completed, graduation: lp.graduation_percentage ?? null, completedAt: lp.completed_at, migratedPool: lp.migrated_destination_pool_address }
      : null,
    gt: i.gt_score ?? null,
    holders: i.holders?.count ?? null,
    top10: i.holders?.distribution_percentage?.top_10 != null ? Number(i.holders.distribution_percentage.top_10) : null,
    mintAuth: i.mint_authority && i.mint_authority !== "no" ? String(i.mint_authority) : null,
    freezeAuth: i.freeze_authority && i.freeze_authority !== "no" ? String(i.freeze_authority) : null,
    socials: socials.slice(0, 4),
    topPool: top[0] ? { address: top[0].address, name: top[0].name, dex: top[0].dex, liq: top[0].liq } : null,
    candles,
    candleUnit: young ? "4h" : "day",
    holdersSeries,
    topHolders: (topHolders?.data?.attributes?.holders || []).slice(0, 10).map((h: any) => ({
      address: h.address,
      label: h.label,
      pct: Number(h.percentage),
    })),
    verdict,
  };
}
