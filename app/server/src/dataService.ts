// Orchestrates adapter -> domain mapping -> in-memory stale-cache fallback.
// Single-process, in-memory cache is sufficient for this local demo server;
// a hosted product would replace this with per-user, persisted state.
import { fetchDemoOpportunities, fetchInstanceUrl, SalesforceAdapterError } from "./salesforce/adapter.js";
import { mapRecordToEvidenceOpportunity } from "./domain/mapRecord.js";
import type { EvidenceOpportunity, FetchResult } from "./domain/types.js";

let lastSuccess: { records: EvidenceOpportunity[]; fetchedAt: string } | null = null;
let inFlight: Promise<FetchResult> | null = null;

export class ConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConnectionError";
  }
}

async function fetchFresh(): Promise<FetchResult> {
  try {
    const [rawRecords, instanceUrl] = await Promise.all([fetchDemoOpportunities(), fetchInstanceUrl()]);
    const records = rawRecords.map((r) => mapRecordToEvidenceOpportunity(r, instanceUrl));
    const fetchedAt = new Date().toISOString();
    lastSuccess = { records, fetchedAt };
    return { records, fetchedAt, isStale: false, source: "live" };
  } catch (err) {
    if (lastSuccess) {
      return { records: lastSuccess.records, fetchedAt: lastSuccess.fetchedAt, isStale: true, source: "stale-cache" };
    }
    const message = err instanceof SalesforceAdapterError ? err.message : "Could not reach Salesforce.";
    throw new ConnectionError(message);
  }
}

// Every scenario/draft/approve request reads the same cohort; re-running the
// CLI query (~10s) per interaction makes scenario feedback unusable. Serve a
// recent successful fetch for a short window. `fetchedAt` stays the true
// read time, so the UI never presents cached data as newer than it is.
const FRESH_MS = Number(process.env.COHORT_FRESH_MS ?? 5 * 60_000);

// Cited sources only need to be records the PM could have seen, so any
// successful read qualifies; fall back to a fetch only if there is none yet.
export async function getKnownRecords(): Promise<EvidenceOpportunity[]> {
  if (lastSuccess) return lastSuccess.records;
  return (await getDashboardData()).records;
}

export async function getDashboardData(): Promise<FetchResult> {
  if (lastSuccess && Date.now() - Date.parse(lastSuccess.fetchedAt) < FRESH_MS) {
    return { records: lastSuccess.records, fetchedAt: lastSuccess.fetchedAt, isStale: false, source: "live" };
  }
  if (inFlight) return inFlight;
  inFlight = fetchFresh().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
