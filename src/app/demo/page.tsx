"use client";

/**
 * Public demo: Felipe's real app screens, exactly as designed in the repo,
 * fed with fictional local data (see DemoProviders). No login, no database.
 * Flow chosen by Felipe: demo first, then the animated presentation screen.
 */

import Link from "next/link";
import { Suspense, useState } from "react";

import BudgetsPage from "@/app/budgets/page";
import CategoriesPage from "@/app/categories/page";
import DashboardPage from "@/app/dashboard/page";
import GoalsPage from "@/app/goals/page";
import InsightsPage from "@/app/insights/page";
import InvestmentsPage from "@/app/investments/page";
import TransactionsPage from "@/app/transactions/page";
import { DemoProviders } from "@/components/demo/DemoProviders";

import "./demo.css";

type View = "dashboard" | "transactions" | "budgets" | "goals" | "investments" | "insights" | "categories";

const NAV: Array<{ view: View; icon: string; label: string }> = [
  { view: "dashboard", icon: "⌂", label: "Dashboard" },
  { view: "transactions", icon: "▤", label: "Transactions" },
  { view: "budgets", icon: "◔", label: "Budgets" },
  { view: "goals", icon: "◎", label: "Goals" },
  { view: "investments", icon: "↗", label: "Investments" },
  { view: "insights", icon: "✦", label: "Insights" },
  { view: "categories", icon: "▦", label: "Categories" },
];

export default function DemoPage() {
  const [view, setView] = useState<View>("dashboard");

  return (
    <DemoProviders>
      <main className="demo-real-app">
        <aside className="demo-real-sidebar" aria-label="Demo navigation">
          <span className="demo-real-logo" aria-hidden="true">◐</span>
          <nav>
            {NAV.map((item) => (
              <button
                key={item.view}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-current={view === item.view ? "page" : undefined}
                className={view === item.view ? "is-active" : ""}
                onClick={() => setView(item.view)}
              >
                <span aria-hidden="true">{item.icon}</span>
                <small>{item.label}</small>
              </button>
            ))}
          </nav>
          <span className="demo-real-avatar" aria-hidden="true">F</span>
        </aside>

        <section className="demo-real-main">
          <div className="demo-real-banner">
            <span>Live demo · no login · fictional data — this is the real MoneyPilot design, running locally in your browser</span>
            <Link href="/">Continue to presentation →</Link>
          </div>

          <div className="demo-real-scroll">
            <div className="demo-real-canvas" key={view}>
              <Suspense fallback={null}>
                {view === "dashboard" && <DashboardPage />}
                {view === "transactions" && <TransactionsPage />}
                {view === "budgets" && <BudgetsPage />}
                {view === "goals" && <GoalsPage />}
                {view === "investments" && <InvestmentsPage />}
                {view === "insights" && <InsightsPage />}
                {view === "categories" && <CategoriesPage />}
              </Suspense>
            </div>
          </div>

          <section className="demo-real-final">
            <div>
              <h2>Liked it? Now see MoneyPilot in full.</h2>
              <p>Continue to the presentation screen to create your free account and use your real data, protected by authentication.</p>
            </div>
            <Link href="/">Continue to MoneyPilot →</Link>
          </section>
        </section>
      </main>
    </DemoProviders>
  );
}
