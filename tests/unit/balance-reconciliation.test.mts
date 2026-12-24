import assert from "node:assert/strict";
import { test } from "node:test";
import { planBalanceReconciliation } from "../../src/lib/domain/balance-reconciliation.ts";
import type { Transaction } from "../../src/components/transactions/transaction-model.ts";

let sequence = 0;
function tx(dateISO: string, type: "income" | "expense", amount: number): Transaction {
  sequence += 1;
  return {
    id: `tx-${sequence}`,
    description: "Row",
    payment: "Not specified",
    date: dateISO,
    dateISO,
    origin: "Imported",
    type,
    amount,
    category: null,
    categoryColor: null,
    classification: {
      kind: "uncategorized", categoryId: null, categoryNameSnapshot: null,
      categoryColorSnapshot: null, normalizedCategorySnapshot: null,
    },
  };
}

const history = [
  tx("2026-08-03", "income", 3000),
  tx("2026-08-10", "expense", 1150),
  tx("2026-09-03", "income", 3000),
  tx("2026-09-10", "expense", 200.5),
];

test("without opening settings, the opening balance is derived backwards from the statement", () => {
  // Net through 2026-09-10 = 3000 - 1150 + 3000 - 200.50 = 4649.50.
  // Statement says 5000, so the account must have started at 350.50.
  const plan = planBalanceReconciliation({
    settings: null, transactions: history, statementBalance: 5000, statementDate: "2026-09-10",
  });
  assert.equal(plan.appBalanceAtStatementDate, null);
  assert.equal(plan.difference, null);
  assert.deepEqual(plan.nextSettings, { openingBalance: 350.5, openingDate: "2026-08-03" });
  assert.equal(plan.resultingCurrentBalance, 5000);
  assert.equal(plan.transactionsThroughStatementDate, 4);
});

test("with opening settings, the difference adjusts only the opening balance", () => {
  const plan = planBalanceReconciliation({
    settings: { openingBalance: 0, openingDate: "2026-08-01" },
    transactions: history, statementBalance: 5000, statementDate: "2026-09-10",
  });
  assert.equal(plan.appBalanceAtStatementDate, 4649.5);
  assert.equal(plan.difference, 350.5);
  assert.deepEqual(plan.nextSettings, { openingBalance: 350.5, openingDate: "2026-08-01" });
  assert.equal(plan.resultingCurrentBalance, 5000);
});

test("transactions after the statement date do not affect the difference but move the current balance", () => {
  const withLater = [...history, tx("2026-09-20", "expense", 100), tx("2026-10-03", "income", 3000)];
  const plan = planBalanceReconciliation({
    settings: { openingBalance: 350.5, openingDate: "2026-08-01" },
    transactions: withLater, statementBalance: 5000, statementDate: "2026-09-10",
  });
  assert.equal(plan.difference, 0);
  assert.equal(plan.resultingCurrentBalance, 7900);
});

test("transactions before the opening date are excluded from the app balance", () => {
  const plan = planBalanceReconciliation({
    settings: { openingBalance: 1000, openingDate: "2026-09-01" },
    transactions: history, statementBalance: 3799.5, statementDate: "2026-09-10",
  });
  // Only September rows count: 1000 + 3000 - 200.50 = 3799.50.
  assert.equal(plan.appBalanceAtStatementDate, 3799.5);
  assert.equal(plan.difference, 0);
  assert.equal(plan.transactionsThroughStatementDate, 2);
});

test("negative statement balances (overdraft) reconcile too", () => {
  const plan = planBalanceReconciliation({
    settings: null,
    transactions: [tx("2026-09-01", "expense", 80)],
    statementBalance: -25.25, statementDate: "2026-09-30",
  });
  assert.deepEqual(plan.nextSettings, { openingBalance: 54.75, openingDate: "2026-09-01" });
  assert.equal(plan.resultingCurrentBalance, -25.25);
});

test("no transactions anchors the opening balance at the statement date", () => {
  const plan = planBalanceReconciliation({
    settings: null, transactions: [], statementBalance: 1234.56, statementDate: "2026-09-30",
  });
  assert.deepEqual(plan.nextSettings, { openingBalance: 1234.56, openingDate: "2026-09-30" });
  assert.equal(plan.resultingCurrentBalance, 1234.56);
});

test("cent-level arithmetic stays exact across many rows", () => {
  const rows = Array.from({ length: 392 }, (_, index) => tx("2026-09-01", "expense", (10 + (index % 7)) / 100));
  const plan = planBalanceReconciliation({
    settings: { openingBalance: 10000, openingDate: "2026-08-01" },
    transactions: rows, statementBalance: 9900, statementDate: "2026-09-30",
  });
  assert.equal(plan.resultingCurrentBalance, 9900);
});

test("invalid statement date or balance is rejected", () => {
  assert.throws(() => planBalanceReconciliation({
    settings: null, transactions: [], statementBalance: 10, statementDate: "30/09/2026",
  }));
  assert.throws(() => planBalanceReconciliation({
    settings: null, transactions: [], statementBalance: Number.NaN, statementDate: "2026-09-30",
  }));
});
