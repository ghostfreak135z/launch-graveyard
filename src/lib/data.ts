import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Snapshot } from "./types";

// Snapshot source: SNAPSHOT_URL (the data branch, refreshed by the scheduled job) when set,
// otherwise the data/snapshot.json written by `npm run snapshot`.
export async function loadSnapshot(): Promise<Snapshot | null> {
  const url = process.env.SNAPSHOT_URL;
  if (url) {
    try {
      const r = await fetch(url, { next: { revalidate: 900 } });
      if (r.ok) return (await r.json()) as Snapshot;
    } catch {}
  }
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data", "snapshot.json"), "utf8")) as Snapshot;
  } catch {
    return null;
  }
}
