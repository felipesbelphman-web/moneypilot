import assert from "node:assert/strict";
import test from "node:test";

import { createDemoState, summarizeDemo } from "../../src/lib/demo/demo-data.ts";

test("demo seed is fictional, dated relative to today and summarises correctly", () => {
  const state = createDemoState(new Date(2026, 11, 24));
  assert.ok(state.transactions.length >= 10);
  assert.ok(state.transactions.every((item) => item.id.startsWith("demo-")));
  assert.ok(state.transactions.every((item) => item.dateISO <= "2026-12-24"));

  const summary = summarizeDemo(state);
  assert.equal(summary.income, 3650);
  assert.equal(summary.expenses, 2180.5);
  assert.equal(summary.balance, 2480.75);
  assert.equal(summary.balance, state.openingBalance + summary.income - summary.expenses);
  assert.ok(summary.savingsRate > 0 && summary.savingsRate < 1);
  assert.equal(summary.spentByCategory[0]?.category, "Housing");
});

test("demo summary handles an empty state without dividing by zero", () => {
  const summary = summarizeDemo({ openingBalance: 100, transactions: [], budgets: [], goals: [] });
  assert.equal(summary.balance, 100);
  assert.equal(summary.savingsRate, 0);
  assert.deepEqual(summary.spentByCategory, []);
});
