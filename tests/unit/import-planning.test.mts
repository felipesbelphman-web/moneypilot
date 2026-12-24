import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findDuplicateDraftIds,
  importedCategoryPlanKey,
  linkedCategoryWrite,
  planImportedCategories,
} from "../../src/components/transactions/import-planning.ts";
import type { ImportedTransactionDraft } from "../../src/components/transactions/csv-import.ts";
import type { Category } from "../../src/lib/domain/category.ts";

let sequence = 0;
function draft(overrides: Partial<ImportedTransactionDraft> = {}): ImportedTransactionDraft {
  sequence += 1;
  return {
    id: `draft-${sequence}`,
    rawDate: "2026-09-10",
    rawDescription: "Coffee",
    rawAmount: "-3.50",
    rawType: "expense",
    rawCategory: "Food",
    dateISO: "2026-09-10",
    description: "Coffee",
    category: "Food",
    type: "expense",
    amount: 3.5,
    errors: [],
    ...overrides,
  };
}

function existing(overrides: Partial<ImportedTransactionDraft> = {}) {
  const item = draft(overrides);
  return { dateISO: item.dateISO!, description: item.description, type: item.type!, amount: item.amount! };
}

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: "cat-1",
    userId: "user-1",
    name: "Food",
    type: "expense",
    normalizedName: "food",
    iconKey: "cart",
    colorToken: "amber-500",
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("reimporting the same statement marks every row as duplicate", () => {
  const rows = [draft(), draft({ description: "Tesco", amount: 42.1 })];
  const duplicates = findDuplicateDraftIds(rows.map((row) => existing(row)), rows);
  assert.deepEqual([...duplicates].sort(), rows.map((row) => row.id).sort());
});

test("legitimate repeats inside one statement are not duplicates of each other", () => {
  const rows = [draft(), draft(), draft()];
  assert.equal(findDuplicateDraftIds([], rows).size, 0);
});

test("multiplicity: one already in the account, two in the statement, only one duplicate", () => {
  const rows = [draft(), draft()];
  const duplicates = findDuplicateDraftIds([existing()], rows);
  assert.deepEqual([...duplicates], [rows[0].id]);
});

test("multiplicity: two already in the account, three in the statement, two duplicates", () => {
  const rows = [draft(), draft(), draft()];
  const duplicates = findDuplicateDraftIds([existing(), existing()], rows);
  assert.deepEqual([...duplicates].sort(), [rows[0].id, rows[1].id].sort());
});

test("invalid drafts do not consume an existing occurrence", () => {
  const invalid = draft({ errors: ["Valor inválido"] });
  const valid = draft();
  const duplicates = findDuplicateDraftIds([existing()], [invalid, valid]);
  assert.deepEqual([...duplicates], [valid.id]);
});

test("duplicate matching ignores case, spacing and accents in the description", () => {
  const rows = [draft({ description: "  Café   Central " })];
  const duplicates = findDuplicateDraftIds([existing({ description: "cafe central" })], rows);
  assert.deepEqual([...duplicates], [rows[0].id]);
});

test("exact category name and type match is reused", () => {
  const food = category();
  const plans = planImportedCategories([{ name: " food ", type: "expense" }], [food]);
  assert.deepEqual(plans.get(importedCategoryPlanKey("food", "expense")), { kind: "existing", category: food });
});

test("a unique alias match is reused across languages", () => {
  const alimentacao = category({ id: "cat-pt", name: "Alimentação", normalizedName: "alimentacao" });
  const plans = planImportedCategories([{ name: "Food", type: "expense" }], [alimentacao]);
  assert.deepEqual(plans.get(importedCategoryPlanKey("Food", "expense")), { kind: "existing", category: alimentacao });
});

test("alias merging is skipped when the user keeps both names", () => {
  const food = category({ id: "cat-en", name: "Food" });
  const alimentacao = category({ id: "cat-pt", name: "Alimentação", normalizedName: "alimentacao" });
  const plans = planImportedCategories([{ name: "Groceries", type: "expense" }], [food, alimentacao]);
  assert.equal(plans.get(importedCategoryPlanKey("Groceries", "expense"))?.kind, "create");
});

test("missing categories are planned for creation once, with sensible icon and color", () => {
  const plans = planImportedCategories(
    [
      { name: "Food", type: "expense" },
      { name: "Alimentação", type: "expense" },
      { name: "Food", type: "expense" },
      { name: "Income", type: "income" },
    ],
    [],
  );
  const creates = [...new Set(plans.values())].filter((plan) => plan.kind === "create");
  assert.equal(creates.length, 2);
  const foodPlan = plans.get(importedCategoryPlanKey("Food", "expense"));
  assert.deepEqual(foodPlan, {
    kind: "create",
    input: { name: "Food", type: "expense", iconKey: "cart", colorToken: "amber-500" },
  });
  // The alias request shares the very same creation plan.
  assert.equal(plans.get(importedCategoryPlanKey("Alimentação", "expense")), foodPlan);
  assert.deepEqual(plans.get(importedCategoryPlanKey("Income", "income")), {
    kind: "create",
    input: { name: "Income", type: "income", iconKey: "wallet", colorToken: "green-500" },
  });
});

