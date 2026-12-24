import type { Category, CategoryCreateInput } from "../../lib/domain/category.ts";
import type { ImportedTransactionDraft } from "./csv-import.ts";
import type { Transaction, TransactionCategoryWrite, TransactionType } from "./transaction-model.ts";

/**
 * Pure planning helpers for statement import.
 *
 * Two trust rules live here:
 * 1. Duplicates are counted, not just detected. If the account already has
 *    one "coffee €3.50" on a day and the statement has two, only one row is
 *    a duplicate — the second is a legitimate repeat purchase.
 * 2. Imported category names resolve to real categories: an exact
 *    name+type match first, then a unique known alias (Food = Alimentação),
 *    otherwise a new category is planned for creation exactly once.
 *    "Sem categoria"/"Uncategorized" never becomes a category row.
 */

export function normalizeImportText(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

type SignatureSource = Pick<Transaction, "dateISO" | "description" | "type" | "amount"> | ImportedTransactionDraft;

export function importSignature(item: SignatureSource) {
  if (!item.dateISO || !item.description.trim() || !item.type || item.amount === null || item.amount <= 0) return null;
  return `${item.dateISO}|${normalizeImportText(item.description)}|${item.type}|${item.amount.toFixed(2)}`;
}

/**
 * Returns the ids of drafts that are duplicates of transactions already in
 * the account, respecting multiplicity on both sides. Drafts with errors do
 * not consume an existing occurrence, so fixing an invalid row later can
 * still match it against history.
 */
export function findDuplicateDraftIds(
  existingTransactions: readonly Pick<Transaction, "dateISO" | "description" | "type" | "amount">[],
  drafts: readonly ImportedTransactionDraft[],
) {
  const remaining = new Map<string, number>();
  for (const transaction of existingTransactions) {
    const signature = importSignature(transaction);
    if (signature) remaining.set(signature, (remaining.get(signature) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const draft of drafts) {
    if (draft.errors.length > 0) continue;
    const signature = importSignature(draft);
    if (!signature) continue;
    const count = remaining.get(signature) ?? 0;
    if (count > 0) {
      duplicates.add(draft.id);
      remaining.set(signature, count - 1);
    }
  }
  return duplicates;
}

const UNCATEGORIZED_NAMES = new Set([
  "sem categoria",
  "uncategorized",
  "uncategorised",
  "sin categoria",
  "ohne kategorie",
  "sans categorie",
  "geen categorie",
  "senza categoria",
  "other",
  "outros",
  "otros",
  "sonstiges",
  "autres",
  "overig",
  "altro",
]);

type CategoryMeta = { iconKey: string; colorToken: string; color: string };

const CATEGORY_META: Record<string, CategoryMeta> = {
  food: { iconKey: "cart", colorToken: "amber-500", color: "#F59E0B" },
  transport: { iconKey: "transport", colorToken: "teal-500", color: "#14B8A6" },
  bills: { iconKey: "subscription", colorToken: "violet-500", color: "#8B5CF6" },
  housing: { iconKey: "home", colorToken: "blue-500", color: "#3B82F6" },
  health: { iconKey: "health", colorToken: "rose-500", color: "#F43F5E" },
  leisure: { iconKey: "leisure", colorToken: "violet-500", color: "#A855F7" },
  shopping: { iconKey: "shopping", colorToken: "rose-500", color: "#EC4899" },
  income: { iconKey: "wallet", colorToken: "green-500", color: "#22C55E" },
};

const DEFAULT_META: CategoryMeta = { iconKey: "tag", colorToken: "blue-500", color: "#3B82F6" };

const COLOR_TOKEN_VALUES: Record<string, string> = {
  "blue-500": "#3B82F6",
  "green-500": "#22C55E",
  "amber-500": "#F59E0B",
  "violet-500": "#8B5CF6",
  "teal-500": "#14B8A6",
  "rose-500": "#F43F5E",
  "slate-400": "#9CA6B2",
};

/** Known equivalent names per canonical category, already normalized. */
const CATEGORY_ALIASES: Record<string, string[]> = {
  food: ["food", "alimentacao", "supermercado", "groceries", "alimentacion", "lebensmittel", "alimentation", "boodschappen", "alimentari"],
  transport: ["transport", "transporte", "transportation", "verkehr", "vervoer", "trasporti"],
  bills: ["bills", "contas", "assinaturas", "subscriptions", "utilities", "facturas", "suscripciones", "rechnungen", "abonnements", "factures", "rekeningen", "bollette", "abbonamenti"],
  housing: ["housing", "moradia", "aluguel", "rent", "vivienda", "alquiler", "wohnen", "miete", "logement", "loyer", "wonen", "huur", "casa", "affitto"],
  health: ["health", "saude", "salud", "gesundheit", "sante", "gezondheid", "salute"],
  leisure: ["leisure", "lazer", "ocio", "freizeit", "loisirs", "vrije tijd", "tempo libero"],
  shopping: ["shopping", "compras", "einkaufen", "achats", "winkelen", "acquisti"],
  income: ["income", "renda", "salario", "salary", "ingresos", "sueldo", "einkommen", "gehalt", "revenus", "salaire", "inkomen", "salaris", "entrate", "stipendio"],
};

const CANONICAL_BY_ALIAS = new Map<string, string>(
  Object.entries(CATEGORY_ALIASES).flatMap(([canonical, aliases]) => aliases.map((alias) => [alias, canonical] as const)),
);

export function isUncategorizedName(name: string) {
  return UNCATEGORIZED_NAMES.has(normalizeImportText(name));
}

function canonicalCategoryKey(name: string) {
  return CANONICAL_BY_ALIAS.get(normalizeImportText(name)) ?? null;
}

export type ImportedCategoryPlan =
  | { kind: "existing"; category: Category }
  | { kind: "restore"; category: Category }
  | { kind: "create"; input: Omit<CategoryCreateInput, "id" | "userId"> }
  | { kind: "uncategorized" };

export type ImportedCategoryRequest = { name: string; type: TransactionType };

function planKey(request: ImportedCategoryRequest) {
  return `${request.type}|${normalizeImportText(request.name)}`;
}

/**
 * Plans how each distinct imported category name+type resolves against the
 * user's categories (archived matches are planned for restore, since the
 * database uniqueness rule would reject recreating them). The returned map is keyed by
 * `importedCategoryPlanKey(name, type)` and contains at most one "create"
 * entry per missing category, no matter how many rows use it.
 */
export function planImportedCategories(
  requests: readonly ImportedCategoryRequest[],
  categories: readonly Category[],
) {
  const plans = new Map<string, ImportedCategoryPlan>();
  const plannedCreates = new Map<string, ImportedCategoryPlan>();

  for (const request of requests) {
    const key = planKey(request);
    if (plans.has(key)) continue;
    const name = request.name.trim();

    if (!name || isUncategorizedName(name)) {
      plans.set(key, { kind: "uncategorized" });
      continue;
    }

    const normalized = normalizeImportText(name);
    const sameType = categories.filter((category) => category.type === request.type);
    const active = sameType.filter((category) => category.archivedAt === null);
    const archived = sameType.filter((category) => category.archivedAt !== null);

    const exact = active.find((category) => normalizeImportText(category.name) === normalized);
    if (exact) {
      plans.set(key, { kind: "existing", category: exact });
      continue;
    }
    const exactArchived = archived.find((category) => normalizeImportText(category.name) === normalized);
    if (exactArchived) {
      plans.set(key, { kind: "restore", category: exactArchived });
      continue;
    }

    const canonical = canonicalCategoryKey(name);
    if (canonical) {
      const aliasMatches = active.filter((category) => canonicalCategoryKey(category.name) === canonical);
      // Only merge through an alias when it is unambiguous: if the user
      // keeps both "Food" and "Alimentação", their taxonomy wins.
      if (aliasMatches.length === 1) {
        plans.set(key, { kind: "existing", category: aliasMatches[0] });
        continue;
      }
      if (aliasMatches.length === 0) {
        const archivedAliasMatches = archived.filter((category) => canonicalCategoryKey(category.name) === canonical);
        if (archivedAliasMatches.length === 1) {
          plans.set(key, { kind: "restore", category: archivedAliasMatches[0] });
          continue;
        }
      }
      const alreadyPlanned = plannedCreates.get(`${request.type}|${canonical}`);
      if (alreadyPlanned) {
        plans.set(key, alreadyPlanned);
        continue;
      }
    }

    const meta = (canonical ? CATEGORY_META[canonical] : undefined) ?? DEFAULT_META;
    const plan: ImportedCategoryPlan = {
      kind: "create",
      input: { name, type: request.type, iconKey: meta.iconKey, colorToken: meta.colorToken },
    };
    if (canonical) plannedCreates.set(`${request.type}|${canonical}`, plan);
    plans.set(key, plan);
  }

  return plans;
}

export function importedCategoryPlanKey(name: string, type: TransactionType) {
  return planKey({ name, type });
}

/** Legacy snapshot color for a category entity, from its color token. */
export function categorySnapshotColor(category: Pick<Category, "colorToken">) {
  return COLOR_TOKEN_VALUES[category.colorToken] ?? "#9CA6B2";
}

export function linkedCategoryWrite(category: Category): TransactionCategoryWrite {
  return {
    kind: "linked",
    categoryId: category.id,
    legacyName: category.name,
    legacyColor: categorySnapshotColor(category),
  };
}

export type LegacyCategoryRepairGroup = {
  type: TransactionType;
  /** Snapshot name as stored on the legacy rows (first seen spelling). */
  name: string;
  /**
   * Exact `normalized_category_snapshot` values stored in the database.
   * The database normalization keeps accents, unlike normalizeImportText,
   * so bulk updates must match these values verbatim.
   */
  normalizedSnapshots: string[];
  count: number;
  plan: ImportedCategoryPlan;
};

export type LegacyCategoryRepairPlan = {
  groups: LegacyCategoryRepairGroup[];
  totalCount: number;
};

/**
 * Plans the one-time repair that links legacy transactions (category name
 * stored as text, no category_id) to real categories, reusing the same
 * exact/alias/create/restore resolution as statement import. Rows whose
 * snapshot means "uncategorized" are left alone: the database trigger
 * intentionally preserves legacy snapshots, so they cannot be cleared by
 * an update, and they already display as uncategorized.
 */
export function planLegacyCategoryRepair(
  transactions: readonly Transaction[],
  categories: readonly Category[],
): LegacyCategoryRepairPlan {
  const grouped = new Map<string, { type: TransactionType; name: string; normalizedSnapshots: Set<string>; count: number }>();
  for (const transaction of transactions) {
    if (transaction.classification.kind !== "legacy") continue;
    const snapshotName = transaction.classification.categoryNameSnapshot;
    if (!snapshotName.trim() || isUncategorizedName(snapshotName)) continue;
    const key = `${transaction.type}|${normalizeImportText(snapshotName)}`;
    const group = grouped.get(key) ?? {
      type: transaction.type,
      name: snapshotName.trim(),
      normalizedSnapshots: new Set<string>(),
      count: 0,
    };
    group.normalizedSnapshots.add(transaction.classification.normalizedCategorySnapshot);
    group.count += 1;
    grouped.set(key, group);
  }

  const requests = [...grouped.values()].map((group) => ({ name: group.name, type: group.type }));
  const plans = planImportedCategories(requests, categories);
  const groups = [...grouped.values()].map((group) => ({
    type: group.type,
    name: group.name,
    normalizedSnapshots: [...group.normalizedSnapshots],
    count: group.count,
    plan: plans.get(importedCategoryPlanKey(group.name, group.type)) ?? { kind: "uncategorized" as const },
  }));
  return { groups, totalCount: groups.reduce((sum, group) => sum + group.count, 0) };
}
