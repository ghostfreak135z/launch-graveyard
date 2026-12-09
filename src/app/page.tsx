import { Dashboard } from "@/components/Dashboard";
import { loadSnapshot } from "@/lib/data";
import { slim } from "@/lib/types";

export const revalidate = 900;

export default async function Home() {
  const snap = await loadSnapshot();
  if (!snap) {
    return (
      <div className="panel p-6 max-w-xl">
        <h1 className="text-xl font-semibold">No snapshot yet</h1>
        <p className="text-muted mt-2 text-sm">
          Run <code>npm run snapshot</code> with your CoinGecko API key in <code>.env.local</code>, then reload.
        </p>
      </div>
    );
  }
  return <Dashboard snap={slim(snap)} />;
}
