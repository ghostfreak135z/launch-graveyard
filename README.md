# Launch Graveyard

**How long do Solana launchpad tokens survive?** Launch Graveyard samples thousands of fresh launches on pump.fun, LetsBonk (Raydium LaunchLab), Meteora DBC and Boop, checks which ones still have real liquidity and trading days later, and shows the result as survival curves, daily cohorts, the traits survivors share, and post-mortems of tokens that graduated and then died. A wallet check shows how many of the tokens a Solana wallet traded are now in the graveyard, and what they cost.

**Live app: https://launch-graveyard.vercel.app**

Built for the CoinGecko × Superteam **Long Tail** hackathon, Analytics, Data & Media track. Everything in it was built from 9 Dec 2026.

![Survival dashboard](docs/screenshot-survival.png)

It is retrospective research: it describes what already happened to launches, and makes no buy, sell or watch calls.

## What's in it

| Page | What it shows |
|---|---|
| **Survival** (`/`) | Headline death rate, share of tokens still alive by age (day 1 to 7) per launchpad, daily cohort table (launches per day, graduated, graduated-then-dead, alive now, median liquidity), survivor traits (GT score, holders, top-10 share, mint/freeze authority, socials), an auto-written note, and post-mortem cards. The alive rule is adjustable with two sliders. |
| **Token post-mortem** (`/token/[mint]`) | Any Solana mint: price candles (from the migrated pool if it graduated), holder count over time, top holders, mint/freeze authority, bonding-curve progress, and a verdict with the reasons behind it. |
| **Wallet check** (`/wallet`) | Connect Phantom, Solflare or Backpack and sign a message (no transaction), or paste any address. Every token the wallet traded or holds, marked alive or dead, with realized and unrealized PnL, and a share link. |

**The alive rule (ours):** a token is *alive* when, summed across all its pools, it has at least **$5,000 liquidity** and **$1,000 of 24h volume** right now. *Dead*, *graduated then died*, survival rates and the traits split are Launch Graveyard's own labels computed from CoinGecko API fields; the UI marks them as ours. None of them is a CoinGecko field.

## Run it locally

Requires Node 22+ and a CoinGecko API key with Analyst access (the free Long Tail hackathon key works).

```bash
git clone https://github.com/ghostfreak135z/launch-graveyard
cd launch-graveyard
cp .env.example .env.local      # then put your key in COINGECKO_API_KEY
npm install
npm run snapshot:quick          # ~400 API calls, about a minute: writes data/snapshot.json
npm run dev                     # http://localhost:3000
```

`npm run snapshot` is the full run the live site uses (about 1,600 calls, around 4 minutes). A sample `data/snapshot.json` is committed, so `npm run dev` also works before your first snapshot; the token and wallet pages always call the API live.

The API key is only read on the server (`src/lib/cg.ts`, API routes and the snapshot script). It is never sent to the browser and never committed: `.env*` files are git-ignored.

### Deploy

1. Import the repo in Vercel and set `COINGECKO_API_KEY` (and optionally `SNAPSHOT_URL`, below).
2. In GitHub, add the same key as the repository secret `COINGECKO_API_KEY`. The `Snapshot` workflow (`.github/workflows/snapshot.yml`) runs every 6 hours and publishes `snapshot.json` to the `data` branch.
3. Set `SNAPSHOT_URL=https://raw.githubusercontent.com/<owner>/launch-graveyard/data/snapshot.json` in Vercel so the live site reads the newest snapshot without a redeploy (cached 15 minutes).

## How CoinGecko API is used

All market and on-chain data comes from the CoinGecko API (Pro base URL, `x-cg-pro-api-key` header), called server-side only.

