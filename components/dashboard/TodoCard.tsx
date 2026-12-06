"use client";

import { ArrowLeftRight, Banknote, CalendarClock, CircleCheck, FileText, Landmark, ReceiptText, ShieldAlert, ShieldCheck } from "lucide-react";
import { Alert, Button, Card, EmptyState, List, Row, SkeletonRows, Tile } from "@/components/kit";
import type { TodoItem, TodoKind } from "@/lib/finance/todo";

const ICONS: Record<TodoKind, typeof Banknote> = {
  difference: ShieldAlert,
  confirm: ShieldCheck,
  count: Banknote,
  missing: ReceiptText,
  review: FileText,
  unassigned: ArrowLeftRight,
  reimbursement: Banknote,
  bank: Landmark,
  period: CalendarClock,
};

/** The committee's open work. "Nothing to do" is only claimed when every source answered. */
export function TodoCard({ items, loading, incomplete, onRetry }: {
  items: TodoItem[];
  loading: boolean;
  incomplete: boolean;
  onRetry: () => void;
}) {
  return (
    <Card title="Zu erledigen" count={items.length || undefined} flush clip className="overview-todo">
      {items.length ? (
        <List>
          {items.map((item) => {
            const Icon = ICONS[item.kind];
            return (
              <Row
                key={item.id}
                href={item.href}
                leading={<Tile tone={item.tone}><Icon /></Tile>}
                title={item.title}
                subtitle={item.detail}
              />
            );
          })}
        </List>
      ) : null}
      {loading ? (
        <SkeletonRows rows={items.length ? 1 : 3} label="Offene Aufgaben werden geladen…" />
      ) : incomplete ? (
        <div className="overview-todo-note">
          <Alert tone="warning" action={<Button size="sm" onClick={onRetry}>Erneut laden</Button>}>
            Nicht alles konnte geprüft werden.
          </Alert>
        </div>
      ) : items.length ? null : (
        <EmptyState size="sm" icon={<CircleCheck />} title="Nichts offen" description="Kasse, Belege und Abschlüsse sind auf Stand." />
      )}
    </Card>
  );
}
