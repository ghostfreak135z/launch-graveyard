import { redirect } from "next/navigation";
import { loadSnapshot } from "@/lib/data";
import Link from "next/link";

export default async function TokenSearch({ searchParams }: PageProps<"/token">) {
  const q = (await searchParams).mint;
  if (typeof q === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q.trim())) redirect(`/token/${q.trim()}`);
  const snap = await loadSnapshot();
  return (
    <div className="wrap pt-20 pb-10"><div className="max-w-2xl mx-auto text-center">
      <span className="eyebrow">Token Post-mortem</span>
      <h1 className="mt-4 text-[40px] md:text-[56px] leading-[1.02]">Every token leaves a <span className="accent-word">trail</span></h1>
      <p className="text-ink/60 mt-4 text-[15px]">
        Paste any Solana token mint to see its price history, holder count over time, top holders and a survival verdict.
      </p>
      <form className="mt-8 flex gap-2 p-1.5 rounded-full bg-panel">
        <input name="mint" placeholder="Token mint address" className="flex-1 bg-transparent px-4 py-2 text-sm font-mono outline-none" />
        <button className="pill pill-dark">Inspect</button>
      </form>
      {typeof q === "string" && q ? <p className="text-dead text-sm mt-2">That doesn&apos;t look like a Solana mint address.</p> : null}
      {snap?.postMortems.length ? (
        <div className="mt-12 text-left">
          <h2 className="text-[13px] text-muted text-center">Recent post-mortems</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 text-sm">
            {snap.postMortems.slice(0, 8).map((p) => (
              <li key={p.m}>
                <Link href={`/token/${p.m}`} className="panel block px-4 py-3 hover:bg-panel-2 transition-colors">
                  {p.name} <span className="text-muted">${p.s}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div></div>
  );
}
