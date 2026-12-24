import type { Transaction } from "@/components/transactions/transaction-model";
import { civilDateToUtcTimestamp } from "../dates/civil-date.ts";
import {
  calculateCurrentBalance,
  validateAndNormalizeAccountBalanceSettings,
  type AccountBalanceSettings,
  type AccountBalanceSettingsInput,
} from "./account-balance-settings.ts";
import { validateMoney } from "./decimal-guard.ts";
import { FinanceError } from "./finance-error.ts";
import { aggregateMoney } from "./money-aggregation.ts";

/**
 * Statement balance reconciliation.
 *
 * The user reads the closing balance from their bank statement/app and the
 * date that balance refers to. We compute what the app believes the balance
 * was on that same date (opening balance + every transaction from the
 * opening date through the statement date) and derive the opening-balance
 * adjustment that makes the two agree. Transactions after the statement
 * date never affect the difference; they keep moving the current balance
 * from the reconciled point, which is exactly how a real account behaves.
 *
 * When no opening balance was ever set, one is derived backwards from the
 * statement balance and the imported history, anchored at the earliest
 * transaction date.
 */

export type BalanceReconciliationPlan = {
  statementBalance: number;
  statementDate: string;
  /** What the app calculated for the statement date, or null if unset. */
  appBalanceAtStatementDate: number | null;
  /** statement - app, or null when there was no opening balance to compare. */
  difference: number | null;
  /** Settings to persist so the app balance matches the statement. */
  nextSettings: AccountBalanceSettingsInput;
  /** Current balance (all transactions) once nextSettings are applied. */
  resultingCurrentBalance: number | null;
  transactionsThroughStatementDate: number;
};

function signedAmount(transaction: Transaction) {
  validateMoney(transaction.amount, "amount", "positive");
  return transaction.type === "income" ? transaction.amount : -transaction.amount;
}

function aggregateOrThrow(values: readonly number[]) {
  const result = aggregateMoney(values);
  if (!result.available) throw new FinanceError("validation_error", { field: "balance", reason: "allowed_value" });
  return result.value;
}

export function planBalanceReconciliation(input: {
  settings: AccountBalanceSettings | null;
  transactions: readonly Transaction[];
  statementBalance: number;
  statementDate: string;
}): BalanceReconciliationPlan {
  const statementDate = input.statementDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(statementDate) || civilDateToUtcTimestamp(statementDate) === null) {
    throw new FinanceError("validation_error", { field: "statementDate", reason: "invalid_date" });
  }
  validateMoney(input.statementBalance, "statementBalance", "any");

  const settings = input.settings === null ? null : validateAndNormalizeAccountBalanceSettings(input.settings);
  const throughStatement = input.transactions.filter((transaction) => transaction.dateISO <= statementDate);
  const counted = settings === null
    ? throughStatement
    : throughStatement.filter((transaction) => transaction.dateISO >= settings.openingDate);
  const netThroughStatement = aggregateOrThrow(counted.map(signedAmount));

  let appBalanceAtStatementDate: number | null = null;
  let difference: number | null = null;
  let nextSettings: AccountBalanceSettingsInput;

  if (settings !== null) {
    appBalanceAtStatementDate = aggregateOrThrow([settings.openingBalance, netThroughStatement]);
    difference = aggregateOrThrow([input.statementBalance, -appBalanceAtStatementDate]);
    nextSettings = {
      openingBalance: aggregateOrThrow([settings.openingBalance, difference]),
      openingDate: settings.openingDate,
    };
  } else {
    const earliestDate = input.transactions.reduce<string | null>(
      (earliest, transaction) => earliest === null || transaction.dateISO < earliest ? transaction.dateISO : earliest,
      null,
    );
    nextSettings = {
      openingBalance: aggregateOrThrow([input.statementBalance, -netThroughStatement]),
      openingDate: earliestDate ?? statementDate,
    };
  }

  return {
    statementBalance: input.statementBalance,
    statementDate,
    appBalanceAtStatementDate,
    difference,
    nextSettings,
    resultingCurrentBalance: calculateCurrentBalance(nextSettings, input.transactions),
    transactionsThroughStatementDate: counted.length,
  };
}
