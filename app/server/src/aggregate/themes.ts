import { THEMES, type DashboardSummary, type EvidenceOpportunity, type FilterMode, type ScenarioResult, type Theme, type ThemeRow } from "../domain/types.js";

function levelsForMode(mode: FilterMode): Set<string> {
  return mode === "confirmed-blockers" ? new Set(["Confirmed"]) : new Set(["Confirmed", "Mention"]);
}

function buildRows(records: EvidenceOpportunity[], mode: FilterMode, excludeAccountId: string | null): ThemeRow[] {
  const levels = levelsForMode(mode);
  const rows: ThemeRow[] = THEMES.map((theme) => ({ theme, distinctAccounts: 0, distinctOpportunities: 0, value: 0, missingAmountCount: 0 }));
  const rowByTheme = new Map(rows.map((r) => [r.theme, r]));
  const accountsByTheme = new Map<Theme, Set<string>>();

  for (const record of records) {
    if (record.theme === "None") continue;
    if (!levels.has(record.evidenceLevel)) continue;

    const row = rowByTheme.get(record.theme);
    if (!row) continue;

    // Associated opportunity value always reflects the full cohort, even
    // under a what-if exclusion - only the account/opportunity counts below
    // are scenario-sensitive. See product spec: "Keep the associated dollar
    // amount explicitly full-cohort."
    if (record.amount == null) {
      row.missingAmountCount += 1;
    } else {
      row.value += record.amount;
    }

    if (excludeAccountId && record.accountId === excludeAccountId) continue;

    row.distinctOpportunities += 1;
    let accounts = accountsByTheme.get(record.theme);
    if (!accounts) {
      accounts = new Set();
      accountsByTheme.set(record.theme, accounts);
    }
    accounts.add(record.accountId);
  }

  for (const row of rows) {
    row.distinctAccounts = accountsByTheme.get(row.theme)?.size ?? 0;
  }

  return rows.sort((a, b) => {
    if (a.distinctAccounts !== b.distinctAccounts) return b.distinctAccounts - a.distinctAccounts;
    if (a.distinctOpportunities !== b.distinctOpportunities) return b.distinctOpportunities - a.distinctOpportunities;
    return a.theme.localeCompare(b.theme);
  });
}

function sortByValue(rows: ThemeRow[]): ThemeRow[] {
  return [...rows].sort((a, b) => b.value - a.value || a.theme.localeCompare(b.theme));
}

export function buildDashboardSummary(
  records: EvidenceOpportunity[],
  fetchedAt: string,
  isStale: boolean,
  source: "live" | "stale-cache",
  mode: FilterMode,
  sort: "default" | "value"
): DashboardSummary {
  const rows = buildRows(records, mode, null);
  const withUsableDebrief = records.filter((r) => !r.missingNote).length;
  return {
    mode,
    fetchedAt,
    isStale,
    source,
    totalOpportunities: records.length,
    evidenceCoverage: { withUsableDebrief, total: records.length },
    rows: sort === "value" ? sortByValue(rows) : rows
  };
}

export function buildScenario(records: EvidenceOpportunity[], mode: FilterMode, excludedAccountId: string): ScenarioResult {
  const excludedAccountName = records.find((r) => r.accountId === excludedAccountId)?.accountName ?? "Unknown account";
  const baseline = buildRows(records, mode, null);
  const scenario = buildRows(records, mode, excludedAccountId);

  const impactedThemes = new Set<Theme>();
  for (const record of records) {
    if (record.accountId === excludedAccountId && record.theme !== "None") {
      impactedThemes.add(record.theme);
    }
  }

  return {
    excludedAccountId,
    excludedAccountName,
    mode,
    baseline,
    scenario,
    impactedThemes: [...impactedThemes]
  };
}
