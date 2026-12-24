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

const STORAGE_KEY = "moneypilot-demo-v2";
const CATEGORIES = ["Food", "Housing", "Transport", "Bills", "Health", "Leisure", "Shopping", "Income", "Other"];

type View = "dashboard" | "transactions" | "budgets" | "goals" | "investments" | "insights" | "categories" | "settings";
type Lang = "en" | "pt";

const copy = {
  en: {
    welcome: "Welcome back,", visitor: "Demo visitor", today: "Today", month: "Month", date: "Date",
    available: "Available to spend", availableNote: "You can use this amount without affecting bills or goals.",
    until: "Until 31 Aug", viewCalc: "View calculation", income: "Income", expenses: "Expenses",
    vsLast: "vs last month", totalMonth: "Total this month", balance: "Account balance", totalConnected: "Total connected",
    viewAccounts: "View accounts", cashFlow: "Your cash flow", periodSummary: "Period summary",
    where: "Where did your money go?", goalStatus: "Goal status", viewAll: "View all", primaryGoal: "PRIMARY GOAL",
    onTrack: "On track", forecast: "Forecast: May 2028", viewGoals: "View all goals",
    nextAction: "Next best action", opportunity: "OPPORTUNITY DETECTED", freeUp: "Free up €100/month",
    freeUpNote: "Reduce food spending by €25/week.", applyPlan: "Apply plan", planApplied: "Plan applied ✓",
    upcoming: "Upcoming bills", viewCalendar: "View calendar", monthly: "Monthly status",
    monthlyNote: "You have used 59.7% of your income with 9 days until the next payment. Food spending is above pace, but the month can still finish on plan.",
    viewAssessment: "View assessment", demoBadge: "Live demo · no login · fictional data",
    continueBtn: "Continue to presentation →",
    nav: { dashboard: "Dashboard", transactions: "Transactions", budgets: "Budgets", goals: "Goals", investments: "Investments", insights: "Insights", categories: "Categories", settings: "Settings" },
    add: "Add transaction", description: "Description", amount: "Amount (€)", type: "Type", expense: "Expense",
    incomeType: "Income", category: "Category", search: "Search transactions…", reset: "Reset demo data", remove: "Remove",
    of: "of", addFifty: "+ €50", saved: "saved", contribute: "Add €100", portfolio: "Portfolio value",
    settingsNote: "This demo runs 100% in your browser. Nothing is sent to a server and no account is needed. The real app stores data in Supabase with authentication and row-level security.",
    language: "Language", finalTitle: "Liked it? Now see MoneyPilot in full.",
    finalText: "Continue to the presentation screen to create your free account and use your real data.",
    finalButton: "Continue to MoneyPilot →", insightTop: "Largest expense", insightRate: "Income kept",
    insightSafe: "Safe to spend", insightNote: "Insights are calculated locally from the demo transactions, exactly like the real dashboard calculates from your account.",
  },
  pt: {
    welcome: "Bem-vindo de volta,", visitor: "Visitante da demo", today: "Hoje", month: "Mês", date: "Data",
    available: "Disponível para gastar", availableNote: "Você pode usar este valor sem afetar contas ou metas.",
    until: "Até 31 ago", viewCalc: "Ver cálculo", income: "Receitas", expenses: "Despesas",
    vsLast: "vs mês passado", totalMonth: "Total deste mês", balance: "Saldo da conta", totalConnected: "Total conectado",
    viewAccounts: "Ver contas", cashFlow: "Seu fluxo de caixa", periodSummary: "Resumo do período",
    where: "Para onde foi seu dinheiro?", goalStatus: "Status da meta", viewAll: "Ver tudo", primaryGoal: "META PRINCIPAL",
    onTrack: "No caminho", forecast: "Previsão: mai 2028", viewGoals: "Ver todas as metas",
    nextAction: "Próxima melhor ação", opportunity: "OPORTUNIDADE DETECTADA", freeUp: "Libere €100/mês",
    freeUpNote: "Reduza gastos com comida em €25/semana.", applyPlan: "Aplicar plano", planApplied: "Plano aplicado ✓",
    upcoming: "Contas próximas", viewCalendar: "Ver calendário", monthly: "Status do mês",
    monthlyNote: "Você usou 59,7% da sua receita faltando 9 dias para o próximo pagamento. Comida está acima do ritmo, mas o mês ainda pode fechar no plano.",
    viewAssessment: "Ver avaliação", demoBadge: "Demo ao vivo · sem login · dados fictícios",
    continueBtn: "Continuar para a apresentação →",
    nav: { dashboard: "Painel", transactions: "Transações", budgets: "Orçamentos", goals: "Metas", investments: "Investimentos", insights: "Insights", categories: "Categorias", settings: "Ajustes" },
    add: "Adicionar transação", description: "Descrição", amount: "Valor (€)", type: "Tipo", expense: "Despesa",
    incomeType: "Receita", category: "Categoria", search: "Buscar transações…", reset: "Restaurar dados da demo", remove: "Remover",
    of: "de", addFifty: "+ €50", saved: "guardado", contribute: "Adicionar €100", portfolio: "Valor da carteira",
    settingsNote: "Esta demo roda 100% no seu navegador. Nada é enviado para servidor e nenhuma conta é necessária. O app real guarda os dados no Supabase com autenticação e segurança por linha.",
    language: "Idioma", finalTitle: "Gostou? Agora veja o MoneyPilot completo.",
    finalText: "Continue para a tela de apresentação para criar sua conta grátis e usar seus dados reais.",
    finalButton: "Continuar para o MoneyPilot →", insightTop: "Maior gasto", insightRate: "Receita guardada",
    insightSafe: "Seguro para gastar", insightNote: "Os insights são calculados localmente a partir das transações da demo, igual ao painel real calcula a partir da sua conta.",
  },
} as const;

