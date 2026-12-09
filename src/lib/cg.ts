import "server-only";

// Server-side CoinGecko client. The API key is read from the environment and never sent to the browser.
const BASE = process.env.COINGECKO_API_BASE || "https://pro-api.coingecko.com/api/v3";

export class CgError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function cg<T = unknown>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  opts: { revalidate?: number } = {},
): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CgError(500, "COINGECKO_API_KEY is not set");
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      headers: { accept: "application/json", "x-cg-pro-api-key": key },
      next: { revalidate: opts.revalidate ?? 600 },
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new CgError(res.status, `CoinGecko ${res.status} on ${path}`);
    return (await res.json()) as T;
  }
  throw new CgError(429, `CoinGecko rate limit on ${path}`);
}
