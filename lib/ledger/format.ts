const MINUS = "−";
const NBSP = " ";

const wholeFormat = new Intl.NumberFormat("de-DE");

export type MinorInput = bigint | number | string;
export type SignMode = "negative" | "always" | "never";

export type FormatEuroOptions = {
  /** negative: only minus. always: plus and minus. never: absolute value. */
  sign?: SignMode;
  symbol?: boolean;
};

function toMinor(value: MinorInput) {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.round(value));
  return BigInt(value);
}

/** Splits an amount so the cents can be set quietly next to the whole part. */
export function splitAmount(value: MinorInput, options: Pick<FormatEuroOptions, "sign"> = {}) {
  const signMode = options.sign ?? "negative";
  const minor = toMinor(value);
  const zero = BigInt(0);
  const negative = minor < zero;
  const absolute = negative ? -minor : minor;
  const hundred = BigInt(100);

  let sign = "";
  if (signMode !== "never" && minor !== zero) {
    if (negative) sign = MINUS;
    else if (signMode === "always") sign = "+";
  }

  return {
    sign,
    whole: wholeFormat.format(absolute / hundred),
    fraction: String(absolute % hundred).padStart(2, "0"),
  };
}

/** The one money formatter: typographic minus, de-DE grouping, non-breaking euro sign. */
export function formatEuro(value: MinorInput, options: FormatEuroOptions = {}) {
  const { sign, whole, fraction } = splitAmount(value, options);
  const symbol = options.symbol ?? true;
  return `${sign}${whole},${fraction}${symbol ? `${NBSP}€` : ""}`;
}

/** Value at progress t (0..1) between two amounts, always a whole number of cents. */
export function interpolateMinor(from: bigint, to: bigint, progress: number) {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  return from + BigInt(Math.round(Number(to - from) * progress));
}
