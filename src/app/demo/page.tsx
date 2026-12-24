"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  createDemoState,
  formatEuro,
  summarizeDemo,
  type DemoState,
} from "@/lib/demo/demo-data";

import "./demo.css";

const STORAGE_KEY = "moneypilot-demo-v1";
const CATEGORIES = ["Food", "Housing", "Transport", "Bills", "Health", "Leisure", "Income", "Other"];

const copy = {
  en: {
    badge: "Live demo · fictional data",
    title: "Try MoneyPilot. No account needed.",
    subtitle:
      "This demo runs 100% in your browser — no database, no sign-up, nothing is sent to a server. Add a transaction and watch the dashboard react.",
    balance: "Current balance",
    income: "Income",
    expenses: "Expenses",
    kept: "of income kept",
    spending: "Spending by category",
    budgets: "Budgets",
    goals: "Goals",
    transactions: "Transactions",
    add: "Add transaction",
    description: "Description",
    amount: "Amount (€)",
    type: "Type",
    expense: "Expense",
    incomeType: "Income",
    category: "Category",
    search: "Search transactions…",
    reset: "Reset demo data",
    remove: "Remove",
    createAccount: "Continue",
    backHome: "Back to home",
    finalTitle: "Liked the demo? Now see MoneyPilot in full.",
    finalText: "Continue to the presentation screen to create your free account and use your real data, protected by authentication.",
    finalButton: "Continue to MoneyPilot",
    note: "Demo changes are saved only in this browser (localStorage). The real app stores your data securely with authentication and row-level security.",
    of: "of",
  },
  pt: {
    badge: "Demo ao vivo · dados fictícios",
    title: "Teste o MoneyPilot. Sem criar conta.",
    subtitle:
      "Esta demo roda 100% no seu navegador — sem banco de dados, sem cadastro, nada é enviado para um servidor. Adicione uma transação e veja o painel reagir.",
    balance: "Saldo atual",
    income: "Receitas",
    expenses: "Despesas",
    kept: "da receita guardada",
    spending: "Gastos por categoria",
    budgets: "Orçamentos",
    goals: "Metas",
    transactions: "Transações",
    add: "Adicionar transação",
    description: "Descrição",
    amount: "Valor (€)",
    type: "Tipo",
    expense: "Despesa",
    incomeType: "Receita",
    category: "Categoria",
    search: "Buscar transações…",
    reset: "Restaurar dados da demo",
    remove: "Remover",
    createAccount: "Continuar",
    backHome: "Voltar ao início",
    finalTitle: "Gostou da demo? Agora veja o MoneyPilot completo.",
    finalText: "Continue para a tela de apresentação para criar sua conta grátis e usar seus dados reais, protegidos por autenticação.",
    finalButton: "Continuar para o MoneyPilot",
    note: "As mudanças da demo ficam salvas só neste navegador (localStorage). No app real, seus dados ficam protegidos com autenticação e segurança por linha (RLS).",
    of: "de",
  },
} as const;

type Lang = keyof typeof copy;

/**
 * Counts from the previously shown value to the new target (from 0 on first
 * mount), easing out like the landing-page cards. Instant when the user
 * prefers reduced motion.
 */