test("same name with a different type is a different category", () => {
  const expenseFood = category();
  const plans = planImportedCategories([{ name: "Food", type: "income" }], [expenseFood]);
  assert.equal(plans.get(importedCategoryPlanKey("Food", "income"))?.kind, "create");
});

test("archived exact matches are planned for restore instead of recreation", () => {
  const archived = category({ archivedAt: "2026-06-01T00:00:00.000Z" });
  const plans = planImportedCategories([{ name: "Food", type: "expense" }], [archived]);
  assert.deepEqual(plans.get(importedCategoryPlanKey("Food", "expense")), { kind: "restore", category: archived });
});

test("an active category wins over an archived alias", () => {
  const active = category({ id: "cat-active", name: "Alimentação", normalizedName: "alimentacao" });
  const archived = category({ id: "cat-archived", name: "Food", archivedAt: "2026-06-01T00:00:00.000Z" });
  const plans = planImportedCategories([{ name: "Groceries", type: "expense" }], [archived, active]);
  assert.deepEqual(plans.get(importedCategoryPlanKey("Groceries", "expense")), { kind: "existing", category: active });
});

test("uncategorized names never become category rows", () => {
  const plans = planImportedCategories(
    [
      { name: "Sem categoria", type: "expense" },
      { name: "Uncategorized", type: "expense" },
      { name: "  ", type: "income" },
    ],
    [],
  );
  for (const plan of plans.values()) assert.deepEqual(plan, { kind: "uncategorized" });
});

test("unknown custom categories get a neutral icon and color", () => {
  const plans = planImportedCategories([{ name: "Padel", type: "expense" }], []);
  assert.deepEqual(plans.get(importedCategoryPlanKey("Padel", "expense")), {
    kind: "create",
    input: { name: "Padel", type: "expense", iconKey: "tag", colorToken: "blue-500" },
  });
});

test("linked write carries the category id and snapshot name/color", () => {
  assert.deepEqual(linkedCategoryWrite(category()), {
    kind: "linked",
    categoryId: "cat-1",
    legacyName: "Food",
    legacyColor: "#F59E0B",
  });
});

import { planLegacyCategoryRepair } from "../../src/components/transactions/import-planning.ts";
import type { Transaction } from "../../src/components/transactions/transaction-model.ts";

function legacyTransaction(name: string, overrides: Partial<Transaction> = {}): Transaction {
  sequence += 1;
  return {
    id: `legacy-${sequence}`,
    description: "Imported row",
    payment: "Not specified",
    date: "10 Sep 2026",
    dateISO: "2026-09-10",
    origin: "Imported",
    type: "expense",
    amount: 10,
    category: name,
    categoryColor: "#64707D",
    classification: {
      kind: "legacy",
      categoryId: null,
      categoryNameSnapshot: name,
      categoryColorSnapshot: "#64707D",
      normalizedCategorySnapshot: name.trim().toLowerCase(),
    },
    ...overrides,
  };
}

test("legacy repair groups rows by category name and type with exact stored snapshots", () => {
  const rows = [
    legacyTransaction("Food"),
    legacyTransaction("food"),
    legacyTransaction("Alimentação"),
    legacyTransaction("Income", { type: "income" }),
    legacyTransaction("Sem categoria"),
    legacyTransaction("Food", {
      classification: {
        kind: "linked", categoryId: "cat-1", categoryNameSnapshot: "Food",
        categoryColorSnapshot: "#F59E0B", normalizedCategorySnapshot: "food",
      },
    }),
  ];
  const repair = planLegacyCategoryRepair(rows, []);
  assert.equal(repair.totalCount, 4);
  const food = repair.groups.find((group) => group.name === "Food");
  assert.equal(food?.count, 2);
  assert.deepEqual(food?.normalizedSnapshots, ["food"]);
  // Food and Alimentação share one creation plan through the alias table.
  const alimentacao = repair.groups.find((group) => group.name === "Alimentação");
  assert.deepEqual(alimentacao?.normalizedSnapshots, ["alimentação"]);
  assert.equal(alimentacao?.plan, food?.plan);
  assert.equal(repair.groups.find((group) => group.name === "Income")?.plan.kind, "create");
});

test("legacy repair reuses existing categories and skips uncategorized rows", () => {
  const alimentacao = category({ id: "cat-pt", name: "Alimentação", normalizedName: "alimentacao" });
  const repair = planLegacyCategoryRepair(
    [legacyTransaction("Food"), legacyTransaction("Uncategorized"), legacyTransaction("Sem categoria")],
    [alimentacao],
  );
  assert.equal(repair.totalCount, 1);
  assert.deepEqual(repair.groups[0].plan, { kind: "existing", category: alimentacao });
});

test("legacy repair is empty when everything is already linked", () => {
  const repair = planLegacyCategoryRepair([], [category()]);
  assert.deepEqual(repair, { groups: [], totalCount: 0 });
});
