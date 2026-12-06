/**
 * Changes the address bar without a navigation. Next.js keeps useSearchParams in step, as long
 * as the state passed is null (its own history state would be treated as already handled).
 */
export function setQueryParam(name: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(name);
  else url.searchParams.set(name, value);
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}
