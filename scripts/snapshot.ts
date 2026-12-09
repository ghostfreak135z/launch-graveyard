/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Launch Graveyard snapshot job.
 *
 *   npm run snapshot          -> writes data/snapshot.json
 *
 * 1. Megafilter samples short time slices of launches on each Solana launchpad for every age day 0..6.
 *    (CoinGecko keeps nearly every launchpad pool for about 7 days, then drops most dead ones,
 *    so ages 0..6 are the window where a cohort is still complete.)
 * 2. tokens/multi checks each sampled token at token level: total liquidity, 24h volume, graduation.
 * 3. Token info on a sample of alive and dead tokens gives the traits comparison.
 * 4. Graduated-then-dead tokens get a post-mortem from their migrated pool's daily candles.
 *
 * Needs COINGECKO_API_KEY (Analyst plan or higher) in the environment or .env.local.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_RULE,
  isAlive,
  type LaunchpadCount,
  type LaunchpadId,
  type PostMortem,
  type SampledToken,
  type Snapshot,
  type Traits,
} from "../src/lib/types";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const KEY = process.env.COINGECKO_API_KEY;
if (!KEY) {
  console.error("COINGECKO_API_KEY is missing. Copy .env.example to .env.local and add your key.");
  process.exit(1);
}
const BASE = process.env.COINGECKO_API_BASE || "https://pro-api.coingecko.com/api/v3";
const OUT = process.env.SNAPSHOT_OUT || path.join("data", "snapshot.json");
const QUICK = process.argv.includes("--quick"); // fewer slices, for a fast first run

let calls = 0;
// Stay under the plan's 500 calls/minute: space requests at least 140 ms apart across all workers.
let nextSlot = 0;
async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + 140;
  if (wait) await sleep(wait);
}
async function get<T = any>(p: string, q: Record<string, string | number> = {}): Promise<T> {
  const u = new URL(BASE + p);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
  for (let attempt = 0; attempt < 6; attempt++) {
    await throttle();
    calls++;
    const r = await fetch(u, { headers: { accept: "application/json", "x-cg-pro-api-key": KEY! } }).catch(() => null);
    if (r && r.ok) return (await r.json()) as T;
    if (r && r.status >= 400 && r.status < 500 && r.status !== 429) {
      console.warn(`  ${r.status} on ${p}`);
      return { data: null } as T;
    }
    if (r) console.warn(`  ${r.status} on ${p.slice(0, 60)}, retrying`);
    await sleep(1500 * 2 ** attempt);
  }
  throw new Error(`failed after retries: ${p.slice(0, 80)}`);
}
// token info returns "yes" / "no" (or an address) for mint and freeze authority
const authoritySet = (v: unknown) => v != null && v !== "no" && v !== "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const k = i++;
        try {
          out[k] = await fn(items[k]);
        } catch (e) {
          console.warn(String(e));
          out[k] = null as R;
        }
      }
    }),
  );
  return out;
}

// slice width in hours, slices per age day, max pages per slice, max tokens checked per age day
const PLAN: Record<LaunchpadId, { w: number; S: number; pages: number; check: number }> = {
  "pump-fun": { w: 0.1, S: QUICK ? 2 : 12, pages: 12, check: QUICK ? 60 : 1500 },
  "meteora-dbc": { w: 1, S: QUICK ? 2 : 4, pages: 5, check: 150 },
  "raydium-launchlab": { w: 3, S: QUICK ? 2 : 4, pages: 5, check: 150 },
  "boop-fun": { w: 24, S: 1, pages: 3, check: 60 },
};
const AGES = [0, 1, 2, 3, 4, 5, 6];

interface RawPool {
  pool: string;
  mint: string;
  sym: string;
  t: number;
  lp: LaunchpadId;
  age: number;
}

async function sampleSlice(lp: LaunchpadId, age: number, hmin: number, hmax: number, pages: number) {
  const found: RawPool[] = [];
  for (let page = 1; page <= pages; page++) {
    const j = await get("/onchain/pools/megafilter", {
      networks: "solana",
      dexes: lp,
      pool_created_hour_min: hmin.toFixed(2),
      pool_created_hour_max: hmax.toFixed(2),
      sort: "pool_created_at_desc",
      page,
    });
    const d: any[] = j.data || [];
    for (const p of d) {
      const mint = String(p.relationships?.base_token?.data?.id || "").replace(/^solana_/, "");
      if (!mint) continue;
      found.push({
        pool: p.attributes.address,
        mint,
        sym: String(p.attributes.name || "").split(" / ")[0],
        t: Math.floor(Date.parse(p.attributes.pool_created_at) / 1000),
        lp,
        age,
      });
    }
    if (d.length < 20) return { found, complete: true };
  }
  return { found, complete: false };
}

function shuffle<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