| Endpoint | Plan | Used for |
|---|---|---|
| `/onchain/pools/megafilter` (`networks=solana`, `dexes=pump-fun` / `raydium-launchlab` / `meteora-dbc` / `boop-fun`, `pool_created_hour_min/max`, `sort=pool_created_at_desc`) | Analyst | The cohort engine. Samples short time slices of launches for every age from 0 to 7 days, and estimates launches per day from them. A second sweep (`dexes=pumpswap` / `meteora-damm-v2` with `reserve_in_usd_min` and `h24_volume_usd_min`) finds survivors that migrated after graduating, for the traits comparison. |
| `/onchain/networks/solana/tokens/multi/{addresses}` | All | Token-level check of every sampled launch, 30 per call: `total_reserve_in_usd`, `volume_usd.h24`, FDV and `launchpad_details` (graduation percentage, completed, migrated pool). This is what the alive rule runs on. |
| `/onchain/networks/solana/tokens/{address}/info` | All | GT score, holder count and top-10 share, mint and freeze authority, socials: survivor traits and the token page. |
| `/onchain/networks/solana/tokens/{address}` (`include=top_pools`) and `/tokens/{address}/pools` | All | Token page header and the pool to chart. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{day,hour}` | All | Price history on token pages and the peak-to-now drawdown in post-mortems. |
| `/onchain/networks/solana/tokens/{address}/holders_chart` | Analyst | Holder count over time on token pages. |
| `/onchain/networks/solana/tokens/{address}/top_holders` | Analyst | Top holders table on token pages. |
| `/onchain/wallets/{address}/pnl` (`networks=solana`) | Analyst | Wallet check: realized and unrealized PnL per token. |
| `/onchain/wallets/{address}/balances` (`networks=solana`) | Analyst | Wallet check: current holdings and their value. |

A browser-facing proxy at `/api/cg/...` exposes only a short allowlist of read-only Solana paths, so the key never leaves the server.

**A finding about the data:** CoinGecko's index keeps nearly every launchpad pool for about 7 days and then drops most dead ones (on 9 Dec, one hour of pump.fun launches from 20 days earlier listed 14 pools, against 1,000+ for a recent hour). That's why survival is measured on ages 0 to 7 days, where a cohort is still complete, and why the scheduled snapshot keeps its own history.

Attribution: "Data powered by CoinGecko API" with the CoinGecko logo, linked to the CoinGecko API page, sits next to every chart and table, following the [attribution guide](https://brand.coingecko.com/resources/attribution-guide).

## How Solana is used

- **Solana on-chain data is the subject.** Every token, pool, holder and wallet number is Solana on-chain data (network `solana`), covering the four Solana launchpads CoinGecko indexes.
- **Wallet connection and signed message.** The wallet check uses the Solana Wallet Adapter (Wallet Standard: Phantom, Solflare, Backpack). The user signs a short, timestamped plain-text message; the server verifies the ed25519 signature against the wallet's public key (`tweetnacl`, `src/app/api/wallet/route.ts`) before marking the report as ownership-verified. No transaction is sent and no funds move.
- **Solana-specific safety signals.** Mint and freeze authority, bonding-curve graduation and migration to PumpSwap / Meteora DAMM v2 pools are part of the survivor analysis and each token's verdict.

## Screenshots

| | |
|---|---|
| ![Daily cohorts](docs/screenshot-cohorts.png) | ![Survivor traits and daily note](docs/screenshot-traits.png) |
| ![Token post-mortem](docs/screenshot-token.png) | |

## Project layout

```
scripts/snapshot.ts           sampling + survival job (npm run snapshot)
src/lib/cg.ts                 server-only CoinGecko client
src/lib/token.ts              token post-mortem data
src/lib/wallet.ts             wallet check data
src/lib/types.ts              snapshot types and the alive rule
src/app/page.tsx              survival dashboard
src/app/token/[mint]/page.tsx token post-mortem page
src/app/wallet/page.tsx       wallet check
src/app/api/wallet/route.ts   wallet report + signature check
src/app/api/cg/[...path]      allowlisted read-only proxy
.github/workflows/snapshot.yml  scheduled snapshot
```

## Credits

Data powered by [CoinGecko API](https://www.coingecko.com/en/api/). On-chain data via GeckoTerminal. Not affiliated with or endorsed by CoinGecko. Nothing here is financial advice.

MIT licensed.
