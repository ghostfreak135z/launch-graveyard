// CoinGecko attribution, placed next to every data set (per the CoinGecko attribution guide).
export function Attribution({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://www.coingecko.com/en/api/?utm_source=launch-graveyard&utm_medium=referral"
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-ink ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/cg-symbol.svg" alt="CoinGecko" width={14} height={14} />
      <span>Data powered by CoinGecko API</span>
    </a>
  );
}

export function OursNote({ children }: { children?: React.ReactNode }) {
  return (
    <span className="chip" title="Computed by Launch Graveyard from CoinGecko API fields. Not a CoinGecko label.">
      Launch Graveyard label{children ? <>: {children}</> : null}
    </span>
  );
}