const NAV: Array<{ view: View; icon: string }> = [
  { view: "dashboard", icon: "⌂" },
  { view: "transactions", icon: "▤" },
  { view: "budgets", icon: "◔" },
  { view: "goals", icon: "◎" },
  { view: "investments", icon: "↗" },
  { view: "insights", icon: "✦" },
  { view: "categories", icon: "▦" },
  { view: "settings", icon: "⚙" },
];

const CASH_FLOW = [42, 58, 35, 66, 48, 82, 55, 92, 61, 74, 45, 68];
const BILLS = [
  { name: "Internet", due: "1 Sep", amount: 35 },
  { name: "Utilities", due: "4 Sep", amount: 42 },
  { name: "Rent", due: "7 Sep", amount: 480 },
];

function useAnimatedNumber(target: number, duration = 1100): number {
  const [value, setValue] = useState(0);
  const shownRef = useRef(0);
  useEffect(() => {
    const from = shownRef.current;
    if (from === target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => { shownRef.current = target; setValue(target); });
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
  const [view, setView] = useState<View>("dashboard");
  const [state, setState] = useState<DemoState>(() => createDemoState());
  const [search, setSearch] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [category, setCategory] = useState("Food");
  const [planApplied, setPlanApplied] = useState(false);
  const [extraInvested, setExtraInvested] = useState(0);
  const t = copy[lang];
  const locale = lang === "pt" ? "pt-PT" : "en-IE";

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) setState(JSON.parse(saved) as DemoState);
      } catch { /* keep seed */ }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* private mode */ }
  }, [state]);

  const summary = useMemo(() => summarizeDemo(state), [state]);
  const animatedBalance = useAnimatedNumber(summary.balance);
  const animatedIncome = useAnimatedNumber(summary.income);
  const animatedExpenses = useAnimatedNumber(summary.expenses);
  const available = Math.max(0, 300 + (planApplied ? 100 : 0) - Math.max(0, summary.expenses - 2180.5));
  const animatedAvailable = useAnimatedNumber(available);
  const maxSpent = Math.max(1, ...summary.spentByCategory.map((item) => item.spent));
  const visible = state.transactions
    .filter((item) => `${item.description} ${item.category}`.toLowerCase().includes(search.toLowerCase()))
    .slice().sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  const primaryGoal = state.goals[0];
  const goalPct = primaryGoal ? Math.min(100, (primaryGoal.saved / primaryGoal.target) * 100) : 0;
  const investments = [
    { name: "Global index fund", value: 2840 + extraInvested, change: "+8.4%" },
    { name: "Emergency savings", value: 3250, change: "+2.1%" },
    { name: "Government bonds", value: 1120, change: "+3.6%" },
  ];
  const portfolio = investments.reduce((sum, item) => sum + item.value, 0);

  function addTransaction(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!description.trim() || !Number.isFinite(value) || value <= 0) return;
    const today = new Date();
    const dateISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    setState((previous) => ({
      ...previous,
      transactions: [{
        id: `demo-${Date.now()}`, description: description.trim(),
        category: kind === "income" ? "Income" : category,
        amount: kind === "income" ? value : -value, dateISO,
      }, ...previous.transactions],
    }));
    setDescription(""); setAmount("");
  }

  function resetDemo() {
    setState(createDemoState()); setPlanApplied(false); setExtraInvested(0);
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }

  const donutColors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#06b6d4", "#f97316", "#64748b"];
  const donut = summary.spentByCategory.map((item, index) => {
    const pct = summary.expenses > 0 ? (item.spent / summary.expenses) * 100 : 0;
    const start = summary.spentByCategory
      .slice(0, index)
      .reduce((sum, entry) => sum + (summary.expenses > 0 ? (entry.spent / summary.expenses) * 100 : 0), 0);
    return `${donutColors[index % donutColors.length]} ${start}% ${start + pct}%`;
  }).join(", ");

  return (
    <main className="demo-app">
      <aside className="demo-sidebar" aria-label="Demo navigation">
        <span className="demo-logo-mark" aria-hidden="true">◐</span>
        <nav>
          {NAV.map((item) => (
            <button key={item.view} type="button" title={t.nav[item.view]} aria-label={t.nav[item.view]}
              className={view === item.view ? "is-active" : ""} onClick={() => setView(item.view)}>
              <span aria-hidden="true">{item.icon}</span>
              <small>{t.nav[item.view]}</small>
            </button>
          ))}
        </nav>
        <span className="demo-avatar" aria-hidden="true">F</span>
      </aside>

      <section className="demo-main">
        <header className="demo-topbar">
          <div>
            <strong>MoneyPilot</strong>
            <p>{t.welcome}<br /><b>{t.visitor}</b></p>
          </div>
          <div className="demo-topbar-actions">
            <span className="demo-badge">{t.demoBadge}</span>
            <div className="demo-period" role="group" aria-label="Period">
              <button type="button">{t.today}</button>
              <button type="button" className="is-active">{t.month}</button>
              <button type="button">{t.date}</button>
            </div>
            <div className="demo-lang" role="group" aria-label="Language">
              <button type="button" className={lang === "en" ? "is-active" : ""} onClick={() => setLang("en")}>EN</button>
              <button type="button" className={lang === "pt" ? "is-active" : ""} onClick={() => setLang("pt")}>PT</button>
            </div>
            <Link href="/" className="demo-continue">{t.continueBtn}</Link>
          </div>
        </header>

        {view === "dashboard" && (
          <>
            <div className="demo-stat-grid">
              <article className="demo-stat">
                <div className="demo-stat-head"><span>{t.available}</span><em className="is-safe">SAFE</em></div>
                <strong>{formatEuro(animatedAvailable, locale)}</strong>
                <p>{t.availableNote}</p>
                <div className="demo-stat-foot"><span>{t.until}</span><button type="button" onClick={() => setView("insights")}>{t.viewCalc}</button></div>
              </article>
              <article className="demo-stat">
                <div className="demo-stat-head"><span>{t.income}</span><em className="is-up">12,4% ↗</em></div>
                <strong>{formatEuro(animatedIncome, locale)}</strong>
                <p>{t.totalMonth} · {t.vsLast}</p>
                <svg className="demo-spark is-green" viewBox="0 0 120 28" aria-hidden="true"><polyline points="0,22 18,18 36,20 54,12 72,14 90,7 120,9" /></svg>
              </article>
              <article className="demo-stat">
                <div className="demo-stat-head"><span>{t.expenses}</span><em className="is-down">8,7% ↘</em></div>
                <strong>{formatEuro(animatedExpenses, locale)}</strong>
                <p>{t.totalMonth} · {t.vsLast}</p>
                <svg className="demo-spark is-red" viewBox="0 0 120 28" aria-hidden="true"><polyline points="0,10 18,14 36,11 54,18 72,15 90,21 120,19" /></svg>
              </article>
              <article className="demo-stat">
                <div className="demo-stat-head"><span>{t.balance}</span><em>◉</em></div>
                <strong>{formatEuro(animatedBalance, locale)}</strong>
                <p>{t.totalConnected}</p>
                <div className="demo-stat-foot"><span /><button type="button" onClick={() => setView("transactions")}>{t.viewAccounts}</button></div>
              </article>
            </div>

            <div className="demo-mid-grid">
              <article className="demo-panel demo-cashflow">
                <div className="demo-panel-head"><h2>{t.cashFlow}</h2>
                  <div className="demo-period"><button type="button" className="is-active">{t.balance.split(" ")[0]}</button><button type="button">{t.income}</button><button type="button">{t.expenses}</button></div>
                </div>
                <div className="demo-cashflow-body">
                  <div className="demo-period-summary">
                    <h3>{t.periodSummary}</h3>
                    <p><i className="dot is-blue" />{t.income}<b>{formatEuro(summary.income, locale)}</b></p>
                    <p><i className="dot is-cyan" />{t.expenses}<b>{formatEuro(summary.expenses, locale)}</b></p>
                    <p>{t.balance}<b>{formatEuro(summary.balance, locale)}</b></p>
                  </div>
                  <div className="demo-bars" aria-hidden="true">
                    {CASH_FLOW.map((height, index) => (
                      <span key={index} style={{ height: `${height}%`, animationDelay: `${index * 45}ms` }} className={index % 3 === 0 ? "is-cyan" : ""} />
                    ))}
                  </div>
                </div>
              </article>

              <article className="demo-panel">
                <h2>{t.where}</h2>
                <div className="demo-donut-wrap">
                  <div className="demo-donut" style={{ background: `conic-gradient(${donut})` }}>
                    <span>{formatEuro(summary.expenses, locale)}</span>
                  </div>
                  <ul className="demo-legend">
                    {summary.spentByCategory.slice(0, 5).map((item, index) => (
                      <li key={item.category}>
                        <i className="dot" style={{ background: donutColors[index % donutColors.length] }} />
                        {item.category}
                        <b>{summary.expenses ? Math.round((item.spent / summary.expenses) * 1000) / 10 : 0}%</b>
                        <span>{formatEuro(item.spent, locale)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>

            <div className="demo-bottom-grid">
              <article className="demo-panel">
                <div className="demo-panel-head"><h2>{t.goalStatus}</h2><button type="button" className="demo-link" onClick={() => setView("goals")}>{t.viewAll} →</button></div>
                <p className="demo-eyebrow">◎ {t.primaryGoal} <em className="is-safe">{t.onTrack}</em></p>
                <div className="demo-goal-row">
                  <div className="demo-goal-ring" style={{ background: `conic-gradient(#3b82f6 ${goalPct}%, #e2e8f0 ${goalPct}%)` }}>
                    <span>{Math.round(goalPct)}%</span>
                  </div>
                  <div>
                    <strong>{primaryGoal?.name}</strong>
                    <p>{formatEuro(primaryGoal?.saved ?? 0, locale)} {t.of} {formatEuro(primaryGoal?.target ?? 0, locale)}<br />{t.forecast}</p>
                  </div>
                </div>
                <button type="button" className="demo-wide-link" onClick={() => setView("goals")}>{t.viewGoals} →</button>
              </article>

              <article className="demo-panel">
                <h2>{t.nextAction}</h2>
                <p className="demo-eyebrow is-orange">{t.opportunity}</p>
                <strong className="demo-action-title">{t.freeUp}</strong>
                <p>{t.freeUpNote}</p>
                <button type="button" className="demo-primary" disabled={planApplied} onClick={() => setPlanApplied(true)}>
                  {planApplied ? t.planApplied : t.applyPlan}
                </button>
              </article>

              <article className="demo-panel">
                <div className="demo-panel-head"><h2>{t.upcoming}</h2><b>{formatEuro(BILLS.reduce((s, b) => s + b.amount, 0), locale)}</b></div>
                <ul className="demo-bills">
                  {BILLS.map((bill) => (
                    <li key={bill.name}><span>{bill.name}<small>{bill.due}</small></span><b>{formatEuro(bill.amount, locale)}</b></li>
                  ))}
                </ul>
                <button type="button" className="demo-wide-link">{t.viewCalendar} →</button>
              </article>

              <article className="demo-panel">
                <div className="demo-panel-head"><h2>{t.monthly}</h2><em className="is-safe">{t.onTrack}</em></div>
                <p>{t.monthlyNote}</p>
                <button type="button" className="demo-wide-link" onClick={() => setView("insights")}>{t.viewAssessment} →</button>
              </article>
            </div>
          </>
        )}

        {view === "transactions" && (
          <div className="demo-two-col">
            <article className="demo-panel">
              <h2>{t.add}</h2>
              <form className="demo-form" onSubmit={addTransaction}>
                <label>{t.description}<input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Groceries" required /></label>
                <div className="demo-form-row">
                  <label>{t.amount}<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="42.50" required /></label>
                  <label>{t.type}
                    <select value={kind} onChange={(e) => setKind(e.target.value as "expense" | "income")}>
                      <option value="expense">{t.expense}</option><option value="income">{t.incomeType}</option>
                    </select>
                  </label>
                  <label>{t.category}
                    <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={kind === "income"}>
                      {CATEGORIES.filter((item) => item !== "Income").map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                </div>
                <button type="submit" className="demo-primary">{t.add}</button>
              </form>
              <div className="demo-mini-stats">
                <span>{t.income}<b className="is-income">{formatEuro(animatedIncome, locale)}</b></span>
                <span>{t.expenses}<b className="is-expense">{formatEuro(animatedExpenses, locale)}</b></span>
                <span>{t.balance}<b>{formatEuro(animatedBalance, locale)}</b></span>
              </div>
            </article>
            <article className="demo-panel">
              <h2>{t.nav.transactions}</h2>
              <input className="demo-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.search} aria-label={t.search} />
              <ul className="demo-list">
                {visible.map((item) => (
                  <li key={item.id}>
                    <div><strong>{item.description}</strong><small>{item.category} · {item.dateISO}</small></div>
                    <span className={item.amount >= 0 ? "is-income" : "is-expense"}>
                      {item.amount >= 0 ? "+" : "−"}{formatEuro(Math.abs(item.amount), locale)}
                    </span>
                    <button type="button" aria-label={`${t.remove}: ${item.description}`}
                      onClick={() => setState((previous) => ({ ...previous, transactions: previous.transactions.filter((entry) => entry.id !== item.id) }))}>×</button>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        )}

        {view === "budgets" && (
          <article className="demo-panel">
            <h2>{t.nav.budgets}</h2>
            {state.budgets.map((budget) => {
              const spent = summary.spentByCategory.find((item) => item.category === budget.category)?.spent ?? 0;
              const pct = Math.min(100, (spent / budget.limit) * 100);
              return (
                <div className="demo-bar-row" key={budget.category}>
                  <span>{budget.category}</span>
                  <div className="demo-bar demo-bar--budget"><i style={{ width: `${pct}%` }} /></div>
                  <strong>{formatEuro(spent, locale)} {t.of} {formatEuro(budget.limit, locale)}</strong>
                  <span className="demo-stepper">
                    <button type="button" aria-label={`-10 ${budget.category}`} onClick={() => setState((p) => ({ ...p, budgets: p.budgets.map((b) => b.category === budget.category ? { ...b, limit: Math.max(10, b.limit - 10) } : b) }))}>−</button>
                    <button type="button" aria-label={`+10 ${budget.category}`} onClick={() => setState((p) => ({ ...p, budgets: p.budgets.map((b) => b.category === budget.category ? { ...b, limit: b.limit + 10 } : b) }))}>+</button>
                  </span>
                </div>
              );
            })}
          </article>
        )}

        {view === "goals" && (
          <div className="demo-card-grid">
            {state.goals.map((goal) => {
              const pct = Math.min(100, (goal.saved / goal.target) * 100);
              return (
                <article className="demo-panel" key={goal.name}>
                  <h2>{goal.name}</h2>
                  <div className="demo-goal-ring is-large" style={{ background: `conic-gradient(#22c55e ${pct}%, #e2e8f0 ${pct}%)` }}>
                    <span>{Math.round(pct)}%</span>
                  </div>
                  <p>{formatEuro(goal.saved, locale)} {t.saved} {t.of} {formatEuro(goal.target, locale)}</p>
                  <button type="button" className="demo-primary"
                    onClick={() => setState((p) => ({ ...p, goals: p.goals.map((g) => g.name === goal.name ? { ...g, saved: Math.min(g.target, g.saved + 50) } : g) }))}>
                    {t.addFifty}
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {view === "investments" && (
          <article className="demo-panel">
            <div className="demo-panel-head"><h2>{t.nav.investments}</h2><b>{t.portfolio}: {formatEuro(portfolio, locale)}</b></div>
            {investments.map((item) => (
              <div className="demo-bar-row" key={item.name}>
                <span>{item.name}</span>
                <div className="demo-bar demo-bar--goal"><i style={{ width: `${(item.value / portfolio) * 100}%` }} /></div>
                <strong>{formatEuro(item.value, locale)} · {item.change}</strong>
              </div>
            ))}
            <button type="button" className="demo-primary" onClick={() => setExtraInvested((value) => value + 100)}>{t.contribute}</button>
          </article>
        )}

        {view === "insights" && (
          <>
            <div className="demo-card-grid">
              <article className="demo-panel"><h2>{t.insightTop}</h2><strong className="demo-big">{summary.spentByCategory[0]?.category}</strong><p>{formatEuro(summary.spentByCategory[0]?.spent ?? 0, locale)}</p></article>
              <article className="demo-panel"><h2>{t.insightRate}</h2><strong className="demo-big">{Math.round(summary.savingsRate * 100)}%</strong><p>{formatEuro(summary.net, locale)}</p></article>
              <article className="demo-panel"><h2>{t.insightSafe}</h2><strong className="demo-big">{formatEuro(animatedAvailable, locale)}</strong><p>{t.availableNote}</p></article>
            </div>
            <article className="demo-panel">
              <p className="demo-eyebrow is-orange">{t.opportunity}</p>
              <strong className="demo-action-title">{t.freeUp}</strong>
              <p>{t.freeUpNote} {t.insightNote}</p>
              <button type="button" className="demo-primary" disabled={planApplied} onClick={() => setPlanApplied(true)}>
                {planApplied ? t.planApplied : t.applyPlan}
              </button>
            </article>
          </>
        )}

        {view === "categories" && (
          <article className="demo-panel">
            <h2>{t.nav.categories}</h2>
            {summary.spentByCategory.map((item, index) => (
              <div className="demo-bar-row" key={item.category}>
                <span><i className="dot" style={{ background: donutColors[index % donutColors.length] }} /> {item.category}</span>
                <div className="demo-bar"><i style={{ width: `${(item.spent / maxSpent) * 100}%`, background: donutColors[index % donutColors.length] }} /></div>
                <strong>{formatEuro(item.spent, locale)}</strong>
              </div>
            ))}
          </article>
        )}

        {view === "settings" && (
          <article className="demo-panel">
            <h2>{t.nav.settings}</h2>
            <p>{t.settingsNote}</p>
            <div className="demo-settings-row">
              <span>{t.language}</span>
              <div className="demo-lang">
                <button type="button" className={lang === "en" ? "is-active" : ""} onClick={() => setLang("en")}>EN</button>
                <button type="button" className={lang === "pt" ? "is-active" : ""} onClick={() => setLang("pt")}>PT</button>
              </div>
            </div>
            <button type="button" className="demo-reset" onClick={resetDemo}>{t.reset}</button>
          </article>
        )}

        <section className="demo-final">
          <div><h2>{t.finalTitle}</h2><p>{t.finalText}</p></div>
          <Link href="/" className="demo-final-button">{t.finalButton}</Link>
        </section>
      </section>
    </main>
  );
}
