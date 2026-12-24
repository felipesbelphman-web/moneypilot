import type { ImportedTransactionDraft } from "./csv-import";
import type { TransactionType } from "./transaction-model";

/**
 * Local PDF bank-statement parsing.
 *
 * The file never leaves the browser: pdf.js extracts the text layer on the
 * user's device, this module turns lines into reviewable drafts, and only
 * the transactions the user confirms are saved. That is the privacy story
 * versus open-banking connections — no bank login, no statement upload.
 *
 * Bank layouts vary, so the parser is deliberately conservative: it reads
 * date + description + amount lines, uses the running-balance column (when
 * present) to decide income vs expense, and leaves every row editable in
 * the existing review screen before anything is imported.
 */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  fev: 2, abr: 4, mai: 5, ago: 8, set: 9, out: 10, dez: 12,
};

const DATE_PATTERNS: Array<{ regex: RegExp; parse: (m: RegExpMatchArray) => [number, number, number] | null }> = [
  { // 2026-01-03
    regex: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/,
    parse: (m) => [Number(m[1]), Number(m[2]), Number(m[3])],
  },
  { // 03/01/2026 or 03-01-26 (day first, Ireland/EU)
    regex: /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/,
    parse: (m) => [m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1])],
  },
  { // 3 Jan 2026 / 03 January 26
    regex: /\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{2,4})\b/,
    parse: (m) => {
      const month = MONTHS[m[2].slice(0, 4).toLowerCase()] ?? MONTHS[m[2].slice(0, 3).toLowerCase()];
      return month ? [m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), month, Number(m[1])] : null;
    },
  },
  { // Jan 3, 2026
    regex: /\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/,
    parse: (m) => {
      const month = MONTHS[m[1].slice(0, 4).toLowerCase()] ?? MONTHS[m[1].slice(0, 3).toLowerCase()];
      return month ? [Number(m[3]), month, Number(m[2])] : null;
    },
  },
  { // 03/01 or 03-01 (no year — common on Irish bank statements)
    regex: /\b(\d{1,2})[/-](\d{1,2})\b(?!\s*[/-]\s*\d)/,
    parse: (m) => [inferYear(Number(m[2]), Number(m[1])), Number(m[2]), Number(m[1])],
  },
  { // 3 Jan (no year)
    regex: /\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\b(?!\s+\d{2,4}\b)/,
    parse: (m) => {
      const month = MONTHS[m[2].slice(0, 4).toLowerCase()] ?? MONTHS[m[2].slice(0, 3).toLowerCase()];
      return month ? [inferYear(month, Number(m[1])), month, Number(m[1])] : null;
    },
  },
  { // Jan 3 (no year)
    regex: /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})\b(?!\s*,?\s*\d{4}\b)/,
    parse: (m) => {
      const month = MONTHS[m[1].slice(0, 4).toLowerCase()] ?? MONTHS[m[1].slice(0, 3).toLowerCase()];
      return month ? [inferYear(month, Number(m[2])), month, Number(m[2])] : null;
    },
  },
];

function inferYear(month: number, day: number): number {
  const now = new Date();
  const candidate = new Date(Date.UTC(now.getUTCFullYear(), month - 1, day));
  // A statement row cannot be in the future: a December row read in
  // January belongs to the previous year.
  return candidate.getTime() > now.getTime() + 24 * 60 * 60 * 1000
    ? now.getUTCFullYear() - 1
    : now.getUTCFullYear();
}

const AMOUNT_REGEX = /\(?-?\s*[€£$]?\s*\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{2})\)?\s*(?:CR|DR)?|\(?-?\s*[€£$]?\s*\d+(?:[.,]\d{2})\)?\s*(?:CR|DR)?/gi;

const SKIP_LINE = /^(page \d+|statement|account (number|summary)|opening balance|closing balance|balance brought forward|balance carried forward|date\s+description|description\s+.*(amount|balance)|money out\s+money in|debit\s+credit|iban|bic|sort code|total (debits|credits|money))/i;

const INCOME_HINT = /\b(salary|wages|payroll|pension|refund|reimbursement|interest (paid|earned)|transfer from|payment from|lodgement|deposit|benefit|revenue|tax refund|sal[aá]rio|reembolso)\b/i;

