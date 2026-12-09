import { notFound } from "next/navigation";
import { tokenReport } from "@/lib/token";
import { Attribution, OursNote } from "@/components/Attribution";
import { HoldersChart, PriceChart } from "@/components/TokenCharts";

export const revalidate = 300;

const usd = (x: number | null) =>
  x == null ? "–" : x >= 1e6 ? `$${(x / 1e6).toFixed(2)}M` : x >= 1e3 ? `$${(x / 1e3).toFixed(1)}k` : `$${x.toFixed(0)}`;
const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export default async function TokenPage({ params }: PageProps<"/token/[mint]">) {
  const { mint } = await params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) notFound();
  const r = await tokenReport(mint);
  if (!r) notFound();
  const tone = r.verdict.tone === "alive" ? "text-alive border-alive/40" : "text-dead border-dead/40";
  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start gap-5 justify-between">
        <div className="flex items-center gap-4">
          {r.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.image} alt="" width={56} height={56} className="rounded-full" />
          ) : (
            <div className="w-14 h-14 rounded-full bg-panel-2 grid place-items-center text-muted text-xl">✝</div>
          )}
          <div>
            <h1 className="text-2xl font-semibold">
              {r.name} <span className="text-muted font-normal">${r.symbol}</span>
            </h1>
            <div className="text-xs text-muted mt-1 flex flex-wrap gap-2 items-center">
              {r.launchpad ? <span className="chip">{r.launchpad}</span> : null}
              {r.createdAt ? <span>First pool {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span> : null}
              <a className="font-mono hover:text-ink" href={`https://solscan.io/token/${r.mint}`} target="_blank" rel="noreferrer">
                {shortAddr(r.mint)} ↗
              </a>
            </div>
          </div>
        </div>
        <div className={`panel px-4 py-3 border ${tone} min-w-64`}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-lg font-semibold">{r.verdict.label}</span>
            <OursNote />
          </div>
          <ul className="mt-2 text-xs text-muted space-y-1 max-w-sm">
            {r.verdict.reasons.map((x) => (
              <li key={x}>· {x}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-5 gap-3 num">
        {[
          ["Liquidity", usd(r.liq)],
          ["24h volume", usd(r.vol)],
          ["FDV", usd(r.fdv)],
          ["Holders", r.holders?.toLocaleString() ?? "–"],
          ["GT score", r.gt != null ? r.gt.toFixed(0) : "–"],
        ].map(([k, v]) => (
          <div key={k} className="panel p-3">
            <div className="text-xs text-muted">{k}</div>
            <div className="text-lg">{v}</div>
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="panel p-5">
          <div className="flex justify-between items-baseline">
            <h2 className="font-semibold">Price ({r.candleUnit} closes)</h2>
            <Attribution />
          </div>
          <p className="text-xs text-muted mt-1">
            {r.launch?.migratedPool ? "From the pool it migrated to after graduating." : r.topPool ? `From ${r.topPool.name} on ${r.topPool.dex}.` : ""}
          </p>
          {r.candles.length ? <PriceChart candles={r.candles} unit={r.candleUnit} /> : <p className="text-sm text-muted mt-6">No candles returned.</p>}
        </div>
        <div className="panel p-5">
          <div className="flex justify-between items-baseline">
            <h2 className="font-semibold">Holders over time</h2>
            <Attribution />
          </div>
          {r.holdersSeries.length ? <HoldersChart series={r.holdersSeries} /> : <p className="text-sm text-muted mt-6">No holder history.</p>}
          <dl className="mt-4 grid grid-cols-2 gap-y-1 text-xs">
            <dt className="text-muted">Top 10 hold</dt>
            <dd className="text-right num">{r.top10 != null ? `${r.top10.toFixed(1)}%` : "–"}</dd>
            <dt className="text-muted">Mint authority</dt>
            <dd className={`text-right ${r.mintAuth ? "text-dead" : ""}`}>{r.mintAuth ? "still set" : "revoked"}</dd>
            <dt className="text-muted">Freeze authority</dt>
            <dd className={`text-right ${r.freezeAuth ? "text-dead" : ""}`}>{r.freezeAuth ? "still set" : "revoked"}</dd>
            <dt className="text-muted">Bonding curve</dt>
            <dd className="text-right">
              {r.launch ? (r.launch.completed ? "graduated" : `${Number(r.launch.graduation ?? 0).toFixed(1)}%`) : "–"}
            </dd>
          </dl>
        </div>
      </section>

      <section className="panel p-5">
        <div className="flex justify-between items-baseline">
          <h2 className="font-semibold">Top holders</h2>
          <Attribution />
        </div>
        <table className="mt-3 w-full text-sm num">
          <tbody>
            {r.topHolders.map((h, i) => (
              <tr key={h.address} className="border-b border-line/60">
                <td className="py-1.5 w-8 text-muted">{i + 1}</td>
                <td className="py-1.5 font-mono text-xs">
                  <a href={`https://solscan.io/account/${h.address}`} target="_blank" rel="noreferrer" className="hover:text-accent">
                    {shortAddr(h.address)}
                  </a>{" "}
                  {h.label ? <span className="chip ml-1">{h.label}</span> : null}
                </td>
                <td className="py-1.5 text-right">{h.pct.toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.socials.length ? (
          <div className="mt-4 flex gap-3 text-xs">
            {r.socials.map((s) => (
              <a key={s.href} href={s.href} target="_blank" rel="noreferrer nofollow" className="text-muted hover:text-ink">
                {s.label} ↗
              </a>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
