"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Attribution, OursNote } from "./Attribution";
import { HeroField } from "./HeroField";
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
const shortName = (id: LaunchpadId) => (id === "raydium-launchlab" ? "LetsBonk" : lpName(id));

const LIQ_STEPS = [1000, 2500, 5000, 10000, 25000, 50000];
const VOL_STEPS = [0, 100, 1000, 5000, 10000, 50000];

type Tok = ReturnType<typeof unslim>;

export function Dashboard({ snap: raw }: { snap: SlimSnapshot }) {
  const snap = useMemo(() => ({ ...raw, tokens: raw.tokens.map(unslim) }), [raw]);
  const [liqI, setLiqI] = useState(LIQ_STEPS.indexOf(DEFAULT_RULE.minLiq));
  const [volI, setVolI] = useState(VOL_STEPS.indexOf(DEFAULT_RULE.minVol));
  const rule = { minLiq: LIQ_STEPS[liqI], minVol: VOL_STEPS[volI] };
  const ages = useMemo(() => Array.from(new Set(snap.tokens.map((t) => t.age))).sort((a, b) => a - b), [snap]);
  const pads = LAUNCHPADS.filter((l) => snap.tokens.some((t) => t.lp === l.id));
  const [tab, setTab] = useState<LaunchpadId>(pads[0]?.id ?? "pump-fun");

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
  const pumpOld = snap.tokens.filter((t) => t.lp === "pump-fun" && t.age >= 1);
  const pumpOldAlive = pumpOld.filter((t) => isAlive(t, rule)).length;
  const oneIn = pumpOldAlive ? Math.round(pumpOld.length / pumpOldAlive) : null;
  const pumpPerDay = median(snap.counts.filter((c) => c.lp === "pump-fun").map((c) => c.launchesPerDay)) ?? 0;
  const grads = all.filter((t) => t.grad);
  const gradDeadShare = grads.length ? grads.filter((t) => !isAlive(t, rule)).length / grads.length : null;
  const best = pads
    .map((p) => {
      const g = all.filter((t) => t.lp === p.id);
      return { p, rate: g.length ? g.filter((t) => isAlive(t, rule)).length / g.length : 0, n: g.length };
    })
    .filter((x) => x.n >= 50)
    .sort((a, b) => b.rate - a.rate);

  const updated = new Date(snap.generatedAt);
  const dayLabel = (age: number) =>
    new Date(updated.getTime() - (age + 0.5) * 86400e3).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <div>
      {/* Hero */}
      <section className="relative -mt-14 h-[92vh] min-h-[620px] overflow-hidden bg-[radial-gradient(120%_90%_at_65%_40%,#fff4f7_0%,#f6f6f6_55%,#efefef_100%)]">
        <HeroField total={oneIn ?? Math.min(pumpOld.length, 6000)} alive={oneIn ? 1 : 0} />
        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-white via-white/85 to-transparent" />
        <div className="wrap relative h-full flex flex-col justify-end pb-14">
          <div className="grid gap-8 md:grid-cols-[1.5fr_1fr] items-end reveal">
            <div>
              <span className="eyebrow">
                Solana launchpad survival · updated {updated.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              </span>
              <h1 className="mt-4 text-[44px] md:text-[72px] leading-[0.98]">
                {oneIn ? (
                  <>
                    Only <span className="accent-word num">1 in {oneIn.toLocaleString()}</span> pump.fun tokens survives its first day.
                  </>
                ) : (
                  <>
                    <span className="accent-word">None</span> of the pump.fun tokens we checked survived its first day.
                  </>
                )}
              </h1>
            </div>
            <div className="md:pb-2">
              <p className="text-[15px] text-ink/70 max-w-sm">
                Each dot is one pump.fun launch, and the pink one is the survivor. pump.fun mints about{" "}
                <b className="text-ink num">{Math.round(pumpPerDay).toLocaleString()}</b> tokens a day. We track what happens to them.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href="/wallet" className="pill pill-dark">
                  Check your wallet
                </Link>
                <a href="#survival" className="pill pill-light">
                  See the data ↓
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stat strip */}
      <section className="wrap mt-6 grid gap-3 grid-cols-2 lg:grid-cols-4 num">
        <Stat k="pump.fun launches a day" v={`~${Math.round(pumpPerDay).toLocaleString()}`} />
        <Stat k="Alive after day 1, all launchpads" v={all.length ? pct(allAlive / all.length, 2) : "–"} ours />
        <Stat k="Graduated, then died" v={gradDeadShare != null ? pct(gradDeadShare, 0) : "–"} ours accent />
        <Stat k="Best odds" v={best[0] ? `${shortName(best[0].p.id)} · ${pct(best[0].rate, 2)}` : "–"} ours />
      </section>

      {/* Survival curve */}
      <Section id="survival" eyebrow="The Curve" title={<>How fast launches <span className="accent-word">die</span></>}
        sub="Share of tokens still alive, by days since launch. Each point is a sample of that day's launches, checked now.">
        <div className="grid gap-4 lg:grid-cols-[2.1fr_1fr]">
          <div className="panel p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-4 text-[13px]">
                {pads.map((p) => (
                  <span key={p.id} className="inline-flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} />
                    {shortName(p.id)}
                  </span>
                ))}
              </div>
              <OursNote>alive rule</OursNote>
            </div>
            <div className="h-80 mt-5">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={curve} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke="#e8e8e8" vertical={false} />
                  <XAxis dataKey="age" stroke="#9a9a9a" tickLine={false} axisLine={false} tickFormatter={(v) => `Day ${v}`} fontSize={12} />
                  <YAxis stroke="#9a9a9a" tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} fontSize={12} width={44} />
                  <Tooltip
                    contentStyle={{ background: "#fff", border: "1px solid #ededed", borderRadius: 12, fontSize: 12, boxShadow: "0 8px 24px rgba(0,0,0,.06)" }}
                    labelFormatter={(v) => `Launched ${v} day${v === 1 ? "" : "s"} ago (${dayLabel(Number(v) - 1)})`}
                    formatter={(v, name, item) => {
                      const age = Number((item?.payload as { age: number })?.age) - 1;
                      const c = cells.get(`${String(name)}:${age}`);
                      return [`${v}%  (${c?.alive ?? 0} of ${c?.n ?? 0})`, shortName(name as LaunchpadId)];
                    }}
                  />
                  {pads.map((p) => (
                    <Line key={p.id} dataKey={p.id} stroke={p.color} strokeWidth={2.25} dot={{ r: 3, strokeWidth: 0, fill: p.color }} connectNulls type="monotone" />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-muted max-w-xl">
                Past day 7, CoinGecko&apos;s index drops most dead launchpad pools, so a cohort can no longer be counted in full. A
                scheduled job keeps the history from 9 Dec 2026.
              </p>
              <Attribution />
            </div>
          </div>
          <RuleBox liqI={liqI} volI={volI} setLiqI={setLiqI} setVolI={setVolI} />
        </div>
      </Section>

      {/* Cohorts */}
      <Section id="cohorts" eyebrow="The Cohorts" title={<>Every day, a new <span className="accent-word">graveyard</span></>}
        sub="Launches per day are estimated from sampled time slices. Graduated means the bonding curve completed and the token moved to a DEX pool.">
        <div className="panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full bg-white p-1 border border-line">
              {pads.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setTab(p.id)}
                  className={`px-4 h-8 rounded-full text-[13px] transition-colors ${tab === p.id ? "bg-black text-white" : "text-ink/70 hover:text-ink"}`}
                >
                  {shortName(p.id)}
                </button>
              ))}
            </div>
            <Attribution />
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-[14px] num">
              <thead className="text-[12px] text-muted text-left">
                <tr>
                  <th className="py-2 pr-3 font-normal">Launched</th>
                  <th className="py-2 pr-3 font-normal text-right">Launches / day</th>
                  <th className="py-2 pr-3 font-normal text-right">Sampled</th>
                  <th className="py-2 pr-3 font-normal text-right">Graduated</th>
                  <th className="py-2 pr-3 font-normal text-right">Graduated, now dead</th>
                  <th className="py-2 pr-3 font-normal text-right">Median liquidity</th>
                  <th className="py-2 font-normal text-right">Alive now</th>
                </tr>
              </thead>
              <tbody>
                {ages.map((age) => {
                  const c = cells.get(`${tab}:${age}`);
                  const cnt = snap.counts.find((x) => x.lp === tab && x.age === age);
                  if (!c) return null;
                  const rate = c.alive / c.n;
                  return (
                    <tr key={age} className="border-t border-line">
                      <td className="py-3 pr-3">{dayLabel(age)}</td>
                      <td className="py-3 pr-3 text-right">{cnt ? `~${cnt.launchesPerDay.toLocaleString()}` : "–"}</td>
                      <td className="py-3 pr-3 text-right text-muted">{c.n.toLocaleString()}</td>
                      <td className="py-3 pr-3 text-right">{pct(c.grad / c.n)}</td>
                      <td className="py-3 pr-3 text-right">{c.grad ? pct((c.grad - c.gradAlive) / c.grad) : "–"}</td>
                      <td className="py-3 pr-3 text-right">{usd(median(c.liq))}</td>
                      <td className="py-3 text-right">
                        <span className={`inline-flex items-center justify-end gap-2 ${rate ? "text-alive" : "text-dead"}`}>
                          <span className="hidden sm:block h-1.5 rounded-full bg-current opacity-70" style={{ width: Math.max(4, Math.min(60, rate * 900)) }} />
                          {pct(rate, 2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      {/* Survivors vs dead */}
      <Survivors traits={snap.traits} />

      {/* Today's note */}
      <DailyNote tokens={snap.tokens} rule={rule} pumpPerDay={pumpPerDay} />

      {/* Post-mortems */}
      <Section id="post-mortems" eyebrow="The Post-mortems" title={<>Graduated, then <span className="accent-word">died</span></>}
        sub="Tokens that completed their bonding curve, reached at least $25k FDV on closing prices, and have since lost 85% or more.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {snap.postMortems.map((p) => (
            <Link key={p.m} href={`/token/${p.m}`} className="panel p-6 block group transition-colors hover:bg-panel-2">
              <div className="flex items-center gap-3">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt="" width={40} height={40} className="rounded-full grayscale group-hover:grayscale-0 transition" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white grid place-items-center text-muted">✝</div>
                )}
                <div className="min-w-0">
                  <div className="font-medium truncate tracking-[-0.02em]">{p.name}</div>
                  <div className="text-[12px] text-muted">
                    ${p.s} · {shortName(p.lp)}
                  </div>
                </div>
                <span className="ml-auto text-accent text-[22px] font-medium num">
                  {p.drawdown != null ? `-${pct(p.drawdown, 0)}` : ""}
                </span>
              </div>
              <div className="mt-5 flex items-end justify-between text-[13px] num">
                <div>
                  <div className="text-muted text-[12px]">Peak FDV</div>
                  <div className="text-[18px]">{usd(p.peakFdv)}</div>
                </div>
                <div className="text-muted">→</div>
                <div className="text-right">
                  <div className="text-muted text-[12px]">Now</div>
                  <div className="text-[18px]">{usd(p.nowFdv)}</div>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-line text-[12px] text-muted flex justify-between">
                <span>Launched {new Date(p.t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                {p.peakDay ? <span>Peaked {new Date(p.peakDay * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span> : null}
              </div>
            </Link>
          ))}
          {!snap.postMortems.length && <p className="text-sm text-muted">No qualifying post-mortems in this snapshot.</p>}
        </div>
        <div className="mt-4 text-right">
          <Attribution />
        </div>
      </Section>

      {/* CTA */}
      <section className="wrap mt-28">
        <div className="relative overflow-hidden rounded-[24px] bg-[radial-gradient(90%_120%_at_80%_0%,#ffd6e4_0%,#fff0f5_45%,#f9f9f9_100%)] px-8 py-16 md:px-14 text-center">
          <span className="eyebrow">The Wallet Check</span>
          <h2 className="mt-4 text-[34px] md:text-[48px] leading-[1.02]">
            Is your wallet a <span className="accent-word">graveyard</span>?
          </h2>
          <p className="mt-4 text-[15px] text-ink/70 max-w-lg mx-auto">
            Connect a Solana wallet and sign a message, or paste any address. See every token it traded, which ones died, and what they cost.
          </p>
          <div className="mt-7 flex justify-center gap-2">
            <Link href="/wallet" className="pill pill-dark">
              Check your wallet
            </Link>
            <Link href="/token" className="pill pill-light">
              Look up a token →
            </Link>
          </div>
        </div>
        <p className="mt-6 text-[12px] text-muted text-center">
          Snapshot {updated.toUTCString()} · {snap.tokens.length.toLocaleString()} tokens checked · {snap.calls.toLocaleString()} CoinGecko API
          calls. Retrospective research only: nothing here is a buy or sell recommendation.
        </p>
      </section>
    </div>
  );
}

function Section(props: { id: string; eyebrow: string; title: React.ReactNode; sub: string; children: React.ReactNode }) {
  return (
    <section id={props.id} className="wrap mt-28 scroll-mt-20">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <span className="eyebrow">{props.eyebrow}</span>
        <h2 className="mt-4 text-[34px] md:text-[44px] leading-[1.04]">{props.title}</h2>
        <p className="mt-3 text-[15px] text-ink/60">{props.sub}</p>
      </div>
      {props.children}
    </section>
  );
}

function Stat({ k, v, ours, accent }: { k: string; v: string; ours?: boolean; accent?: boolean }) {
  return (
    <div className="panel px-5 py-4">
      <div className="text-[12px] text-muted flex items-center justify-between gap-2">
        {k}
        {ours ? <span className="text-[10px] text-muted/80" title="Launch Graveyard label, computed from CoinGecko API fields">ours</span> : null}
      </div>
      <div className={`mt-1 text-[24px] tracking-[-0.03em] ${accent ? "text-accent" : ""}`}>{v}</div>
    </div>
  );
}

function RuleBox(props: { liqI: number; volI: number; setLiqI: (n: number) => void; setVolI: (n: number) => void }) {
  return (
    <div className="panel p-6 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[18px]">The alive rule</h3>
        <OursNote />
      </div>
      <p className="mt-2 text-[13px] text-ink/60">A token counts as alive when, summed across all its pools, both hold right now. Drag to test how much the curve depends on it.</p>
      <label className="mt-6 block">
        <div className="flex justify-between text-[13px]">
          <span className="text-ink/70">Liquidity at least</span>
          <span className="num font-medium">{usd(LIQ_STEPS[props.liqI])}</span>
        </div>
        <input type="range" min={0} max={LIQ_STEPS.length - 1} value={props.liqI} onChange={(e) => props.setLiqI(+e.target.value)} className="mt-2 w-full accent-[#ff4665]" />
      </label>
      <label className="mt-5 block">
        <div className="flex justify-between text-[13px]">
          <span className="text-ink/70">24h volume at least</span>
          <span className="num font-medium">{usd(VOL_STEPS[props.volI])}</span>
        </div>
        <input type="range" min={0} max={VOL_STEPS.length - 1} value={props.volI} onChange={(e) => props.setVolI(+e.target.value)} className="mt-2 w-full accent-[#ff4665]" />
      </label>
      <div className="mt-auto pt-6 text-[13px] font-medium">
        Launch → Bonding curve → Graduation → <span className="text-accent">Liquidity pulled</span>
      </div>
      <p className="mt-1 text-[12px] text-muted">The most common path in this data.</p>
    </div>
  );
}

function Survivors({ traits }: { traits: SlimSnapshot["traits"] }) {
  const alive = traits.filter((t) => t.alive);
  const dead = traits.filter((t) => !t.alive);
  const med = (xs: typeof traits, f: (t: (typeof traits)[number]) => number | null) => median(xs.map((t) => f(t) ?? NaN));
  const share = (xs: typeof traits, f: (t: (typeof traits)[number]) => boolean) => (xs.length ? xs.filter(f).length / xs.length : null);
  const n0 = (x: number | null) => (x == null ? "–" : Math.round(x).toLocaleString());
  const p0 = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
  const rows = (xs: typeof traits) => [
    ["Median GT score", n0(med(xs, (t) => t.gt))],
    ["Median holders", n0(med(xs, (t) => t.holders))],
    ["Median top-10 holder share", med(xs, (t) => t.top10) == null ? "–" : `${Math.round(med(xs, (t) => t.top10)!)}%`],
    ["Mint authority still set", p0(share(xs, (t) => t.mintAuth))],
    ["Freeze authority still set", p0(share(xs, (t) => t.freezeAuth))],
    ["Has a website, X or Telegram", p0(share(xs, (t) => t.socials))],
  ];
  const card = (title: string, sub: string, xs: typeof traits, flow: React.ReactNode, tone: "dead" | "alive") => (
    <div className={`rounded-[18px] p-7 ${tone === "alive" ? "bg-[linear-gradient(160deg,#fff0f5,#f9f9f9_60%)]" : "bg-panel"}`}>
      <h3 className="text-[20px]">{title}</h3>
      <p className="mt-1 text-[13px] text-ink/60">{sub}</p>
      <dl className="mt-6 space-y-0 text-[14px] num">
        {rows(xs).map(([k, v]) => (
          <div key={k} className="flex justify-between border-t border-line py-2.5">
            <dt className="text-ink/70">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 text-[13px] font-medium">{flow}</div>
    </div>
  );
  return (
    <Section id="survivors" eyebrow="The Difference" title={<>What <span className="accent-word">survivors</span> do differently</>}
      sub={`Token info for ${alive.length} alive and ${dead.length} dead launchpad tokens older than a day, under the default alive rule.`}>
      <div className="grid gap-4 md:grid-cols-2">
        {card(
          "Dead tokens",
          "The typical launch that didn't make it.",
          dead,
          <>Launch → {n0(med(dead, (t) => t.holders))} holders → top 10 hold it all → <span className="text-accent">Dead</span></>,
          "dead",
        )}
        {card(
          "Survivors",
          "Launches still trading with real liquidity.",
          alive,
          <>Launch → {n0(med(alive, (t) => t.holders))} holders → spread ownership → <span className="text-alive">Alive</span></>,
          "alive",
        )}
      </div>
      <div className="mt-4 flex justify-between items-center flex-wrap gap-2">
        <OursNote>alive / dead split</OursNote>
        <Attribution />
      </div>
    </Section>
  );
}

function DailyNote({ tokens, rule, pumpPerDay }: { tokens: Tok[]; rule: typeof DEFAULT_RULE; pumpPerDay: number }) {
  // Written from the computed numbers only, with a fixed template: no model, no invented figures.
  const cohort = (lp: LaunchpadId, age: number) => {
    const g = tokens.filter((t) => t.lp === lp && t.age === age);
    return { n: g.length, alive: g.filter((t) => isAlive(t, rule)).length };
  };
  const say = (c: { n: number; alive: number }) =>
    c.alive === 0 ? `none of the ${c.n.toLocaleString()} we checked` : `${c.alive} of ${c.n.toLocaleString()} (${pct(c.alive / c.n, 2)})`;
  const grads = tokens.filter((t) => t.grad && t.age >= 1);
  const gradDead = grads.filter((t) => !isAlive(t, rule)).length;
  const p1 = cohort("pump-fun", 1);
  const p6 = cohort("pump-fun", 6);
  const m1 = cohort("meteora-dbc", 1);
  const lines = [
    `pump.fun minted about ${Math.round(pumpPerDay).toLocaleString()} tokens a day this week.`,
    p1.n && p6.n ? `Of those launched yesterday, ${say(p1)} are still alive. Of those launched 6 days ago, ${say(p6)}.` : null,
    grads.length ? `Graduating is no rescue: ${pct(gradDead / grads.length, 0)} of the tokens that completed their bonding curve are already dead.` : null,
    m1.n ? `On Meteora DBC, ${say(m1)} of yesterday's launches survive.` : null,
  ].filter(Boolean) as string[];
  return (
    <section className="wrap mt-28">
      <div className="max-w-3xl mx-auto text-center">
        <span className="eyebrow">Today&apos;s Note</span>
        <div className="mt-6 space-y-3 text-[22px] md:text-[26px] leading-[1.3] tracking-[-0.02em]">
          {lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
        <div className="mt-7 flex flex-wrap justify-center items-center gap-3">
          <a
            className="pill pill-dark"
            href={`https://x.com/intent/tweet?text=${encodeURIComponent(lines.join(" ") + "\n\nvia Launch Graveyard, data from @coingecko API")}`}
            target="_blank"
            rel="noreferrer"
          >
            Share on X
          </a>
          <span className="chip">written by a fixed template from the numbers on this page</span>
        </div>
        <div className="mt-4">
          <Attribution />
        </div>
      </div>
    </section>
  );
}