async function main() {
  const started = Date.now();
  const counts: LaunchpadCount[] = [];
  const raw: RawPool[] = [];

  // 1. sample launches
  const jobs: { lp: LaunchpadId; age: number; hmin: number; hmax: number }[] = [];
  for (const [lp, cfg] of Object.entries(PLAN) as [LaunchpadId, (typeof PLAN)[LaunchpadId]][]) {
    for (const age of AGES) {
      const span = 24 - cfg.w;
      for (let s = 0; s < cfg.S; s++) {
        const base = age * 24 + (span * (s + Math.random())) / cfg.S;
        jobs.push({ lp, age, hmin: Math.max(base, 0.05), hmax: base + cfg.w });
      }
    }
  }
  const sliceResults = await pool(jobs, 6, async (j) => ({ j, r: await sampleSlice(j.lp, j.age, j.hmin, j.hmax, PLAN[j.lp].pages) }));
  for (const lp of Object.keys(PLAN) as LaunchpadId[]) {
    for (const age of AGES) {
      const rs = sliceResults.filter((x) => x && x.j.lp === lp && x.j.age === age);
      const complete = rs.filter((x) => x.r.complete);
      const pools = rs.reduce((n, x) => n + x.r.found.length, 0);
      const perHour = complete.length
        ? complete.reduce((n, x) => n + x.r.found.length, 0) / (complete.length * PLAN[lp].w)
        : pools / (rs.length * PLAN[lp].w); // lower bound when slices were capped
      counts.push({ lp, age, launchesPerDay: Math.round(perHour * 24), slices: rs.length, pools });
      const seen = new Set<string>();
      const uniq = rs.flatMap((x) => x.r.found).filter((p) => !seen.has(p.mint) && seen.add(p.mint));
      raw.push(...shuffle(uniq).slice(0, PLAN[lp].check));
    }
  }
  console.log(`sampled ${raw.length} launches in ${calls} calls`);

  // 2. token-level check, 30 per call
  const byMint = new Map<string, any>();
  const batches: string[][] = [];
  for (let i = 0; i < raw.length; i += 30) batches.push(raw.slice(i, i + 30).map((r) => r.mint));
  await pool(batches, 2, async (b) => {
    const j = await get(`/onchain/networks/solana/tokens/multi/${b.join(",")}`);
    for (const t of j.data || []) byMint.set(t.attributes.address, t.attributes);
  });
  const tokens: SampledToken[] = [];
  for (const r of raw) {
    const a = byMint.get(r.mint);
    if (!a) continue;
    tokens.push({
      m: r.mint,
      p: r.pool,
      s: (a.symbol || r.sym || "?").slice(0, 16),
      lp: r.lp,
      t: r.t,
      age: r.age,
      liq: Math.round(Number(a.total_reserve_in_usd || 0)),
      vol: Math.round(Number(a.volume_usd?.h24 || 0)),
      fdv: a.fdv_usd ? Math.round(Number(a.fdv_usd)) : null,
      grad: a.launchpad_details ? Boolean(a.launchpad_details.completed) : null,
      gp: a.launchpad_details?.graduation_percentage ?? null,
    });
  }
  console.log(`checked ${tokens.length} tokens, ${calls} calls so far`);

  // 3. traits on a sample of alive and dead tokens aged >= 1 day
  // Survivors are rare in a random sample, so also sweep the pools tokens migrate to after graduating
  // (PumpSwap for pump.fun, Meteora DAMM v2 for Meteora DBC) for tokens aged 1 to 7 days that pass the alive rule.
  const old = tokens.filter((t) => t.age >= 1);
  const sweep: SampledToken[] = [];
  for (const [dex, lp] of [["pumpswap", "pump-fun"], ["meteora-damm-v2", "meteora-dbc"]] as const) {
    const found: { mint: string; t: number }[] = [];
    for (let page = 1; page <= (QUICK ? 1 : 3); page++) {
      const j = await get("/onchain/pools/megafilter", {
        networks: "solana",
        dexes: dex,
        pool_created_hour_min: 24,
        pool_created_hour_max: 168,
        reserve_in_usd_min: DEFAULT_RULE.minLiq,
        h24_volume_usd_min: DEFAULT_RULE.minVol,
        sort: "pool_created_at_desc",
        page,
      });
      for (const p of j.data || [])
        found.push({ mint: String(p.relationships?.base_token?.data?.id || "").replace(/^solana_/, ""), t: Date.parse(p.attributes.pool_created_at) / 1000 });
      if ((j.data || []).length < 20) break;
    }
    const mints = [...new Set(found.map((f) => f.mint))].filter((m) => m && !byMint.has(m));
    for (let i = 0; i < mints.length; i += 30) {
      const j = await get(`/onchain/networks/solana/tokens/multi/${mints.slice(i, i + 30).join(",")}`);
      for (const t of j.data || []) {
        const a = t.attributes;
        if (!a.launchpad_details) continue; // not a launchpad token
        const ft = found.find((f) => f.mint === a.address)!;
        const tok: SampledToken = {
          m: a.address, p: "", s: String(a.symbol || "?").slice(0, 16), lp, t: Math.floor(ft.t),
          age: Math.floor((Date.now() / 1000 - ft.t) / 86400),
          liq: Math.round(Number(a.total_reserve_in_usd || 0)), vol: Math.round(Number(a.volume_usd?.h24 || 0)),
          fdv: a.fdv_usd ? Math.round(Number(a.fdv_usd)) : null, grad: Boolean(a.launchpad_details.completed),
          gp: a.launchpad_details.graduation_percentage ?? null,
        };
        if (isAlive(tok)) sweep.push(tok);
      }
    }
  }
  console.log(`survivor sweep found ${sweep.length} alive launchpad tokens`);
  const alive = shuffle([...old.filter((t) => isAlive(t)), ...sweep]).slice(0, QUICK ? 10 : 40);
  const dead = shuffle(old.filter((t) => !isAlive(t))).slice(0, QUICK ? 10 : 40);
  const traits = (
    await pool([...alive, ...dead], 4, async (t): Promise<Traits | null> => {
      const j = await get(`/onchain/networks/solana/tokens/${t.m}/info`);
      const a = j.data?.attributes;
      if (!a) return null;
      return {
        m: t.m,
        lp: t.lp,
        age: t.age,
        alive: isAlive(t),
        gt: a.gt_score ?? null,
        holders: a.holders?.count ?? null,
        top10: a.holders?.distribution_percentage?.top_10 != null ? Number(a.holders.distribution_percentage.top_10) : null,
        mintAuth: authoritySet(a.mint_authority),
        freezeAuth: authoritySet(a.freeze_authority),
        socials: Boolean((a.websites && a.websites.length) || a.twitter_handle || a.telegram_handle),
      };
    })
  ).filter(Boolean) as Traits[];

  // 4. post-mortems: graduated, now dead
  // Most graduated-then-dead tokens never got big, so look first at the ones that still traded heavily in the last
  // 24h (typical of a rug: volume spikes while liquidity is pulled), then a random handful.
  const gradDead = old.filter((t) => t.grad && !isAlive(t));
  const byVol = gradDead.slice().sort((a, b) => b.vol - a.vol).slice(0, QUICK ? 20 : 100);
  const fallen = [...byVol, ...shuffle(gradDead.filter((t) => !byVol.includes(t))).slice(0, QUICK ? 10 : 40)];
  const postMortems = (
    await pool(fallen, 4, async (t): Promise<PostMortem | null> => {
      const a = byMint.get(t.m);
      const migrated = a?.launchpad_details?.migrated_destination_pool_address || t.p;
      const o = await get(`/onchain/networks/solana/pools/${migrated}/ohlcv/hour`, { aggregate: 4, limit: 60 });
      const list: number[][] = o.data?.attributes?.ohlcv_list || [];
      if (!list.length) return null;
      const supply = Number(a?.normalized_total_supply || 0);
      let peak = list[0];
      for (const c of list) if (c[4] > peak[4]) peak = c; // highest close, so a single-trade wick doesn't count
      const last = list[0]; // newest first
      const active = list.filter((c) => c[5] >= 100);
      return {
        m: t.m,
        s: t.s,
        name: String(a?.name || t.s).slice(0, 40),
        lp: t.lp,
        t: t.t,
        pool: migrated,
        peakFdv: supply ? Math.round(peak[4] * supply) : null,
        nowFdv: supply ? Math.round(last[4] * supply) : t.fdv,
        drawdown: peak[4] ? 1 - last[4] / peak[4] : null,
        peakDay: peak[0],
        lastVolDay: active.length ? active[0][0] : null,
        image: a?.image_url && a.image_url !== "missing.png" ? a.image_url : null,
      };
    })
  )
    .filter((p): p is PostMortem => !!p && (p.peakFdv ?? 0) >= 25000 && (p.drawdown ?? 0) >= 0.85)
    .sort((a, b) => (b.peakFdv ?? 0) - (a.peakFdv ?? 0))
    .slice(0, 12);

  // history: append this run's default-rule survival per launchpad and age
  let history: Snapshot["history"] = [];
  if (existsSync(OUT)) {
    try {
      history = (JSON.parse(readFileSync(OUT, "utf8")) as Snapshot).history || [];
    } catch {}
  }
  const at = new Date().toISOString();
  for (const lp of Object.keys(PLAN) as LaunchpadId[])
    for (const age of AGES) {
      const g = tokens.filter((t) => t.lp === lp && t.age === age);
      if (g.length) history.push({ at, lp, age, n: g.length, alive: g.filter((t) => isAlive(t, DEFAULT_RULE)).length });
    }
  history = history.slice(-2000);

  const snap: Snapshot = { generatedAt: at, windowDays: AGES.length, calls, tokens, counts, traits, postMortems, history };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(snap));
  console.log(
    `wrote ${OUT}: ${tokens.length} tokens, ${traits.length} trait rows, ${postMortems.length} post-mortems, ${calls} API calls, ${Math.round((Date.now() - started) / 1000)}s`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
