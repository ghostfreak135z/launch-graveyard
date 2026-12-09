"use client";

import { useEffect, useRef } from "react";

// One dot per sampled token: they fade from pink to grey as they "die", except the survivors.
// Purely decorative; the real numbers are in the headline and the charts below.
export function HeroField({ total, alive }: { total: number; alive: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let start = 0;

    const draw = (t: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const n = Math.max(1, total);
      // pick a grid that fills the box
      const cols = Math.ceil(Math.sqrt((n * w) / h));
      const rows = Math.ceil(n / cols);
      const gx = w / cols;
      const gy = h / rows;
      const r = Math.max(1, Math.min(gx, gy) * 0.26);
      if (!start) start = t;
      const p = reduce ? 1 : Math.min(1, (t - start) / 2600);
      // survivors sit near the centre-right of the field
      const survivors = new Set<number>();
      for (let k = 0; k < Math.min(alive, 3); k++) {
        const row = Math.floor(rows * (0.42 + 0.12 * k));
        const col = Math.floor(cols * (0.62 + 0.05 * k));
        survivors.add(Math.min(n - 1, row * cols + col));
      }
      for (let i = 0; i < n; i++) {
        const x = (i % cols) * gx + gx / 2;
        const y = Math.floor(i / cols) * gy + gy / 2;
        // each dot dies at its own moment during the intro
        const dieAt = ((i * 2654435761) % 1000) / 1000;
        const dead = !survivors.has(i) && p > dieAt;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = dead ? "rgba(0,0,0,0.09)" : "rgba(255,70,101,0.85)";
        ctx.fill();
      }
      for (const i of survivors) {
        const x = (i % cols) * gx + gx / 2;
        const y = Math.floor(i / cols) * gy + gy / 2;
        const pulse = reduce ? 1 : 1 + 0.25 * Math.sin(t / 380);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 9 * pulse);
        g.addColorStop(0, "rgba(255,70,101,0.55)");
        g.addColorStop(1, "rgba(255,205,234,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 9 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ff4665";
        ctx.beginPath();
        ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [total, alive]);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
