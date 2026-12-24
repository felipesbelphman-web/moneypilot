import type { Transaction } from '../transactions/transaction-model.ts';
import { aggregateMoney } from '../../lib/domain/money-aggregation.ts';
import { predictUpcomingBills } from './upcoming-bills.ts';

export type CalendarStatus = 'paid' | 'upcoming' | 'overdue' | 'scheduled';
export type CalendarEvent = { id: string; title: string; date: string; amount: number; settled: boolean; estimated?: boolean };
export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
// Date-only financial records are civil dates, never UTC timestamps.
export function civilDate(key: string) { return new Date(`${key}T12:00:00`); }
export function validMonth(month: string) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && Number(month.slice(0, 4)) >= 1000 && Number(month.slice(0, 4)) <= 9998; }
export function shiftDay(key: string, days: number) { const date = civilDate(key); date.setDate(date.getDate() + days); return localDateKey(date); }
export function shiftMonth(month: string, delta: number) { const date = civilDate(`${month}-01`); date.setMonth(date.getMonth() + delta); const result = localDateKey(date).slice(0, 7); return validMonth(result) ? result : month; }
export function selectedDayForMonth(month: string, today: string) { return today.startsWith(month) ? today : `${month}-01`; }
export function calendarDays(month: string) {
  const first = `${month}-01`;
  const offset = (civilDate(first).getDay() + 6) % 7;
  const end = civilDate(first); end.setMonth(end.getMonth() + 1, 0);
  const count = Math.ceil((offset + end.getDate()) / 7) * 7;
  return Array.from({ length: count }, (_, index) => shiftDay(first, index - offset));
}
export function eventStatus(event: CalendarEvent, today: string): CalendarStatus {
  if (event.settled) return 'paid';
  if (event.date < today) return 'overdue';
  return event.date <= shiftDay(today, 7) ? 'upcoming' : 'scheduled';
}
// Transactions are realized ledger entries. No due date or unpaid state exists in this source.
export function eventsFromTransactions(transactions: readonly Transaction[]): CalendarEvent[] {
  return transactions.filter(t => t.type === 'expense' && /^\d{4}-\d{2}-\d{2}$/.test(t.dateISO) && localDateKey(civilDate(t.dateISO)) === t.dateISO)
    .map(t => ({ id: t.id, title: t.description, date: t.dateISO, amount: t.amount, settled: true }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
export function eventTotal(events: readonly CalendarEvent[]) { const result = aggregateMoney(events.map(e => e.amount)); return result.available ? result.value : null; }

function normalizedTitle(title: string) {
  return title.trim().toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');
}

/**
 * Predicted recurring bills as unsettled, explicitly estimated calendar
 * events. These are forecasts from the user's own history (same engine as
 * the dashboard Upcoming Bills card), never recorded ledger entries.
 */
export function predictedBillEvents(transactions: readonly Transaction[], today: string): CalendarEvent[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || localDateKey(civilDate(today)) !== today) return [];
  return predictUpcomingBills(transactions, civilDate(today), 92, 24)
    .map(bill => ({
      id: `predicted:${bill.dueDateISO}:${normalizedTitle(bill.description)}`,
      title: bill.description,
      date: bill.dueDateISO,
      amount: bill.amount,
      settled: false,
      estimated: true,
    }));
}

/** Merges recorded expenses with predictions, dropping a prediction that
 *  already materialized as a recorded expense on the same day. */
export function mergeCalendarEvents(settled: readonly CalendarEvent[], predicted: readonly CalendarEvent[]): CalendarEvent[] {
  const recorded = new Set(settled.map(event => `${event.date}|${event.amount.toFixed(2)}|${normalizedTitle(event.title)}`));
  return [...settled, ...predicted.filter(event => !recorded.has(`${event.date}|${event.amount.toFixed(2)}|${normalizedTitle(event.title)}`))]
    .sort((a, b) => a.date.localeCompare(b.date) || Number(b.settled) - Number(a.settled) || a.id.localeCompare(b.id));
}
