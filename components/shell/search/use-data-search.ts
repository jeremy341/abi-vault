import { useEffect, useMemo, useState, type RefObject } from "react";
import { useAuth } from "@clerk/nextjs";
import { searchEverything } from "@/features/search/actions";
import { normalizeSearchInput, type SearchResponse } from "@/features/search/results";

export function useDataSearch(input: string, content: RefObject<HTMLElement | null>) {
  const { orgId, userId } = useAuth();
  const request = useMemo(() => ({ query: normalizeSearchInput(input), orgId, userId }), [input, orgId, userId]);
  const [settled, setSettled] = useState<{ request: typeof request; response: SearchResponse } | null>(null);

  useEffect(() => {
    if (!request.query) return;
    const panel = content.current?.closest<HTMLElement>(".shell-palette");
    if (!panel) return;
    let active = true;
    // The dialog stays mounted during its closing animation.
    const isOpen = () => active && panel.isConnected && panel.dataset.phase !== "exit";
    const timer = window.setTimeout(() => {
      if (!isOpen()) return;
      void searchEverything(request.query).then(
        (response) => { if (isOpen()) setSettled({ request, response }); },
        () => { if (isOpen()) setSettled({ request, response: { groups: [], failed: true } }); },
      );
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [content, request]);

  const response = settled?.request === request ? settled.response : null;
  return { enabled: Boolean(request.query), response };
}
