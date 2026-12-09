import { NextResponse } from "next/server";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { walletReport } from "@/lib/wallet";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/wallet?address=...  -> report for any address (public onchain data)
export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address")?.trim() ?? "";
  if (!ADDR.test(address)) return NextResponse.json({ error: "Not a Solana address" }, { status: 400 });
  try {
    return NextResponse.json({ ...(await walletReport(address)), verified: false });
  } catch {
    return NextResponse.json({ error: "Could not load wallet data" }, { status: 502 });
  }
}

// POST { address, message, signature }  -> same report, marked verified after checking the wallet's signature
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { address, message, signature } = (body ?? {}) as Record<string, string>;
  if (!ADDR.test(address ?? "") || typeof message !== "string" || typeof signature !== "string")
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const ts = Date.parse(message.match(/Issued at: (.+)$/m)?.[1] ?? "");
  if (!message.includes(`Wallet: ${address}`) || !Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60e3)
    return NextResponse.json({ error: "Stale or mismatched message" }, { status: 400 });
  let ok = false;
  try {
    ok = nacl.sign.detached.verify(new TextEncoder().encode(message), bs58.decode(signature), bs58.decode(address));
  } catch {}
  if (!ok) return NextResponse.json({ error: "Signature did not verify" }, { status: 401 });
  try {
    return NextResponse.json({ ...(await walletReport(address)), verified: true });
  } catch {
    return NextResponse.json({ error: "Could not load wallet data" }, { status: 502 });
  }
}
