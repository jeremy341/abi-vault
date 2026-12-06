const DEFAULT_DESTINATION = "/dashboard";
const INTERNAL_ORIGIN = "https://abi-vault.invalid";

export type AuthEntryMode = "sign-in" | "sign-up";

export function signInDestination(value: string | string[] | undefined): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u0020\u007f]/.test(value)
  ) return DEFAULT_DESTINATION;

  try {
    const url = new URL(value, INTERNAL_ORIGIN);
    const decodedPath = decodeURIComponent(url.pathname);
    if (
      url.origin !== INTERNAL_ORIGIN ||
      /^\/(?:sign-in|sign-up)(?:\/|$)/.test(decodedPath) ||
      decodedPath.startsWith("//") ||
      decodedPath.includes("\\")
    ) return DEFAULT_DESTINATION;

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_DESTINATION;
  }
}

/** Build a same-origin Clerk cross-link while carrying only a safe return path. */
export function authEntryHref(mode: AuthEntryMode, destination: string): string {
  const query = new URLSearchParams({ redirect_url: signInDestination(destination) });
  return `/${mode}?${query.toString()}`;
}

/** Only ordinary entry visits may skip the widget; Clerk owns all continuation steps. */
export function isBaseAuthEntry(steps: string[] | undefined, query: Record<string, unknown>) {
  return !steps?.length && !Object.keys(query).some(key => key.startsWith("__clerk") || key === "ticket");
}
