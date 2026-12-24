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

test("dates without year and split date/amount lines are recognized", () => {
  const year = new Date().getUTCFullYear();
  const drafts = parsePdfStatementLines([
    "03/01 TESCO STORES 45.20",
    "05 Jan LEAP CARD 2.00",
    "07/01",
    "VODAFONE BROADBAND 35.00",
    "Salary ACME LTD 10/01 2,500.00 CR",
  ]);
  assert.equal(drafts.length, 4);
  assert.equal(drafts[0].dateISO, `${year}-01-03`);
  assert.equal(drafts[1].dateISO, `${year}-01-05`);
  assert.equal(drafts[2].dateISO, `${year}-01-07`);
  assert.match(drafts[2].description, /VODAFONE/);
  assert.equal(drafts[3].type, "income");
  assert.equal(drafts[3].amount, 2500);
});

test("Wise-style newest-first blocks: amount line, date detail below", () => {
  const drafts = parsePdfStatementLines([
    "EUR statement",
    "Card transaction of 12.34 EUR issued by TESCO STORES DUBLIN -12.34 987.66",
    "20 Dec 2026 | Card ending in 1234 | Felipe Example | Transaction: CARD-111",
    "Received money from ACME LTD with reference /NOTPROVIDED 2,500.00 1,000.00",
    "19 Dec 2026 | Transaction: TRANSFER-222 | Reference: /NOTPROVIDED",
    "Card transaction of 2.00 EUR issued by LEAP CARD -2.00 -1,500.00",
    "18 Dec 2026 | Card ending in 1234 | Felipe Example | Transaction: CARD-333",
  ]);
  assert.equal(drafts.length, 3);
  assert.deepEqual(drafts.map((d) => [d.dateISO, d.type, d.amount]), [
    ["2026-12-20", "expense", 12.34],
    ["2026-12-19", "income", 2500],
    ["2026-12-18", "expense", 2],
  ]);
  assert.match(drafts[0].description, /TESCO/);
  assert.match(drafts[1].description, /ACME/);
});
