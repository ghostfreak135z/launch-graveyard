import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Attribution } from "@/components/Attribution";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Launch Graveyard: how long Solana launchpad tokens survive",
  description:
    "Survival curves, cohort stats and post-mortems for tokens launched on pump.fun, LetsBonk and Meteora DBC, plus a wallet check. Data powered by CoinGecko API.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="min-h-screen flex flex-col">
        <header className="border-b border-line">
          <nav className="mx-auto max-w-6xl px-5 h-14 flex items-center gap-6 text-sm">
            <Link href="/" className="font-semibold tracking-tight text-ink flex items-center gap-2">
              <span aria-hidden className="text-accent">✝</span> Launch Graveyard
            </Link>
            <Link href="/" className="text-muted hover:text-ink">Survival</Link>
            <Link href="/token" className="text-muted hover:text-ink">Token post-mortem</Link>
            <Link href="/wallet" className="text-muted hover:text-ink">Wallet check</Link>
            <span className="ml-auto hidden sm:block"><Attribution /></span>
          </nav>
        </header>
        <main className="flex-1 mx-auto w-full max-w-6xl px-5 py-8">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-6 text-xs text-muted flex flex-wrap gap-x-6 gap-y-2 items-center">
            <Attribution />
            <span>On-chain Solana data via the CoinGecko API (GeckoTerminal).</span>
            <span>Alive, dead and survival rates are Launch Graveyard&apos;s own labels, not CoinGecko fields. Not financial advice.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
