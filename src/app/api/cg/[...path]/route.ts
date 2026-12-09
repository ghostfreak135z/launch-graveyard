import { NextResponse } from "next/server";
import { cg, CgError } from "@/lib/cg";

// Read-only CoinGecko proxy for the browser. The key stays on the server; only these Solana paths are allowed.
const ALLOWED = [
  /^onchain\/networks\/solana\/tokens\/[1-9A-HJ-NP-Za-km-z]{32,44}(\/(info|holders_chart|top_holders))?$/,
  /^onchain\/networks\/solana\/pools\/[1-9A-HJ-NP-Za-km-z]{32,44}(\/ohlcv\/(day|hour|minute))?$/,
  /^onchain\/networks\/solana\/(new_pools|trending_pools)$/,
];
const PARAMS = new Set(["include", "days", "limit", "aggregate", "page", "before_timestamp", "currency"]);

export async function GET(req: Request, ctx: RouteContext<"/api/cg/[...path]">) {
  const { path } = await ctx.params;
  const p = path.join("/");
  if (!ALLOWED.some((r) => r.test(p))) return NextResponse.json({ error: "Path not allowed" }, { status: 404 });
  const q: Record<string, string> = {};
  for (const [k, v] of new URL(req.url).searchParams) if (PARAMS.has(k) && /^[\w,.-]{1,40}$/.test(v)) q[k] = v;
  try {
    return NextResponse.json(await cg(`/${p}`, q, { revalidate: 300 }), { headers: { "cache-control": "public, s-maxage=300" } });
  } catch (e) {
    return NextResponse.json({ error: "Upstream error" }, { status: e instanceof CgError ? e.status : 502 });
  }
}
