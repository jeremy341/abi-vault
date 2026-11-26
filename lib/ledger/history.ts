/* How a register's balance moved over the last weeks. */

import { addDays } from "@/lib/ui/calendar";

type Movement = { date: string; type: string; amountMinor: number | string; fromWalletId?: string | null; toWalletId?: string | null };

function change(movement: Movement, walletId: string) {
  const amount = Math.abs(Number(movement.amountMinor));
  if (movement.type === "income") return movement.toWalletId === walletId ? amount : 0;
  if (movement.type === "expense") return movement.fromWalletId === walletId ? -amount : 0;
  return (movement.toWalletId === walletId ? amount : 0) - (movement.fromWalletId === walletId ? amount : 0);
}

/** The balance at the end of each of the last `days` days, ending with today's known balance. */
export function balanceHistory({ walletId, balanceMinor, movements, today, days }: {
  walletId: string;
  balanceMinor: number;
  movements: ReadonlyArray<Movement>;
  today: string;
  days: number;
}) {
  const perDay = new Map<string, number>();
  for (const movement of movements) {
    const delta = change(movement, walletId);
    if (delta) perDay.set(movement.date, (perDay.get(movement.date) ?? 0) + delta);
  }
  /* Walk backwards from today, undoing each day's movements. Later bookings are undone first. */
  let balance = balanceMinor;
  for (const [date, delta] of perDay) if (date > today) balance -= delta;
  const points: Array<{ date: string; balanceMinor: number }> = [];
  for (let back = 0; back < days; back += 1) {
    const date = addDays(today, -back);
    points.push({ date, balanceMinor: balance });
    balance -= perDay.get(date) ?? 0;
  }
  return points.reverse();
}
