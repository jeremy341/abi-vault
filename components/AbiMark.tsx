import { cn } from "@/lib/utils";

/*
 * The Abi Vault logo: an A that keeps a coin. The two legs are the roof over the money,
 * and the coin stands where the crossbar would be.
 *
 * The same shapes are in app/icon.svg, public/logo.svg and (rendered) app/favicon.ico.
 */

const ROOF = "M13 50 L32 13 L51 50";

type AbiMarkProps = {
  /** Only the letter, in the current text colour, without the square behind it. */
  bare?: boolean;
  className?: string;
};

export function AbiMark({ bare, className }: AbiMarkProps) {
  const letter = (
    <>
      <path className="abi-mark-roof" d={ROOF} />
      <circle className="abi-mark-coin" cx="32" cy="48" r="7" />
    </>
  );

  return (
    <svg
      className={cn("abi-mark", className)}
      data-bare={bare || undefined}
      viewBox={bare ? "8 8 48 47" : "0 0 64 64"}
      aria-hidden="true"
      focusable="false"
    >
      {bare ? letter : (
        <>
          <rect className="abi-mark-tile" width="64" height="64" rx="17" />
          {/* Moves the letter's middle (32, 31.5) to the middle of the square and gives it air. */}
          <g transform="translate(32 32) scale(.82) translate(-32 -31.5)">{letter}</g>
        </>
      )}
    </svg>
  );
}
