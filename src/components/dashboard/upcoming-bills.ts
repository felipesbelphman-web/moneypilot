import type { Transaction } from "@/components/transactions/transaction-model";

export type UpcomingBill = {
  description: string;
  category: string | null;
  amount: number;
  dueDateISO: string;
  occurrences: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function normalize(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ").replace(/\d+/g, "#");
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Predicts upcoming bills from recurring expenses already in the user's
 * history — no new table, no manual setup. A bill is the same description
 * charged in at least two different months at a roughly monthly rhythm;
 * the next due date is the last charge plus the typical interval.
 * Amounts are estimates from the latest charge and labelled as such in UI.
 */
export function predictUpcomingBills(
  transactions: readonly Transaction[],
  today = new Date(),
  horizonDays = 35,
  limit = 4,
): UpcomingBill[] {
  const groups = new Map<string, Transaction[]>();
  for (const transaction of transactions) {
    if (transaction.type !== "expense") continue;
    const key = normalize(transaction.description);
    const group = groups.get(key) ?? [];
    group.push(transaction);
    groups.set(key, group);
  }

  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const bills: UpcomingBill[] = [];

  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    const months = new Set(sorted.map((item) => item.dateISO.slice(0, 7)));
    if (sorted.length < 2 || months.size < 2) continue;

    const intervals: number[] = [];
    for (let index = 1; index < sorted.length; index += 1) {
      const days = (Date.parse(sorted[index].dateISO) - Date.parse(sorted[index - 1].dateISO)) / DAY_MS;
      if (days >= 20 && days <= 45) intervals.push(days);
    }
    if (intervals.length === 0) continue;

    const last = sorted[sorted.length - 1];
    const interval = Math.round(median(intervals));
    let due = Date.parse(last.dateISO) + interval * DAY_MS;
    // If the predicted date already passed, the charge presumably happened
    // or was missed; roll forward one cycle instead of showing it overdue.
    while (due < todayStart) due += interval * DAY_MS;
    if (due - todayStart > horizonDays * DAY_MS) continue;

    bills.push({
      description: last.description,
      category: last.category,
      amount: last.amount,
      dueDateISO: new Date(due).toISOString().slice(0, 10),
      occurrences: sorted.length,
    });
  }

  return bills.sort((a, b) => a.dueDateISO.localeCompare(b.dueDateISO)).slice(0, Math.max(0, limit));
}
