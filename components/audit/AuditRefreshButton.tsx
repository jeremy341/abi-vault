"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/kit";

export function AuditRefreshButton() {
  const router = useRouter();
  return <Button onClick={() => router.refresh()}>Erneut laden</Button>;
}
