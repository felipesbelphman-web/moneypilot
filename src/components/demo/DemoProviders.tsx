"use client";

/**
 * Demo data layer for the public /demo route.
 *
 * It feeds Felipe's real app screens (dashboard, transactions, budgets, goals,
 * investments, insights, categories) with fictional local data through the
 * exact same contexts the Supabase-backed providers use. Nothing here reads
 * from or writes to a database, so visitors can explore the real design
 * without an account — and it keeps working even if the free Supabase
 * project is paused.
 */

import { useCallback, useMemo, useState, type ReactNode } from "react";

import type { Budget, BudgetAdjustment } from "@/components/budgets/budget-model";
import {
  FinanceDataContext,
  type FinanceDataContextValue,
} from "@/components/FinanceDataProvider";
import type { Goal } from "@/components/goals/goal-model";
import type { GoalContributionPlan } from "@/components/goals/goal-contribution-plan";
import type { Investment } from "@/components/investments/investment-model";
import { AccountProfileContext } from "@/components/profile/AccountProfileProvider";
import type {
  LegacyTransactionCreateInput,
  Transaction,
  TransactionCategoryWrite,
  TransactionCreateInput,
  TransactionUpdateInput,
} from "@/components/transactions/transaction-model";
import type { AccountBalanceSettings } from "@/lib/domain/account-balance-settings";
import { calculateCurrentBalance } from "@/lib/domain/account-balance-settings";
import type { Category } from "@/lib/domain/category";
import { createDemoState } from "@/lib/demo/demo-data";
import type { FinanceResourceStatuses } from "@/lib/persistence/finance-resource-status";
import { categorySnapshotColor, planLegacyCategoryRepair } from "@/components/transactions/import-planning";

const DEMO_USER = "demo-visitor";

const CATEGORY_META: Record<string, { icon: string; token: string; color: string; type: "income" | "expense" }> = {
  Income: { icon: "wallet", token: "green-500", color: "#22c55e", type: "income" },
  Housing: { icon: "home", token: "blue-500", color: "#3b82f6", type: "expense" },
  Food: { icon: "cart", token: "amber-500", color: "#f59e0b", type: "expense" },
  Transport: { icon: "transport", token: "teal-500", color: "#14b8a6", type: "expense" },
  Bills: { icon: "subscription", token: "violet-500", color: "#8b5cf6", type: "expense" },
  Health: { icon: "health", token: "rose-500", color: "#f43f5e", type: "expense" },
  Leisure: { icon: "leisure", token: "violet-500", color: "#a855f7", type: "expense" },
  Shopping: { icon: "shopping", token: "rose-500", color: "#ec4899", type: "expense" },
};

function categoryId(name: string) {
  return `demo-category-${name.toLowerCase()}`;
}

function seedCategories(now: Date): Category[] {
  const stamp = now.toISOString();
  return Object.entries(CATEGORY_META).map(([name, meta]) => ({
    id: categoryId(name),
    userId: DEMO_USER,
    name,
    type: meta.type,
    normalizedName: name.toLowerCase(),
    iconKey: meta.icon,
    colorToken: meta.token,
    archivedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  }));
}

