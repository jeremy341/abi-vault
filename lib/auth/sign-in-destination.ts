const DEFAULT_DESTINATION = "/dashboard";
const INTERNAL_ORIGIN = "https://abi-vault.invalid";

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
