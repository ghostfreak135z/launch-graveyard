"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const tip = { background: "#fff", border: "1px solid #ededed", borderRadius: 12, fontSize: 12, boxShadow: "0 8px 24px rgba(0,0,0,.06)" };
const short = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const price = (v: number) => (v >= 1 ? `$${v.toFixed(2)}` : `$${v.toPrecision(3)}`);

export function PriceChart({ candles, unit }: { candles: { t: number; c: number; v: number }[]; unit: string }) {
  const data = candles.map((c) => ({ t: c.t * 1000, c: c.c, v: c.v }));
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="pg" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ff4665" stopOpacity={0.35} />
              <stop offset="1" stopColor="#ff4665" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e8e8e8" vertical={false} />
          <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={short} stroke="#9a9a9a" tickLine={false} axisLine={false} fontSize={11} />
          <YAxis dataKey="c" tickFormatter={price} stroke="#9a9a9a" tickLine={false} axisLine={false} fontSize={11} width={70} />
          <Tooltip
            contentStyle={tip}
            labelFormatter={(t) => new Date(Number(t)).toUTCString().slice(0, 22)}
            formatter={(v, n) => (n === "c" ? [price(Number(v)), `Close (${unit})`] : [v, n])}
          />
          <Area dataKey="c" stroke="#ff4665" fill="url(#pg)" strokeWidth={2} type="monotone" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HoldersChart({ series }: { series: { t: string; n: number }[] }) {
  const data = series.map((s) => ({ t: Date.parse(s.t), n: s.n }));
  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#e8e8e8" vertical={false} />
          <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={short} stroke="#9a9a9a" tickLine={false} axisLine={false} fontSize={11} />
          <YAxis dataKey="n" stroke="#9a9a9a" tickLine={false} axisLine={false} fontSize={11} width={50} />
          <Tooltip contentStyle={tip} labelFormatter={(t) => short(Number(t))} formatter={(v) => [Number(v).toLocaleString(), "Holders"]} />
          <Area dataKey="n" stroke="#7d2bc4" fill="#7d2bc41a" strokeWidth={2} type="stepAfter" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
