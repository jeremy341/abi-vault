import Link from "next/link";

type AbiLogoProps = {
  className?: string;
  size?: "default" | "large";
  compact?: boolean;
};

export default function AbiLogo({
  className = "",
  size = "default",
  compact = false,
}: AbiLogoProps) {
  const isLarge = size === "large";

  return (
    <Link
      href="/"
      className={`brand-link flex min-h-11 items-center ${isLarge ? "gap-3" : "gap-2.5"} rounded-[10px] ${className}`}
      aria-label="Abi Vault Startseite"
    >
      <span
        aria-hidden="true"
        className={`flex items-center justify-center rounded-[14px] bg-[var(--accent-hover)] font-bold text-[var(--primary-foreground)] ${isLarge ? "h-10 w-10 text-base" : "h-8 w-8 text-sm"}`}
      >
        A
      </span>

      {compact ? null : (
        <span
          className={`${isLarge ? "text-base" : "text-sm"} font-semibold tracking-[-0.02em] text-[var(--ui-ink)]`}
        >
          Abi Vault
        </span>
      )}
    </Link>
  );
}
