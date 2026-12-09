import { redirect } from "next/navigation";
import { loadSnapshot } from "@/lib/data";
import Link from "next/link";

export default async function TokenSearch({ searchParams }: PageProps<"/token">) {
  const q = (await searchParams).mint;
  if (typeof q === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q.trim())) redirect(`/token/${q.trim()}`);
  const snap = await loadSnapshot();
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Token post-mortem</h1>
      <p className="text-muted mt-2 text-sm">
        Paste any Solana token mint to see its price history, holder count over time, top holders and a survival verdict.
      </p>
      <form className="mt-5 flex gap-2">
        <input name="mint" placeholder="Token mint address" className="flex-1 bg-panel border border-line rounded-md px-3 py-2 text-sm font-mono" />
        <button className="bg-accent text-black rounded-md px-4 text-sm font-medium">Inspect</button>
      </form>
      {typeof q === "string" && q ? <p className="text-dead text-sm mt-2">That doesn&apos;t look like a Solana mint address.</p> : null}
      {snap?.postMortems.length ? (
        <div className="mt-8">
          <h2 className="text-sm text-muted">Recent post-mortems</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {snap.postMortems.slice(0, 8).map((p) => (
              <li key={p.m}>
                <Link href={`/token/${p.m}`} className="hover:text-accent">
                  {p.name} <span className="text-muted">${p.s}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
