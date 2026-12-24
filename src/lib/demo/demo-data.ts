export type DemoTransaction = {
  id: string;
  description: string;
  category: string;
  amount: number; // positive = income, negative = expense
  dateISO: string;
};

export type DemoBudget = { category: string; limit: number };
export type DemoGoal = { name: string; target: number; saved: number };

export type DemoState = {
  openingBalance: number;
  transactions: DemoTransaction[];
  budgets: DemoBudget[];
  goals: DemoGoal[];
};

function isoDaysAgo(now: Date, days: number): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Fictional data for the public demo. Nothing here is read from or sent to a database. */
export function createDemoState(now = new Date()): DemoState {
  const seed: Array<[string, string, number, number]> = [
    // description, category, amount, days ago
    ["Monthly salary", "Income", 3200, 18],
    ["Rent — Dublin", "Housing", -1150, 17],
    ["Groceries — Tesco", "Food", -86.4, 15],
    ["Leap Card top-up", "Transport", -30, 14],
    ["Electricity bill", "Bills", -74.2, 12],
    ["Freelance website deposit", "Income", 450, 10],
    ["Groceries — Lidl", "Food", -54.75, 8],
    ["Gym membership", "Health", -39, 7],
    ["Coffee with a client", "Food", -12.5, 5],
    ["Internet bill", "Bills", -45, 4],
    ["Cinema tickets", "Leisure", -28, 2],
    ["Groceries — Dunnes", "Food", -63.1, 1],
    ["Clothes — shopping", "Shopping", -284.5, 6],
    ["Taxi to the airport", "Transport", -46, 3],
    ["Pharmacy", "Health", -68.05, 9],
    ["Concert tickets", "Leisure", -85, 11],
    ["Phone bill", "Bills", -35, 13],
    ["Dinner with friends", "Food", -79, 4],
  ];

  return {
    openingBalance: 1011.25,
    transactions: seed.map(([description, category, amount, daysAgo], index) => ({
      id: `demo-${index + 1}`,
      description,
      category,
      amount,
      dateISO: isoDaysAgo(now, daysAgo),
    })),
    budgets: [
      { category: "Food", limit: 350 },
      { category: "Transport", limit: 120 },
      { category: "Bills", limit: 220 },
      { category: "Leisure", limit: 150 },
      { category: "Shopping", limit: 350 },
    ],
    goals: [
      { name: "Trip to Italy", target: 5000, saved: 0 },
      { name: "Emergency fund", target: 5000, saved: 3250 },
      { name: "New laptop", target: 1800, saved: 410 },
    ],
  };
}

export type DemoSummary = {
  balance: number;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number; // 0..1, share of income kept
  spentByCategory: Array<{ category: string; spent: number }>;
};

export function summarizeDemo(state: DemoState): DemoSummary {
  let income = 0;
  let expenses = 0;
  const byCategory = new Map<string, number>();

  for (const transaction of state.transactions) {
    if (transaction.amount >= 0) {
      income += transaction.amount;
    } else {
      expenses += -transaction.amount;
      byCategory.set(
        transaction.category,
        (byCategory.get(transaction.category) ?? 0) + -transaction.amount,
      );
    }
  }

  const net = income - expenses;
  return {
    balance: state.openingBalance + net,
    income,
    expenses,
    net,
    savingsRate: income > 0 ? Math.max(0, Math.min(1, net / income)) : 0,
    spentByCategory: [...byCategory.entries()]
      .map(([category, spent]) => ({ category, spent }))
      .sort((a, b) => b.spent - a.spent),
  };
}

export function formatEuro(value: number, locale = "en-IE"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
  }).format(value);
}
