// Deterministic discovery-plan draft. A Claude-drafted narrative (same shape,
// LLM-written rationale/question) can be layered on top of this later; this
// generator stays available as the fallback and is always what the response
// is labeled with today (no ANTHROPIC_API_KEY is configured for this backend
// yet - see Phase 0 checkpoint). Every cited source Id below is drawn only
// from the records actually fetched for this request.
import type { EvidenceOpportunity, FilterMode, Theme } from "../domain/types.js";
import { buildScenario } from "./themes.js";

export interface DiscoveryPlanDraft {
  feature: Theme;
  mode: FilterMode;
  provenance: "deterministic";
  researchQuestion: string;
  rationale: string;
  decisionCriterion: string;
  sources: Array<{ opportunityId: string; accountName: string; evidenceLevel: string; excerpt: string; excludedFromScenario: boolean }>;
  scope: string;
  baselineSnapshot: ReturnType<typeof buildScenario>["baseline"];
}

export function buildDraft(
  records: EvidenceOpportunity[],
  feature: Theme,
  mode: FilterMode,
  excludedAccountId: string | null
): DiscoveryPlanDraft {
  const levels = mode === "confirmed-blockers" ? new Set(["Confirmed"]) : new Set(["Confirmed", "Mention"]);
  const matching = records.filter((r) => r.theme === feature && levels.has(r.evidenceLevel));

  const sources = matching
    .slice(0, 3)
    .map((r) => ({
      opportunityId: r.id,
      accountName: r.accountName,
      evidenceLevel: r.evidenceLevel,
      excerpt: r.note || "(no debrief note recorded)",
      excludedFromScenario: excludedAccountId != null && r.accountId === excludedAccountId
    }));

  const confirmedAccounts = new Set(matching.filter((r) => r.evidenceLevel === "Confirmed").map((r) => r.accountId)).size;
  const totalValue = matching.reduce((sum, r) => sum + (r.amount ?? 0), 0);

  const baselineSnapshot = buildScenario(records, mode, excludedAccountId ?? "__none__").baseline;

  return {
    feature,
    mode,
    provenance: "deterministic",
    researchQuestion: `What would it take to close the "${feature}" gap, and would it change the outcome for the ${confirmedAccounts} account(s) where it was a confirmed blocker?`,
    rationale: `${feature} was a confirmed blocker in ${confirmedAccounts} distinct account(s) across ${matching.filter((r) => r.evidenceLevel === "Confirmed").length} closed-lost opportunities (associated value $${totalValue.toLocaleString()}), under the "${mode}" filter.`,
    decisionCriterion: `Discovery is worth scoping if at least two of the cited accounts confirm the gap is still unresolved and still decision-relevant today.`,
    sources,
    scope: mode,
    baselineSnapshot
  };
}
