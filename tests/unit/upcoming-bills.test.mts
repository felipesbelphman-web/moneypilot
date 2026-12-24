import assert from "node:assert/strict";
import test from "node:test";
import { predictUpcomingBills } from "../../src/components/dashboard/upcoming-bills.ts";
import type { Transaction } from "../../src/components/transactions/transaction-model.ts";

const tx = (description: string, dateISO: string, amount: number, type: "income" | "expense" = "expense"): Transaction => ({
  id: `${description}-${dateISO}`, description, payment: "Debit card", date: dateISO, dateISO,
  origin: "Manual", type, amount, category: "Bills", categoryColor: "#000",
  classification: { kind: "legacy", categoryId: null, categoryNameSnapshot: "Bills", categoryColorSnapshot: "#000", normalizedCategorySnapshot: "bills" },
});

test("upcoming bills are predicted from monthly recurring expenses", () => {
  const bills = predictUpcomingBills([
    tx("Rent — Dublin", "2026-11-04", 1150),
    tx("Rent — Dublin", "2026-12-04", 1150),
    tx("Internet", "2026-11-12", 35),
    tx("Internet", "2026-12-12", 35),
    tx("Tesco", "2026-12-20", 60),
    tx("Salary", "2026-12-03", 3650, "income"),
    tx("Salary", "2026-11-03", 3650, "income"),
  ], new Date(2026, 11, 24));
  assert.deepEqual(bills.map((b) => [b.description, b.amount]), [
    ["Rent — Dublin", 1150],
    ["Internet", 35],
  ]);
  assert.ok(bills[0].dueDateISO >= "2027-01-02" && bills[0].dueDateISO <= "2027-01-06");
});

test("one-off expenses and single occurrences are not bills", () => {
  const bills = predictUpcomingBills([
    tx("Concert ticket", "2026-12-10", 85),
    tx("Pharmacy", "2026-11-20", 24),
    tx("Pharmacy", "2026-12-20", 31),
  ], new Date(2026, 11, 24));
  assert.equal(bills.length, 1);
  assert.equal(bills[0].description, "Pharmacy");
  assert.equal(bills[0].amount, 31);
});
