import type { Metadata } from "next";
import Link from "next/link";
import { Geist_Mono, Inter_Tight } from "next/font/google";
import { Attribution } from "@/components/Attribution";
import "./globals.css";

const display = Inter_Tight({ variable: "--font-display", subsets: ["latin"], weight: ["400", "500", "600"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Launch Graveyard: how long Solana launchpad tokens survive",
  description:
    "Survival curves, cohort stats and post-mortems for tokens launched on pump.fun, LetsBonk and Meteora DBC, plus a wallet check. Data powered by CoinGecko API.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${geistMono.variable}`}>
      <body className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md">
          <nav className="wrap h-14 grid grid-cols-[1fr_auto_1fr] items-center text-[13px]">
            <Link href="/" className="font-semibold tracking-[-0.04em] text-[17px] text-ink">
              launch<span className="text-accent">/</span>graveyard
            </Link>
            <div className="hidden md:flex items-center gap-7 text-ink/80">
              <Link href="/#survival" className="hover:text-accent">Survival</Link>
              <Link href="/#cohorts" className="hover:text-accent">Cohorts</Link>
              <Link href="/#survivors" className="hover:text-accent">Survivors</Link>
              <Link href="/#post-mortems" className="hover:text-accent">Post-mortems</Link>
              <Link href="/token" className="hover:text-accent">Token lookup</Link>
            </div>
            <div className="flex justify-end">
              <Link href="/wallet" className="pill pill-dark !h-8 !text-[13px]">Check your wallet</Link>
            </div>
          </nav>
        </header>
        <main className="flex-1 w-full">{children}</main>
        <footer className="mt-24 border-t border-line">
          <div className="wrap py-10 grid gap-6 md:grid-cols-[1.2fr_1fr] text-[13px] text-muted">
            <div>
              <div className="font-semibold tracking-[-0.04em] text-[17px] text-ink">
                launch<span className="text-accent">/</span>graveyard
              </div>
              <p className="mt-2 max-w-md">
                Retrospective research on Solana launchpad tokens. Alive, dead and survival rates are Launch Graveyard&apos;s own labels,
                not CoinGecko fields. Nothing here is financial advice.
              </p>
            </div>
            <div className="md:text-right space-y-2">
              <Attribution />
              <p>On-chain Solana data via the CoinGecko API (GeckoTerminal).</p>
              <p>
                <a className="hover:text-ink" href="https://github.com/ghostfreak135z/launch-graveyard" target="_blank" rel="noreferrer">
                  Source on GitHub ↗
                </a>
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
