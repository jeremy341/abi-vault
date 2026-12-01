import { Card, Page, SkeletonRows } from "@/components/kit";

export default function Loading() {
  return <Page title="Erstattungen"><Card flush><SkeletonRows label="Erstattungsanträge werden geladen." /></Card></Page>;
}
