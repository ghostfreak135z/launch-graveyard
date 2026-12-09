// Shapes of the snapshot file written by scripts/snapshot.ts and read by the app.
// Everything called "alive", "dead", "graduated then died" or a survival rate is Launch Graveyard's own
// classification computed from CoinGecko API fields; none of these labels is a CoinGecko field.

export type LaunchpadId = "pump-fun" | "raydium-launchlab" | "meteora-dbc" | "boop-fun";

export interface SampledToken {
  m: string; // token mint
  p: string; // launch pool address
  s: string; // symbol
  lp: LaunchpadId;
  t: number; // pool created at, unix seconds
  age: number; // age bucket in whole days at snapshot time (0 = first 24h)
  liq: number; // token total liquidity across pools, USD (CoinGecko total_reserve_in_usd)
  vol: number; // token 24h volume across pools, USD
  fdv: number | null;
  grad: boolean | null; // launchpad_details.completed
  gp: number | null; // launchpad_details.graduation_percentage
}

export interface Traits {
  m: string;
  lp: LaunchpadId;
  age: number;
  alive: boolean;
  gt: number | null; // GT score
  holders: number | null;
  top10: number | null; // % held by top 10
  mintAuth: boolean; // mint authority still set
  freezeAuth: boolean;
  socials: boolean; // has a website, X or Telegram
}

export interface PostMortem {
  m: string;
  s: string;
  name: string;
  lp: LaunchpadId;
  t: number;
  pool: string; // pool whose candles we read (migrated pool if graduated)
  peakFdv: number | null;
  nowFdv: number | null;
  drawdown: number | null; // 0..1 from peak close to last close
  peakDay: number | null; // unix seconds of peak candle
  lastVolDay: number | null; // last day with volume >= $100
  image: string | null;
}

export interface LaunchpadCount {
  lp: LaunchpadId;
  age: number;
  launchesPerDay: number; // estimate from sampled slices
  slices: number;
  pools: number;
}

export interface Snapshot {
  generatedAt: string;
  windowDays: number;
  calls: number;
  tokens: SampledToken[];
  counts: LaunchpadCount[];
  traits: Traits[];
  postMortems: PostMortem[];
  history: { at: string; lp: LaunchpadId; age: number; n: number; alive: number }[];
}

export const LAUNCHPADS: { id: LaunchpadId; name: string; color: string }[] = [
  { id: "pump-fun", name: "pump.fun", color: "#ff4665" },
  { id: "raydium-launchlab", name: "LetsBonk (Raydium LaunchLab)", color: "#7d2bc4" },
  { id: "meteora-dbc", name: "Meteora DBC", color: "#111111" },
  { id: "boop-fun", name: "Boop", color: "#f5a524" },
];

export const DEFAULT_RULE = { minLiq: 5000, minVol: 1000 };

export function isAlive(t: { liq: number; vol: number }, rule = DEFAULT_RULE) {
  return t.liq >= rule.minLiq && t.vol >= rule.minVol;
}

// What the dashboard sends to the browser: tokens as compact tuples, no addresses.
// [launchpad index in LAUNCHPADS, age, liquidity, 24h volume, graduated (1/0, -1 unknown)]
export type SlimToken = [number, number, number, number, number];
export type SlimSnapshot = Omit<Snapshot, "tokens" | "history"> & { tokens: SlimToken[] };

export function slim(s: Snapshot): SlimSnapshot {
  const { history: _h, tokens, ...rest } = s;
  void _h;
  return {
    ...rest,
    tokens: tokens.map((t) => [LAUNCHPADS.findIndex((l) => l.id === t.lp), t.age, t.liq, t.vol, t.grad == null ? -1 : t.grad ? 1 : 0]),
  };
}

export function unslim(t: SlimToken) {
  return { lp: LAUNCHPADS[t[0]].id, age: t[1], liq: t[2], vol: t[3], grad: t[4] === -1 ? null : t[4] === 1 };
}
