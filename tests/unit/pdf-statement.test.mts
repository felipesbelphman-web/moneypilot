import assert from "node:assert/strict";
import test from "node:test";
import { parsePdfStatementLines } from "../../src/components/transactions/pdf-statement.ts";

test("PDF statement: balance column decides income vs expense (AIB/Revolut style)", () => {
  const drafts = parsePdfStatementLines([
    "Statement of Account",
    "Opening Balance 1,000.00",
    "03 Jan 2026 TESCO STORES 45.20 954.80",
    "05 Jan 2026 SALARY ACME LTD 3,650.00 4,604.80",
    "07 Jan 2026 RENT DUBLIN 1,150.00 3,454.80",
    "Closing Balance 3,454.80",
  ]);
  assert.equal(drafts.length, 3);
  assert.deepEqual(drafts.map((d) => [d.dateISO, d.type, d.amount, d.category]), [
    ["2026-01-03", "expense", 45.2, "Food"],
    ["2026-01-05", "income", 3650, "Income"],
    ["2026-01-07", "expense", 1150, "Housing"],
  ]);
});

test("PDF statement: CR/DR markers, signed amounts and day-first dates", () => {
  const drafts = parsePdfStatementLines([
    "03/02/2026 Netflix.com 12.99 DR",
    "04/02/2026 Tax Refund Revenue 250.00 CR",
    "2026-02-05 Leap Card Top Up -20.00",
    "Feb 6, 2026 Vodafone Bill €35.00",
  ]);
  assert.deepEqual(drafts.map((d) => [d.dateISO, d.type, d.amount]), [
    ["2026-02-03", "expense", 12.99],
    ["2026-02-04", "income", 250],
    ["2026-02-05", "expense", 20],
    ["2026-02-06", "expense", 35],
  ]);
  assert.equal(drafts[0].category, "Leisure");
  assert.equal(drafts[3].category, "Bills");
});

test("PDF statement: headers, footers and noise are ignored; EU amounts parse", () => {
  const drafts = parsePdfStatementLines([
    "Page 1 of 3",
    "IBAN IE29 AIBK 9311 5212 3456 78",
    "Date Description Amount Balance",
    "10 dez 2026 Supermercado Continente 82,45 917,55",
    "Total Debits 82,45",
  ]);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].amount, 82.45);
  assert.equal(drafts[0].dateISO, "2026-12-10");
});