function toTransaction(
  input: { id: string; description: string; category: string; amount: number; dateISO: string },
): Transaction {
  const meta = CATEGORY_META[input.category] ?? CATEGORY_META.Food;
  const date = new Date(`${input.dateISO}T12:00:00`);
  return {
    id: input.id,
    description: input.description,
    payment: "Debit card",
    date: new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric" }).format(date),
    dateISO: input.dateISO,
    origin: "Manual",
    type: input.amount >= 0 ? "income" : "expense",
    amount: Math.abs(input.amount),
    category: input.category,
    categoryColor: meta.color,
    classification: {
      kind: "linked",
      categoryId: categoryId(input.category),
      categoryNameSnapshot: input.category,
      categoryColorSnapshot: meta.color,
      normalizedCategorySnapshot: input.category.toLowerCase(),
    },
  };
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function seedTransactions(now: Date): Transaction[] {
  const demo = createDemoState(now);
  const current = demo.transactions.map((item) => {
    // Keep every demo transaction inside the current month so the dashboard
    // month view always shows the full picture, even on the 1st.
    const day = Math.min(now.getDate(), Math.max(1, Number(item.dateISO.slice(8, 10))));
    const dateISO = `${monthKey(now)}-${String(day).padStart(2, "0")}`;
    return toTransaction({ ...item, dateISO });
  });

  // A lighter previous month so "vs last month" comparisons have data.
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const previousMonth = monthKey(previous);
  const history: Array<[string, string, number, number]> = [
    ["Monthly salary", "Income", 3250, 3],
    ["Rent — Dublin", "Housing", -1150, 4],
    ["Groceries", "Food", -320, 9],
    ["Bills and utilities", "Bills", -180, 12],
    ["Transport pass", "Transport", -96, 6],
    ["Leisure and eating out", "Leisure", -254, 18],
  ];
  const past = history.map(([description, category, amount, day], index) =>
    toTransaction({
      id: `demo-history-${index + 1}`,
      description,
      category,
      amount,
      dateISO: `${previousMonth}-${String(day).padStart(2, "0")}`,
    }),
  );
  return [...current, ...past];
}

function seedBudgets(now: Date): Budget[] {
  const month = monthKey(now);
  return createDemoState(now).budgets.map((budget, index) => ({
    id: `demo-budget-${index + 1}`,
    category: budget.category,
    subtitle: `${budget.category} budget`,
    budget: budget.limit,
    month,
    color: CATEGORY_META[budget.category]?.color ?? "#3b82f6",
  }));
}

function seedGoals(): Goal[] {
  return [
    { id: "demo-goal-italy", name: "Trip to Italy", targetAmount: 5000, savedAmount: 0, targetDate: "2028-05", priority: "primary" },
    { id: "demo-goal-emergency", name: "Emergency fund", targetAmount: 5000, savedAmount: 3250, targetDate: "2027-12", priority: "secondary" },
    { id: "demo-goal-laptop", name: "New laptop", targetAmount: 1800, savedAmount: 410, targetDate: "2027-06", priority: "secondary" },
  ];
}

function seedInvestments(): Investment[] {
  return [
    { id: "demo-inv-1", name: "Global index fund", symbol: "VWCE", assetType: "etf", quantity: 28.4, averagePurchasePrice: 92, priceMode: "manual", manualCurrentPrice: 100, marketAssetKey: null, nativeCurrency: "EUR" },
    { id: "demo-inv-2", name: "Emergency savings", symbol: null, assetType: "other", quantity: 1, averagePurchasePrice: 3250, priceMode: "manual", manualCurrentPrice: 3250, marketAssetKey: null, nativeCurrency: "EUR" },
    { id: "demo-inv-3", name: "Government bonds", symbol: null, assetType: "other", quantity: 11.2, averagePurchasePrice: 98, priceMode: "manual", manualCurrentPrice: 100, marketAssetKey: null, nativeCurrency: "EUR" },
  ];
}

const READY_STATUSES = Object.fromEntries(
  ["accountBalanceSettings", "transactions", "budgets", "budgetAdjustments", "goals", "goalContributionPlans", "investments", "categories"]
    .map((resource) => [resource, { status: "ready", hasSnapshot: true, error: null }]),
) as FinanceResourceStatuses;

export function DemoProviders({ children }: { children: ReactNode }) {
  const [now] = useState(() => new Date());
  const [transactions, setTransactions] = useState<Transaction[]>(() => seedTransactions(now));
  const [budgets, setBudgets] = useState<Budget[]>(() => seedBudgets(now));
  const [budgetAdjustments, setBudgetAdjustmentsState] = useState<Record<string, BudgetAdjustment>>({});
  const [goals, setGoals] = useState<Goal[]>(seedGoals);
  const [goalContributionPlans, setGoalContributionPlans] = useState<Record<string, GoalContributionPlan>>({});
  const [investments, setInvestments] = useState<Investment[]>(seedInvestments);
  const [categories, setCategories] = useState<Category[]>(() => seedCategories(now));
  const [accountBalanceSettings, setAccountBalanceSettings] = useState<AccountBalanceSettings>({
    openingBalance: 1011.25,
    openingDate: `${monthKey(now)}-01`,
    userId: DEMO_USER,
  });

  const classify = useCallback((write: TransactionCategoryWrite): Pick<Transaction, "category" | "categoryColor" | "classification"> => {
    if (write.kind === "linked") {
      return {
        category: write.legacyName,
        categoryColor: write.legacyColor,
        classification: {
          kind: "linked", categoryId: write.categoryId,
          categoryNameSnapshot: write.legacyName, categoryColorSnapshot: write.legacyColor,
          normalizedCategorySnapshot: write.legacyName.toLowerCase(),
        },
      };
    }
    if (write.kind === "legacy") {
      return {
        category: write.categoryName, categoryColor: write.categoryColor,
        classification: {
          kind: "legacy", categoryId: null, categoryNameSnapshot: write.categoryName,
          categoryColorSnapshot: write.categoryColor, normalizedCategorySnapshot: write.categoryName.toLowerCase(),
        },
      };
    }
    return {
      category: null, categoryColor: null,
      classification: { kind: "uncategorized", categoryId: null, categoryNameSnapshot: null, categoryColorSnapshot: null, normalizedCategorySnapshot: null },
    };
  }, []);

  const value = useMemo<FinanceDataContextValue>(() => ({
    getTransactionPeriodState: (range) => ({
      status: "ready",
      result: {
        completeness: "complete",
        range,
        items: transactions.filter((item) => item.dateISO >= range.startISO && item.dateISO < range.endExclusiveISO),
      },
    }),
    ensureTransactionPeriod: async () => {},
    refreshTransactionPeriod: async () => {},
    accountBalanceSettings,
    accountBalance: calculateCurrentBalance(accountBalanceSettings, transactions),
    transactions,
    setTransactions,
    budgets,
    setBudgets,
    budgetAdjustments,
    setBudgetAdjustment: (adjustment) =>
      setBudgetAdjustmentsState((previous) => ({ ...previous, [adjustment.month]: adjustment })),
    goals,
    setGoals,
    goalContributionPlans,
    setGoalContributionPlans,
    investments,
    categories,
    activeCategories: categories.filter((category) => category.archivedAt === null),
    isHydrating: false,
    hydrationError: null,
    resourceStatuses: READY_STATUSES,
    mutationState: { status: "idle", operation: null, error: null },

    saveAccountBalanceSettings: async (settings) => {
      const saved = { ...settings, userId: DEMO_USER };
      setAccountBalanceSettings(saved);
      return saved;
    },
    createTransaction: async (input: LegacyTransactionCreateInput) => {
      const created: Transaction = {
        ...input,
        category: input.category,
        categoryColor: input.categoryColor,
        classification: {
          kind: "legacy", categoryId: null, categoryNameSnapshot: input.category,
          categoryColorSnapshot: input.categoryColor, normalizedCategorySnapshot: input.category.toLowerCase(),
        },
      };
      setTransactions((previous) => [created, ...previous]);
      return created;
    },
    createClassifiedTransaction: async (input: TransactionCreateInput) => {
      const { categoryWrite, ...fields } = input;
      const created: Transaction = { ...fields, ...classify(categoryWrite) };
      setTransactions((previous) => [created, ...previous]);
      return created;
    },
    importTransactions: async (inputs) => {
      const created = inputs.map((input) => {
        if ("categoryWrite" in input) {
          const { categoryWrite, ...fields } = input;
          return { ...fields, ...classify(categoryWrite) };
        }
        const { category, categoryColor, ...fields } = input;
        return {
          ...fields,
          category,
          categoryColor,
          classification: {
            kind: "legacy" as const, categoryId: null, categoryNameSnapshot: category,
            categoryColorSnapshot: categoryColor, normalizedCategorySnapshot: category.toLowerCase(),
          },
        };
      });
      setTransactions((previous) => [...created, ...previous]);
      return created;
    },
    updateTransaction: async (input: TransactionUpdateInput) => {
      let updated: Transaction | null = null;
      setTransactions((previous) => previous.map((item) => {
        if (item.id !== input.id) return item;
        updated = { ...item, ...input };
        return updated;
      }));
      return updated ?? { ...input, category: null, categoryColor: null, classification: { kind: "uncategorized", categoryId: null, categoryNameSnapshot: null, categoryColorSnapshot: null, normalizedCategorySnapshot: null } };
    },
    linkTransactionCategory: async (transactionId, write) => {
      let updated: Transaction | null = null;
      setTransactions((previous) => previous.map((item) => {
        if (item.id !== transactionId) return item;
        updated = { ...item, ...classify(write) };
        return updated;
      }));
      if (!updated) throw new Error("Transaction not found in demo data");
      return updated;
    },
    unlinkTransactionCategory: async (transactionId) => {
      let updated: Transaction | null = null;
      setTransactions((previous) => previous.map((item) => {
        if (item.id !== transactionId) return item;
        updated = { ...item, ...classify({ kind: "uncategorized" }) };
        return updated;
      }));
      if (!updated) throw new Error("Transaction not found in demo data");
      return updated;
    },
    deleteTransaction: async (transactionId) => {
      setTransactions((previous) => previous.filter((item) => item.id !== transactionId));
    },
    upsertBudget: async (budget) => {
      setBudgets((previous) => previous.some((item) => item.id === budget.id)
        ? previous.map((item) => (item.id === budget.id ? budget : item))
        : [...previous, budget]);
      return budget;
    },
    deleteBudget: async (budgetId) => {
      setBudgets((previous) => previous.filter((item) => item.id !== budgetId));
    },
    upsertBudgetAdjustment: async (adjustment) => {
      setBudgetAdjustmentsState((previous) => ({ ...previous, [adjustment.month]: adjustment }));
      return adjustment;
    },
    deleteBudgetAdjustment: async (month) => {
      setBudgetAdjustmentsState((previous) => {
        const next = { ...previous };
        delete next[month];
        return next;
      });
    },
    upsertGoal: async (goal) => {
      setGoals((previous) => previous.some((item) => item.id === goal.id)
        ? previous.map((item) => (item.id === goal.id ? goal : item))
        : [...previous, goal]);
      return goal;
    },
    deleteGoal: async (goalId) => {
      setGoals((previous) => previous.filter((item) => item.id !== goalId));
    },
    upsertGoalContributionPlan: async (plan) => {
      setGoalContributionPlans((previous) => ({ ...previous, [plan.goalId]: plan }));
      return plan;
    },
    deleteGoalContributionPlan: async (goalId) => {
      setGoalContributionPlans((previous) => {
        const next = { ...previous };
        delete next[goalId];
        return next;
      });
    },
    upsertInvestment: async (investment) => {
      setInvestments((previous) => previous.some((item) => item.id === investment.id)
        ? previous.map((item) => (item.id === investment.id ? investment : item))
        : [...previous, investment]);
      return investment;
    },
    deleteInvestment: async (investmentId) => {
      setInvestments((previous) => previous.filter((item) => item.id !== investmentId));
    },
    createCategory: async (input) => {
      const stamp = new Date().toISOString();
      const created: Category = {
        id: `demo-category-${Date.now()}`, userId: DEMO_USER, name: input.name, type: input.type,
        normalizedName: input.name.toLowerCase(), iconKey: input.iconKey, colorToken: input.colorToken,
        archivedAt: input.archivedAt ?? null, createdAt: stamp, updatedAt: stamp,
      };
      setCategories((previous) => [...previous, created]);
      return created;
    },
    updateCategory: async (categoryIdValue, input) => {
      let updated: Category | null = null;
      setCategories((previous) => previous.map((item) => {
        if (item.id !== categoryIdValue) return item;
        updated = {
          ...item, ...input,
          name: input.name ?? item.name,
          normalizedName: (input.name ?? item.name).toLowerCase(),
          updatedAt: new Date().toISOString(),
        };
        return updated;
      }));
      if (!updated) throw new Error("Category not found in demo data");
      return updated;
    },
    archiveCategory: async (categoryIdValue, archivedAt) => {
      let updated: Category | null = null;
      setCategories((previous) => previous.map((item) => {
        if (item.id !== categoryIdValue) return item;
        updated = { ...item, archivedAt, updatedAt: new Date().toISOString() };
        return updated;
      }));
      if (!updated) throw new Error("Category not found in demo data");
      return updated;
    },
    restoreCategory: async (categoryIdValue) => {
      let updated: Category | null = null;
      setCategories((previous) => previous.map((item) => {
        if (item.id !== categoryIdValue) return item;
        updated = { ...item, archivedAt: null, updatedAt: new Date().toISOString() };
        return updated;
      }));
      if (!updated) throw new Error("Category not found in demo data");
      return updated;
    },
    repairLegacyTransactionCategories: async () => {
      const repair = planLegacyCategoryRepair(transactions, categories);
      const stamp = new Date().toISOString();
      const resolvedByPlan = new Map<object, Category>();
      const nextCategories = [...categories];
      let createdCategories = 0;
      let restoredCategories = 0;
      const links: Array<{ type: Transaction["type"]; normalizedSnapshots: string[]; category: Category }> = [];
      for (const group of repair.groups) {
        let category = resolvedByPlan.get(group.plan);
        const plan = group.plan;
        if (!category) {
          if (plan.kind === "existing") category = plan.category;
          else if (plan.kind === "restore") {
            category = { ...plan.category, archivedAt: null, updatedAt: stamp };
            restoredCategories += 1;
          } else if (plan.kind === "create") {
            category = {
              id: `demo-category-${Date.now()}-${createdCategories}`, userId: DEMO_USER,
              name: plan.input.name, type: plan.input.type,
              normalizedName: plan.input.name.toLowerCase(),
              iconKey: plan.input.iconKey, colorToken: plan.input.colorToken,
              archivedAt: null, createdAt: stamp, updatedAt: stamp,
            };
            createdCategories += 1;
          } else continue;
          if (!category) continue;
          const resolvedCategory: Category = category;
          resolvedByPlan.set(plan, resolvedCategory);
          const index = nextCategories.findIndex((item) => item.id === resolvedCategory.id);
          if (index >= 0) nextCategories[index] = resolvedCategory;
          else nextCategories.push(resolvedCategory);
        }
        if (!category) continue;
        links.push({ type: group.type, normalizedSnapshots: group.normalizedSnapshots, category });
      }
      setCategories(nextCategories);
      setTransactions((previous) => previous.map((item) => {
        if (item.classification.kind !== "legacy") return item;
        const link = links.find((candidate) => candidate.type === item.type
          && item.classification.kind === "legacy"
          && candidate.normalizedSnapshots.includes(item.classification.normalizedCategorySnapshot));
        if (!link) return item;
        return { ...item, ...classify({ kind: "linked", categoryId: link.category.id, legacyName: link.category.name, legacyColor: categorySnapshotColor(link.category) }) };
      }));
      return { linkedCount: repair.totalCount, createdCategories, restoredCategories };
    },
  }), [accountBalanceSettings, budgetAdjustments, budgets, categories, classify, goalContributionPlans, goals, investments, transactions]);

  const accountValue = useMemo(() => ({
    account: {
      email: "demo@moneypilot.app",
      avatarUrl: null,
      profile: {
        id: DEMO_USER,
        display_name: "Felipe",
        avatar_path: null,
        avatar_mode: "initials" as const,
        currency_code: "EUR" as const,
        locale: "en" as const,
        has_seen_welcome: true,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    },
    isReady: true,
    setAccount: () => {},
  }), [now]);

  return (
    <AccountProfileContext.Provider value={accountValue}>
      <FinanceDataContext.Provider value={value}>{children}</FinanceDataContext.Provider>
    </AccountProfileContext.Provider>
  );
}
