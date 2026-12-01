// Parses the fixture header embedded in Opportunity.Description by the seed
// scripts (scripts/apex/seed-roadmap-evidence-v2.apex):
//   RoadmapFixture=v2
//   RecordedReason=<reason>
//   ReviewedTheme=<theme|None>
//   ReviewedEvidence=<Confirmed|Mention|Unknown>
//   Period=<Q1|Q2>
//   <blank line>
//   <free-text debrief note, may be empty>
import { COHORT_PREFIX } from "../salesforce/adapter.js";
import { THEMES, type EvidenceLevel, type EvidenceOpportunity, type RawOpportunityRecord, type Theme } from "./types.js";

const THEME_SET = new Set<string>(THEMES);

function stripCohortPrefix(name: string): string {
  return name.startsWith(COHORT_PREFIX) ? name.slice(COHORT_PREFIX.length) : name;
}

function parseHeader(description: string | null): {
  recordedReason: string;
  theme: Theme | "None";
  evidenceLevel: EvidenceLevel;
  period: "Q1" | "Q2" | null;
  note: string;
} {
  const fallback = { recordedReason: "Unknown", theme: "None" as const, evidenceLevel: "Unknown" as const, period: null, note: "" };
  if (!description) return fallback;

  const blankLineIndex = description.indexOf("\n\n");
  const headerBlock = blankLineIndex === -1 ? description : description.slice(0, blankLineIndex);
  const note = blankLineIndex === -1 ? "" : description.slice(blankLineIndex + 2).trim();

  const fields: Record<string, string> = {};
  for (const line of headerBlock.split("\n")) {
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    fields[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }

  const rawTheme = fields.ReviewedTheme ?? "None";
  const theme: Theme | "None" = THEME_SET.has(rawTheme) ? (rawTheme as Theme) : "None";
  const rawEvidence = fields.ReviewedEvidence ?? "Unknown";
  const evidenceLevel: EvidenceLevel = rawEvidence === "Confirmed" || rawEvidence === "Mention" ? rawEvidence : "Unknown";
  const period = fields.Period === "Q1" || fields.Period === "Q2" ? fields.Period : null;

  return {
    recordedReason: fields.RecordedReason ?? "Unknown",
    theme,
    evidenceLevel,
    period,
    note
  };
}

export function mapRecordToEvidenceOpportunity(raw: RawOpportunityRecord, instanceUrl: string | null): EvidenceOpportunity {
  const parsed = parseHeader(raw.Description);
  return {
    id: raw.Id,
    name: stripCohortPrefix(raw.Name),
    accountId: raw.AccountId,
    accountName: raw.Account?.Name ? stripCohortPrefix(raw.Account.Name) : "Unknown account",
    amount: raw.Amount,
    closeDate: raw.CloseDate,
    recordedReason: parsed.recordedReason,
    theme: parsed.theme,
    evidenceLevel: parsed.evidenceLevel,
    period: parsed.period,
    note: parsed.note,
    missingNote: parsed.note.length === 0,
    sfLink: instanceUrl ? `${instanceUrl}/${raw.Id}` : null
  };
}
