import Link from "next/link";

export type MarketMode = "overview" | "india" | "equities" | "crypto" | "fx";

const marketModes: readonly {
  readonly id: MarketMode;
  readonly href: string;
  readonly label: string;
}[] = [
  { id: "overview", href: "/markets/overview", label: "Overview" },
  { id: "india", href: "/markets", label: "Indian markets" },
  { id: "equities", href: "/markets/equities", label: "Equities" },
  { id: "crypto", href: "/markets/crypto", label: "Crypto" },
  { id: "fx", href: "/markets/fx", label: "Forex" }
];

export function MarketModeNav({
  current,
  className
}: {
  readonly current: MarketMode;
  readonly className?: string;
}) {
  return (
    <nav className={className} aria-label="Market type">
      {marketModes.map((mode) => (
        <Link
          key={mode.id}
          href={mode.href}
          aria-current={mode.id === current ? "page" : undefined}
        >
          {mode.label}
        </Link>
      ))}
    </nav>
  );
}
