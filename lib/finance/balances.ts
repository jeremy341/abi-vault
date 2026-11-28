export type BalanceTransaction = {
  type: string;
  amountMinor: string;
  fromWalletId: string | null;
  toWalletId: string | null;
};

function magnitude(value: bigint) {
  return value < BigInt(0) ? -value : value;
}

/**
 * Book balance per wallet: opening balance plus income, minus expenses, with transfers
 * moving money between wallets. Direction comes from the transaction type, so an amount
 * stored with a display sign (negative expense) is counted the same as an unsigned one.
 */
export function applyTransactionsToBalances(
  opening: ReadonlyMap<string, bigint>,
  transactions: readonly BalanceTransaction[],
) {
  const balances = new Map(opening);
  const add = (walletId: string, amount: bigint) =>
    balances.set(walletId, (balances.get(walletId) ?? BigInt(0)) + amount);

  for (const transaction of transactions) {
    const amount = magnitude(BigInt(transaction.amountMinor));
    if (transaction.type === "income" && transaction.toWalletId) add(transaction.toWalletId, amount);
    if (transaction.type === "expense" && transaction.fromWalletId) add(transaction.fromWalletId, -amount);
    if (transaction.type === "transfer") {
      if (transaction.fromWalletId) add(transaction.fromWalletId, -amount);
      if (transaction.toWalletId) add(transaction.toWalletId, amount);
    }
  }

  return balances;
}
