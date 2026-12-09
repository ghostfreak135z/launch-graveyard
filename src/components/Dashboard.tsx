"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Attribution, OursNote } from "./Attribution";
import { DEFAULT_RULE, LAUNCHPADS, isAlive, unslim, type LaunchpadId, type SlimSnapshot } from "@/lib/types";

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
const usd = (x: number | null | undefined) =>
  x == null ? "–" : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `$${(x / 1e3).toFixed(1)}k` : `$${Math.round(x)}`;
const median = (xs: number[]) => {
  const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const lpName = (id: LaunchpadId) => LAUNCHPADS.find((l) => l.id === id)?.name ?? id;

const LIQ_STEPS = [1000, 2500, 5000, 10000, 25000, 50000];
const VOL_STEPS = [0, 100, 1000, 5000, 10000, 50000];

export function Dashboard({ snap: raw }: { snap: SlimSnapshot }) {
  const snap = useMemo(() => ({ ...raw, tokens: raw.tokens.map(unslim) }), [raw]);
  const [liqI, setLiqI] = useState(LIQ_STEPS.indexOf(DEFAULT_RULE.minLiq));
  const [volI, setVolI] = useState(VOL_STEPS.indexOf(DEFAULT_RULE.minVol));
  const rule = { minLiq: LIQ_STEPS[liqI], minVol: VOL_STEPS[volI] };
  const ages = useMemo(() => Array.from(new Set(snap.tokens.map((t) => t.age))).sort((a, b) => a - b), [snap]);
  const pads = LAUNCHPADS.filter((l) => snap.tokens.some((t) => t.lp === l.id));

  const cells = useMemo(() => {
    const out = new Map<string, { n: number; alive: number; grad: number; gradAlive: number; liq: number[] }>();
    for (const t of snap.tokens) {
      const k = `${t.lp}:${t.age}`;
      const c = out.get(k) ?? { n: 0, alive: 0, grad: 0, gradAlive: 0, liq: [] };
      const a = isAlive(t, rule);
      c.n++;
      c.alive += a ? 1 : 0;
      c.grad += t.grad ? 1 : 0;
      c.gradAlive += t.grad && a ? 1 : 0;
      c.liq.push(t.liq);
      out.set(k, c);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, rule.minLiq, rule.minVol]);

  const curve = ages.map((age) => {
    const row: Record<string, number | null> = { age: age + 1 };
    for (const p of pads) {
      const c = cells.get(`${p.id}:${age}`);
      row[p.id] = c && c.n >= 20 ? +(100 * (c.alive / c.n)).toFixed(2) : null;
    }
    return row;
  });

  const all = snap.tokens.filter((t) => t.age >= 1);
  const allAlive = all.filter((t) => isAlive(t, rule)).length;
  const pump = snap.tokens.filter((t) => t.lp === "pump-fun");
  const pumpOld = pump.filter((t) => t.age >= 1);
  const pumpOldAlive = pumpOld.filter((t) => isAlive(t, rule)).length;
  const pumpPerDay = median(snap.counts.filter((c) => c.lp === "pump-fun").map((c) => c.launchesPerDay)) ?? 0;
  const best = pads
    .map((p) => {
      const g = all.filter((t) => t.lp === p.id);
      return { p, rate: g.length ? g.filter((t) => isAlive(t, rule)).length / g.length : 0, n: g.length };
    })
    .filter((x) => x.n >= 50)
    .sort((a, b) => b.rate - a.rate);

  const tAlive = snap.traits.filter((t) => t.alive);
  const tDead = snap.traits.filter((t) => !t.alive);
  const share = (xs: typeof snap.traits, f: (t: (typeof snap.traits)[number]) => boolean) =>
    xs.length ? xs.filter(f).length / xs.length : null;
  const traitRows: { label: string; a: string; d: string }[] = [
    { label: "Median GT score", a: fmt(median(tAlive.map((t) => t.gt ?? NaN)), 0), d: fmt(median(tDead.map((t) => t.gt ?? NaN)), 0) },
    { label: "Median holders", a: fmt(median(tAlive.map((t) => t.holders ?? NaN)), 0), d: fmt(median(tDead.map((t) => t.holders ?? NaN)), 0) },
    { label: "Median top-10 holder share", a: fmtPct(median(tAlive.map((t) => t.top10 ?? NaN))), d: fmtPct(median(tDead.map((t) => t.top10 ?? NaN))) },
    { label: "Mint authority still set", a: fmtShare(share(tAlive, (t) => t.mintAuth)), d: fmtShare(share(tDead, (t) => t.mintAuth)) },
    { label: "Freeze authority still set", a: fmtShare(share(tAlive, (t) => t.freezeAuth)), d: fmtShare(share(tDead, (t) => t.freezeAuth)) },
    { label: "Has a website, X or Telegram", a: fmtShare(share(tAlive, (t) => t.socials)), d: fmtShare(share(tDead, (t) => t.socials)) },
  ];

  const updated = new Date(snap.generatedAt);
  const dayLabel = (age: number) => {
    const d = new Date(updated.getTime() - (age + 0.5) * 86400e3);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  return (
    <div className="space-y-10">
      {/* Headline */}
      <section className="grid gap-6 md:grid-cols-[1.4fr_1fr] items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent">Solana launchpad survival, last 7 days</p>
          <h1 className="mt-3 text-4xl md:text-5xl font-semibold tracking-tight leading-[1.05]">
            {pumpOld.length ? (
              pumpOldAlive ? (
                <>
                  Only <span className="text-alive num">1 in {Math.round(pumpOld.length / pumpOldAlive).toLocaleString()}</span> pump.fun tokens is still alive a day after launch.
                </>
              ) : (
                <>
                  <span className="text-dead num">None</span> of the {pumpOld.length.toLocaleString()} pump.fun tokens we checked is alive a day after launch.
                </>
              )
            ) : (
              <>Most launchpad tokens die within days.</>
            )}
          </h1>
          <p className="mt-4 text-muted max-w-xl">
            pump.fun launches about <b className="text-ink num">{Math.round(pumpPerDay).toLocaleString()}</b> tokens a day.
            Across every launchpad we sampled, <b className="text-ink num">{all.length ? pct(allAlive / all.length, 2) : "–"}</b> of
            tokens older than a day still have real liquidity and trading.
            {best[0] ? (
              <>
                {" "}
                {best[0].p.name} has the best odds at <b className="text-ink num">{pct(best[0].rate, 2)}</b>.
              </>
            ) : null}
          </p>
        </div>
        <RuleBox liqI={liqI} volI={volI} setLiqI={setLiqI} setVolI={setVolI} />
      </section>

      {/* Survival curve */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Share of tokens still alive, by age</h2>
          <OursNote>alive rule</OursNote>
        </div>
        <p className="text-sm text-muted mt-1">
          Each point is a sample of tokens launched that many days ago, checked now. Hover for sample sizes.
        </p>
        <div className="h-80 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={curve} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="#242b34" vertical={false} />
              <XAxis dataKey="age" stroke="#8b95a3" tickFormatter={(v) => `day ${v}`} fontSize={12} />
              <YAxis stroke="#8b95a3" tickFormatter={(v) => `${v}%`} fontSize={12} width={48} />
              <Tooltip
                contentStyle={{ background: "#12161b", border: "1px solid #242b34", borderRadius: 8, fontSize: 12 }}
                labelFormatter={(v) => `Launched ${v} day${v === 1 ? "" : "s"} ago (${dayLabel(Number(v) - 1)})`}
                formatter={(v, name, item) => {
                  const age = Number((item?.payload as { age: number })?.age) - 1;
                  const c = cells.get(`${String(name)}:${age}`);
                  return [`${v}%  (${c?.alive ?? 0} of ${c?.n ?? 0})`, lpName(name as LaunchpadId)];
                }}
              />
              <Legend formatter={(v) => <span className="text-xs text-muted">{lpName(v as LaunchpadId)}</span>} />
              {pads.map((p) => (
                <Line key={p.id} dataKey={p.id} stroke={p.color} strokeWidth={2.5} dot={{ r: 3 }} connectNulls type="monotone" />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 flex justify-between items-center flex-wrap gap-2">
          <p className="text-xs text-muted">
            Past day 7, CoinGecko&apos;s index drops most dead launchpad pools, so a cohort can no longer be counted in full. The
            scheduled snapshot keeps a history of these numbers from 9 Dec 2026.
          </p>
          <Attribution />
        </div>
      </section>

      {/* Cohort table */}
      <section className="panel p-5 overflow-x-auto">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Daily launch cohorts</h2>
          <Attribution />
        </div>
        <p className="text-sm text-muted mt-1">
          Launches per day are estimated from sampled time slices. Graduated means the launchpad bonding curve completed and the
          token moved to a DEX pool.
        </p>
        <table className="mt-4 w-full text-sm num">
          <thead className="text-muted text-xs text-left">
            <tr className="border-b border-line">
              <th className="py-2 pr-3 font-normal">Launchpad</th>
              <th className="py-2 pr-3 font-normal">Launched</th>
              <th className="py-2 pr-3 font-normal text-right">Launches / day</th>
              <th className="py-2 pr-3 font-normal text-right">Sampled</th>
              <th className="py-2 pr-3 font-normal text-right">Graduated</th>
              <th className="py-2 pr-3 font-normal text-right">Graduated, now dead</th>
              <th className="py-2 pr-3 font-normal text-right">Alive now</th>
              <th className="py-2 font-normal text-right">Median liquidity</th>
            </tr>
          </thead>
          <tbody>
            {pads.flatMap((p) =>
              ages.map((age, i) => {
                const c = cells.get(`${p.id}:${age}`);
                const cnt = snap.counts.find((x) => x.lp === p.id && x.age === age);
                if (!c) return null;
                return (
                  <tr key={`${p.id}${age}`} className={`border-b border-line/60 ${i === 0 ? "border-t border-line" : ""}`}>
                    <td className="py-1.5 pr-3">{i === 0 ? <span style={{ color: p.color }}>{p.name}</span> : null}</td>
                    <td className="py-1.5 pr-3 text-muted">{dayLabel(age)}</td>
                    <td className="py-1.5 pr-3 text-right">{cnt ? `~${cnt.launchesPerDay.toLocaleString()}` : "–"}</td>
                    <td className="py-1.5 pr-3 text-right">{c.n}</td>
                    <td className="py-1.5 pr-3 text-right">{pct(c.grad / c.n)}</td>
                    <td className="py-1.5 pr-3 text-right">{c.grad ? pct((c.grad - c.gradAlive) / c.grad) : "–"}</td>
                    <td className={`py-1.5 pr-3 text-right ${c.alive ? "text-alive" : "text-dead"}`}>{pct(c.alive / c.n, 2)}</td>
                    <td className="py-1.5 text-right">{usd(median(c.liq))}</td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </section>

      {/* Traits */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="panel p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">What survivors have in common</h2>
            <OursNote />
          </div>
          <p className="text-sm text-muted mt-1">
            Token info for {tAlive.length} alive and {tDead.length} dead tokens older than a day (alive under the default rule).
          </p>
          <table className="mt-4 w-full text-sm num">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="py-2 text-left font-normal">Trait</th>
                <th className="py-2 text-right font-normal text-alive">Alive</th>
                <th className="py-2 text-right font-normal text-dead">Dead</th>
              </tr>
            </thead>
            <tbody>
              {traitRows.map((r) => (
                <tr key={r.label} className="border-b border-line/60">
                  <td className="py-1.5">{r.label}</td>
                  <td className="py-1.5 text-right">{r.a}</td>
                  <td className="py-1.5 text-right">{r.d}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 text-right">
            <Attribution />
          </div>
        </div>
        <DailyNote snap={snap} rule={rule} pumpPerDay={pumpPerDay} />
      </section>

      {/* Post-mortems */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Post-mortems: graduated, then died</h2>
          <Attribution />
        </div>
        <p className="text-sm text-muted mt-1">
          Tokens that completed their bonding curve, reached at least $25k FDV (on closing prices) and have since lost 85% or more.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {snap.postMortems.map((p) => (
            <Link key={p.m} href={`/token/${p.m}`} className="panel p-4 hover:border-accent/60 transition-colors block">
              <div className="flex items-center gap-3">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt="" width={36} height={36} className="rounded-full grayscale" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-panel-2 grid place-items-center text-muted">✝</div>
                )}
                <div className="min-w-0">
                  <div className="font-medium truncate">{p.name}</div>
                  <div className="text-xs text-muted">
                    ${p.s} · {lpName(p.lp)}
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 text-xs num">
                <div>
                  <div className="text-muted">Peak FDV</div>
                  <div>{usd(p.peakFdv)}</div>
                </div>
                <div>
                  <div className="text-muted">Now</div>
                  <div>{usd(p.nowFdv)}</div>
                </div>
                <div>
                  <div className="text-muted">From peak</div>
                  <div className="text-dead">{p.drawdown != null ? `-${pct(p.drawdown, 0)}` : "–"}</div>
                </div>
              </div>
              <div className="mt-2 text-[11px] text-muted">
                Launched {new Date(p.t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                {p.peakDay ? `, peaked ${new Date(p.peakDay * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}
              </div>
            </Link>
          ))}
          {!snap.postMortems.length && <p className="text-sm text-muted">No qualifying post-mortems in this snapshot.</p>}
        </div>
      </section>

      <p className="text-xs text-muted">
        Snapshot {updated.toUTCString()} · {snap.tokens.length.toLocaleString()} tokens checked · {snap.calls.toLocaleString()} CoinGecko
        API calls. Retrospective research only: nothing here is a buy or sell recommendation.
      </p>
    </div>
  );
}

function fmt(x: number | null, d = 1) {
  return x == null ? "–" : x.toLocaleString(undefined, { maximumFractionDigits: d });
}
function fmtPct(x: number | null) {
  return x == null ? "–" : `${x.toFixed(0)}%`;
}
function fmtShare(x: number | null) {
  return x == null ? "–" : `${Math.round(x * 100)}%`;
}

function RuleBox(props: { liqI: number; volI: number; setLiqI: (n: number) => void; setVolI: (n: number) => void }) {
  return (
    <div className="panel p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium">Alive rule</span>
        <OursNote />
      </div>
      <p className="text-xs text-muted mt-1">A token is alive when, across all its pools, both hold right now:</p>
      <label className="mt-3 block">
        <div className="flex justify-between text-xs">
          <span className="text-muted">Liquidity at least</span>
          <span className="num">{usd(LIQ_STEPS[props.liqI])}</span>
        </div>
        <input type="range" min={0} max={LIQ_STEPS.length - 1} value={props.liqI} onChange={(e) => props.setLiqI(+e.target.value)} className="w-full accent-[#c9b37e]" />
      </label>
      <label className="mt-2 block">
        <div className="flex justify-between text-xs">
          <span className="text-muted">24h volume at least</span>
          <span className="num">{usd(VOL_STEPS[props.volI])}</span>
        </div>
        <input type="range" min={0} max={VOL_STEPS.length - 1} value={props.volI} onChange={(e) => props.setVolI(+e.target.value)} className="w-full accent-[#c9b37e]" />
      </label>
    </div>
  );
}

function DailyNote({ snap, rule, pumpPerDay }: { snap: { tokens: ReturnType<typeof unslim>[] }; rule: typeof DEFAULT_RULE; pumpPerDay: number }) {
  // Written from the computed numbers only, with a fixed template: no model, no invented figures.
  const cohort = (lp: LaunchpadId, age: number) => {
    const g = snap.tokens.filter((t) => t.lp === lp && t.age === age);
    return { n: g.length, alive: g.filter((t) => isAlive(t, rule)).length };
  };
  const say = (c: { n: number; alive: number }) =>
    c.alive === 0 ? `none of the ${c.n.toLocaleString()} we checked` : `${c.alive} of ${c.n.toLocaleString()} (${pct(c.alive / c.n, 2)})`;
  const grads = snap.tokens.filter((t) => t.grad && t.age >= 1);
  const gradDead = grads.filter((t) => !isAlive(t, rule)).length;
  const p1 = cohort("pump-fun", 1);
  const p6 = cohort("pump-fun", 6);
  const m1 = cohort("meteora-dbc", 1);
  const lines = [
    `pump.fun minted about ${Math.round(pumpPerDay).toLocaleString()} tokens a day this week.`,
    p1.n && p6.n ? `Of those launched yesterday, ${say(p1)} are still alive. Of those launched 6 days ago, ${say(p6)}.` : null,
    grads.length
      ? `Graduating is no rescue: ${pct(gradDead / grads.length, 0)} of the tokens that completed their bonding curve are already dead.`
      : null,
    m1.n ? `On Meteora DBC, ${say(m1)} of yesterday's launches survive.` : null,
  ].filter(Boolean);
  return (
    <div className="panel p-5 flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Today&apos;s note</h2>
        <span className="chip">written from the numbers on this page</span>
      </div>
      <div className="mt-4 space-y-2 text-[15px] leading-relaxed flex-1">
        {lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <a
          className="text-xs border border-line rounded-md px-3 py-1.5 hover:border-accent"
          href={`https://x.com/intent/tweet?text=${encodeURIComponent(lines.join(" ") + "\n\nvia Launch Graveyard, data from @coingecko API")}`}
          target="_blank"
          rel="noreferrer"
        >
          Share on X
        </a>
        <Attribution />
      </div>
    </div>
  );
}
