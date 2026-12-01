// Server-only Salesforce read adapter. Reuses the existing `sf` CLI
// authorization (no credentials stored, read, or logged by this process).
// The cohort query is fixed and scoped to the demo prefix and closed/lost
// status; the org alias and the query text are passed as separate argv
// entries to execFile (no shell, no string interpolation of request input).

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { RawOpportunityRecord } from "../domain/types.js";

const execFileAsync = promisify(execFile);

export const COHORT_PREFIX = "H360 Roadmap Demo v2 - ";
export const CLOSED_LOST_STAGE = "Closed Lost";

const TARGET_ORG = process.env.SF_TARGET_ORG ?? "h360-lab";
const CLI_TIMEOUT_MS = 20_000;

export class SalesforceAdapterError extends Error {
  readonly kind: "connection" | "cli-not-found" | "unexpected";
  constructor(message: string, kind: "connection" | "cli-not-found" | "unexpected" = "connection") {
    super(message);
    this.name = "SalesforceAdapterError";
    this.kind = kind;
  }
}

interface SfCliResult<T> {
  status: number;
  result: T;
}

async function runSfJson<T>(args: readonly string[]): Promise<SfCliResult<T>> {
  try {
    const { stdout } = await execFileAsync("sf", [...args, "--json"], {
      timeout: CLI_TIMEOUT_MS,
      maxBuffer: 10 * 1024 * 1024,
      // See restSession.ts: closing stdin avoids a hang if anything in the
      // CLI's launcher chain ever waits on input. (execFile's promisified
      // type omits `stdio`, but it's a real, honored option.)
      ...({ stdio: ["ignore", "pipe", "pipe"] } as object)
    });
    return JSON.parse(stdout) as SfCliResult<T>;
  } catch (err: unknown) {
    const nodeErr = err as NodeJS.ErrnoException & { stdout?: string };
    if (nodeErr.code === "ENOENT") {
      throw new SalesforceAdapterError("Salesforce CLI ('sf') was not found on PATH.", "cli-not-found");
    }
    if (typeof nodeErr.stdout === "string" && nodeErr.stdout.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(nodeErr.stdout) as { message?: string };
        throw new SalesforceAdapterError(parsed.message ?? "Salesforce CLI call failed.");
      } catch {
        // fall through to generic error below
      }
    }
    throw new SalesforceAdapterError(`Salesforce CLI call failed or timed out: ${nodeErr.message ?? String(err)}`);
  }
}

function buildCohortQuery(): string {
  return (
    "SELECT Id, Name, Amount, CloseDate, StageName, AccountId, Account.Name, Description " +
    "FROM Opportunity " +
    `WHERE StageName = '${CLOSED_LOST_STAGE}' AND Name LIKE '${COHORT_PREFIX}%' ` +
    "ORDER BY CreatedDate ASC"
  );
}

export async function fetchDemoOpportunities(): Promise<RawOpportunityRecord[]> {
  const response = await runSfJson<{ records: RawOpportunityRecord[] }>([
    "data",
    "query",
    "--target-org",
    TARGET_ORG,
    "--query",
    buildCohortQuery()
  ]);
  if (response.status !== 0) {
    throw new SalesforceAdapterError("Salesforce query did not complete successfully.");
  }
  return response.result.records ?? [];
}

let cachedInstanceUrl: string | null = null;

export async function fetchInstanceUrl(): Promise<string | null> {
  if (cachedInstanceUrl) return cachedInstanceUrl;
  try {
    const response = await runSfJson<{ instanceUrl: string }>(["org", "display", "--target-org", TARGET_ORG]);
    cachedInstanceUrl = response.result.instanceUrl ?? null;
    return cachedInstanceUrl;
  } catch {
    return null;
  }
}