const CATEGORY_HINTS: Array<[RegExp, string]> = [
  [/\b(salary|wages|payroll|pension|sal[aá]rio)\b/i, "Income"],
  [/\b(rent|landlord|mortgage|aluguel|renda)\b/i, "Housing"],
  [/\b(tesco|aldi|lidl|dunnes|supervalu|centra|spar|grocery|groceries|restaurant|cafe|coffee|mcdonald|kfc|deliveroo|uber eats|just eat)\b/i, "Food"],
  [/\b(leap card|bus|luas|dart|irish rail|train|taxi|uber(?! eats)|bolt|petrol|diesel|fuel|parking)\b/i, "Transport"],
  [/\b(electric|electricity|gas bill|water|broadband|internet|vodafone|three|eir|virgin media|phone|mobile|insurance|energia)\b/i, "Bills"],
  [/\b(pharmacy|chemist|doctor|dentist|hospital|clinic|health|farm[aá]cia)\b/i, "Health"],
  [/\b(netflix|spotify|cinema|theatre|concert|gym|steam|playstation|xbox|disney|amazon prime)\b/i, "Leisure"],
  [/\b(amazon|argos|ikea|penneys|zara|h&m|apple\.com|google|microsoft)\b/i, "Shopping"],
];

function parseAmountToken(token: string): { value: number; marker: "CR" | "DR" | null; negative: boolean } {
  const marker = /\bCR$/i.test(token.trim()) ? "CR" : /\bDR$/i.test(token.trim()) ? "DR" : null;
  const negative = token.includes("(") || /-\s*[€£$]?\s*\d/.test(token);
  const cleaned = token.replace(/CR|DR/gi, "").replace(/[€£$()\s]/g, "");
  // 1,234.56 (en) vs 1.234,56 (pt/eu): the last separator is the decimal one.
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized: string;
  if (lastComma > lastDot) normalized = cleaned.replace(/\./g, "").replace(",", ".");
  else normalized = cleaned.replace(/,/g, "");
  return { value: Math.abs(Number(normalized)), marker, negative };
}