function useAnimatedNumber(target: number, duration = 1100): number {
  const [value, setValue] = useState(0);
  const shownRef = useRef(0);

  useEffect(() => {
    const from = shownRef.current;
    if (from === target) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => {
        shownRef.current = target;
        setValue(target);
      });
      return () => cancelAnimationFrame(frame);
    }

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (target - from) * eased;
      shownRef.current = current;
      setValue(current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}


export default function DemoPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [state, setState] = useState<DemoState>(() => createDemoState());
  const [search, setSearch] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [category, setCategory] = useState("Food");
  const t = copy[lang];
  const locale = lang === "pt" ? "pt-PT" : "en-IE";

  // Restore a previous demo session from this browser only.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) setState(JSON.parse(saved) as DemoState);
      } catch {
        // Corrupted storage: keep the fresh seed.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable (private mode): demo still works in memory.
    }
  }, [state]);

  const summary = useMemo(() => summarizeDemo(state), [state]);
  const animatedBalance = useAnimatedNumber(summary.balance);
  const animatedIncome = useAnimatedNumber(summary.income);
  const animatedExpenses = useAnimatedNumber(summary.expenses);
  const animatedKept = useAnimatedNumber(summary.savingsRate * 100);
  const maxSpent = Math.max(1, ...summary.spentByCategory.map((item) => item.spent));
  const visible = state.transactions
    .filter((item) =>
      `${item.description} ${item.category}`.toLowerCase().includes(search.toLowerCase()),
    )
    .slice()
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO));

  function addTransaction(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!description.trim() || !Number.isFinite(value) || value <= 0) return;
    const today = new Date();
    const dateISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    setState((previous) => ({
      ...previous,
      transactions: [
        {
          id: `demo-${Date.now()}`,
          description: description.trim(),
          category: kind === "income" ? "Income" : category,
          amount: kind === "income" ? value : -value,
          dateISO,
        },
        ...previous.transactions,
      ],
    }));
    setDescription("");
    setAmount("");
  }

  function resetDemo() {
    setState(createDemoState());
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  return (
    <main className="demo-page">
      <header className="demo-header">
        <Link href="/" className="demo-logo">MoneyPilot</Link>
        <div className="demo-header-actions">
          <div className="demo-lang" role="group" aria-label="Language">
            <button type="button" className={lang === "en" ? "is-active" : ""} onClick={() => setLang("en")}>EN</button>
            <button type="button" className={lang === "pt" ? "is-active" : ""} onClick={() => setLang("pt")}>PT</button>
          </div>
          <Link href="/" className="demo-cta">{t.createAccount} →</Link>
        </div>
      </header>

      <section className="demo-hero">
        <span className="demo-badge">{t.badge}</span>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </section>

      <section className="demo-cards" aria-label="Summary">
        <article className="demo-card demo-card--balance">
          <span>{t.balance}</span>
          <strong>{formatEuro(animatedBalance, locale)}</strong>
          <small>{Math.round(animatedKept)}% {t.kept}</small>
        </article>
        <article className="demo-card">
          <span>{t.income}</span>
          <strong className="is-income">{formatEuro(animatedIncome, locale)}</strong>
        </article>
        <article className="demo-card">
          <span>{t.expenses}</span>
          <strong className="is-expense">{formatEuro(animatedExpenses, locale)}</strong>
        </article>
      </section>

      <div className="demo-grid">
        <section className="demo-panel">
          <h2>{t.spending}</h2>
          {summary.spentByCategory.map((item) => (
            <div className="demo-bar-row" key={item.category}>
              <span>{item.category}</span>
              <div className="demo-bar"><i style={{ width: `${(item.spent / maxSpent) * 100}%` }} /></div>
              <strong>{formatEuro(item.spent, locale)}</strong>
            </div>
          ))}

          <h2 className="demo-panel-subtitle">{t.budgets}</h2>
          {state.budgets.map((budget) => {
            const spent = summary.spentByCategory.find((item) => item.category === budget.category)?.spent ?? 0;
            const pct = Math.min(100, (spent / budget.limit) * 100);
            return (
              <div className="demo-bar-row" key={budget.category}>
                <span>{budget.category}</span>
                <div className="demo-bar demo-bar--budget"><i style={{ width: `${pct}%` }} /></div>
                <strong>{formatEuro(spent, locale)} {t.of} {formatEuro(budget.limit, locale)}</strong>
              </div>
            );
          })}

          <h2 className="demo-panel-subtitle">{t.goals}</h2>
          {state.goals.map((goal) => {
            const pct = Math.min(100, (goal.saved / goal.target) * 100);
            return (
              <div className="demo-bar-row" key={goal.name}>
                <span>{goal.name}</span>
                <div className="demo-bar demo-bar--goal"><i style={{ width: `${pct}%` }} /></div>
                <strong>{Math.round(pct)}%</strong>
              </div>
            );
          })}
        </section>

        <section className="demo-panel">
          <h2>{t.add}</h2>
          <form className="demo-form" onSubmit={addTransaction}>
            <label>
              {t.description}
              <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Groceries" required />
            </label>
            <div className="demo-form-row">
              <label>
                {t.amount}
                <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="42.50" required />
              </label>
              <label>
                {t.type}
                <select value={kind} onChange={(event) => setKind(event.target.value as "expense" | "income")}>
                  <option value="expense">{t.expense}</option>
                  <option value="income">{t.incomeType}</option>
                </select>
              </label>
              <label>
                {t.category}
                <select value={category} onChange={(event) => setCategory(event.target.value)} disabled={kind === "income"}>
                  {CATEGORIES.filter((item) => item !== "Income").map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" className="demo-submit">{t.add}</button>
          </form>

          <h2 className="demo-panel-subtitle">{t.transactions}</h2>
          <input
            className="demo-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t.search}
            aria-label={t.search}
          />
          <ul className="demo-list">
            {visible.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.description}</strong>
                  <small>{item.category} · {item.dateISO}</small>
                </div>
                <span className={item.amount >= 0 ? "is-income" : "is-expense"}>
                  {item.amount >= 0 ? "+" : "−"}{formatEuro(Math.abs(item.amount), locale)}
                </span>
                <button
                  type="button"
                  aria-label={`${t.remove}: ${item.description}`}
                  onClick={() => setState((previous) => ({
                    ...previous,
                    transactions: previous.transactions.filter((entry) => entry.id !== item.id),
                  }))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="demo-reset" onClick={resetDemo}>{t.reset}</button>
        </section>
      </div>

      <section className="demo-final">
        <div>
          <h2>{t.finalTitle}</h2>
          <p>{t.finalText}</p>
        </div>
        <Link href="/" className="demo-final-button">{t.finalButton} →</Link>
      </section>

      <footer className="demo-footer">
        <p>{t.note}</p>
        <Link href="/">{t.backHome}</Link>
      </footer>
    </main>
  );
}
