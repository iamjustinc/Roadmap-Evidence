export const THEMES = [
  "SAML SSO",
  "Audit log export",
  "Bulk provisioning",
  "SCIM provisioning",
  "Data residency",
  "Custom roles",
  "API rate limits",
  "Mobile offline mode"
] as const;

export type Theme = (typeof THEMES)[number];

export type EvidenceLevel = "Confirmed" | "Mention" | "Unknown";

export type FilterMode = "all-mentions" | "confirmed-blockers";

export interface RawOpportunityRecord {
  Id: string;
  Name: string;
  Amount: number | null;
  CloseDate: string | null;
  StageName: string;
  AccountId: string;
  Account: { Id: string; Name: string } | null;
  Description: string | null;
}

export interface EvidenceOpportunity {
  id: string;
  name: string;
  accountId: string;
  accountName: string;
  amount: number | null;
  closeDate: string | null;
  recordedReason: string;
  theme: Theme | "None";
  evidenceLevel: EvidenceLevel;
  period: "Q1" | "Q2" | null;
  note: string;
  missingNote: boolean;
  sfLink: string | null;
}

export interface FetchResult {
  records: EvidenceOpportunity[];
  fetchedAt: string;
  isStale: boolean;
  source: "live" | "stale-cache";
}

export interface ThemeRow {
  theme: Theme;
  distinctAccounts: number;
  distinctOpportunities: number;
  value: number;
  missingAmountCount: number;
}

export interface DashboardSummary {
  mode: FilterMode;
  fetchedAt: string;
  isStale: boolean;
  source: "live" | "stale-cache";
  totalOpportunities: number;
  evidenceCoverage: { withUsableDebrief: number; total: number };
  rows: ThemeRow[];
}

export interface ScenarioResult {
  excludedAccountId: string;
  excludedAccountName: string;
  mode: FilterMode;
  baseline: ThemeRow[];
  scenario: ThemeRow[];
  impactedThemes: Theme[];
}