function toISO([year, month, day]: [number, number, number]): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parsePdfStatementLines(rawLines: string[]): ImportedTransactionDraft[] {
  const lines: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i].replace(/\s+/g, " ").trim();
    const next = (rawLines[i + 1] ?? "").replace(/\s+/g, " ").trim();
    const lineHasDate = DATE_PATTERNS.some(({ regex, parse }) => {
      const match = line.match(regex);
      const parsed = match ? parse(match) : null;
      return parsed !== null && toISO(parsed) !== null;
    });
    const nextDate = next.match(/^\d{1,2}\s+[A-Za-z]{3,9}\.?\s+\d{4}\b|^\d{4}-\d{1,2}-\d{1,2}\b|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/);
    if (line && !lineHasDate && !/\b(balance|total)\b/i.test(line) && AMOUNT_REGEX.test(line) && nextDate) {
      // e.g. Wise: "Card transaction ... -12.34 100.00" then
      // "20 Dec 2026 | Card ending in 1234 | Name | Transaction: CARD-..."
      lines.push(`${nextDate[0]} ${line}`);
      i += 1; // detail line consumed
    } else {
      lines.push(rawLines[i]);
    }
    AMOUNT_REGEX.lastIndex = 0;
  }
  // Newest-first statements (Wise) sign money-out and leave money-in
  // unsigned; running-balance movement cannot classify those rows.
  const seenDates = lines.flatMap((line) => {
    for (const { regex, parse } of DATE_PATTERNS) {
      const match = line.match(regex);
      const parsed = match ? parse(match) : null;
      const iso = parsed ? toISO(parsed) : null;
      if (iso) return [iso];
    }
    return [];
  });
  const descending = seenDates.length > 1 && seenDates[0] > seenDates[seenDates.length - 1];

  const drafts: ImportedTransactionDraft[] = [];
  let previousBalance: number | null = null;
  let pending: { dateISO: string; description: string } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line || SKIP_LINE.test(line)) {
      // An opening/brought-forward balance still helps classify the next row.
      const amounts = [...line.matchAll(AMOUNT_REGEX)].map((m) => parseAmountToken(m[0]).value).filter((v) => Number.isFinite(v));
      if (/balance/i.test(line) && amounts.length > 0) previousBalance = amounts[amounts.length - 1];
      continue;
    }

    let dateISO: string | null = null;
    let rest = line;
    for (const { regex, parse } of DATE_PATTERNS) {
      const match = line.match(regex);
      if (!match) continue;
      const parsed = parse(match);
      if (!parsed) continue;
      dateISO = toISO(parsed);
      const at = match.index ?? 0;
      rest = `${line.slice(0, at)} ${line.slice(at + match[0].length)}`.replace(/\s+/g, " ").trim();
      break;
    }
    const amountMatches = [...rest.matchAll(AMOUNT_REGEX)]
      .map((match) => ({ token: match[0], index: match.index ?? 0, ...parseAmountToken(match[0]) }))
      .filter((item) => Number.isFinite(item.value) && item.value > 0);
    if (!dateISO && pending && amountMatches.length > 0) {
      // Date/description on one line, amount on the next (some bank layouts).
      dateISO = pending.dateISO;
      rest = pending.description ? `${pending.description} ${rest}` : rest;
      pending = null;
      const shifted = [...rest.matchAll(AMOUNT_REGEX)]
        .map((match) => ({ token: match[0], index: match.index ?? 0, ...parseAmountToken(match[0]) }))
        .filter((item) => Number.isFinite(item.value) && item.value > 0);
      amountMatches.splice(0, amountMatches.length, ...shifted);
    }
    if (!dateISO) { pending = null; continue; }
    if (amountMatches.length === 0) {
      pending = { dateISO, description: rest };
      continue;
    }
    pending = null;

    // With two amounts the last one is the running balance; the balance
    // movement tells us the direction more reliably than any keyword.
    const hasBalance = amountMatches.length >= 2;
    const amountItem = hasBalance ? amountMatches[amountMatches.length - 2] : amountMatches[amountMatches.length - 1];
    const balance = hasBalance ? amountMatches[amountMatches.length - 1].value : null;
    const description = (rest.slice(0, amountItem.index).replace(/[-–—|]+$/g, "").trim() || rest)
      .replace(/^Card transaction of [\d.,]+ [A-Z]{3} issued by\s*/i, "")
      .replace(/^Received money from\s*/i, "")
      .replace(/\s+with reference \/NOTPROVIDED.*$/i, "")
      .replace(/\s*\|.*$/, "")
      .trim();
    if (!description || /^(balance|total)\b/i.test(description)) {
      if (balance !== null) previousBalance = balance;
      continue;
    }

    let type: TransactionType;
    if (amountItem.marker === "CR") type = "income";
    else if (amountItem.marker === "DR" || amountItem.negative) type = "expense";
    else if (!descending && balance !== null && previousBalance !== null && Math.abs(balance - previousBalance) > 0.005) {
      type = balance > previousBalance ? "income" : "expense";
    } else if (INCOME_HINT.test(description)) type = "income";
    else if (descending && !amountItem.negative) type = "income";
    else type = "expense";
    if (balance !== null) previousBalance = balance;

    const category = CATEGORY_HINTS.find(([regex]) => regex.test(description))?.[1]
      ?? (type === "income" ? "Income" : "Sem categoria");

    drafts.push({
      id: `pdf-${drafts.length + 1}`,
      rawDate: dateISO,
      rawDescription: description,
      rawAmount: amountItem.token.trim(),
      rawType: type,
      rawCategory: category,
      dateISO,
      description,
      category,
      type,
      amount: Math.round(amountItem.value * 100) / 100,
      errors: [],
    });
  }
  return drafts;
}

/** Extracts text lines from a PDF entirely on the user's device. */
export async function analysePdfFile(
  file: File,
  signal: AbortSignal,
  onProgress: (step: number) => void,
): Promise<ImportedTransactionDraft[]> {
  onProgress(1);
  const { extractPdfText } = await import("@/components/statements/pdf-text-extractor");
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  onProgress(2);
  const pages = await extractPdfText(file);
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  onProgress(4);
  const drafts = parsePdfStatementLines(pages.flatMap((page) => page.lines));
  onProgress(5);
  if (drafts.length === 0) throw new Error("pdf_no_transactions");
  return drafts;
}
