// Write/read-back helper for the discovery-plan approval path. Earlier this
// fetched an access token via `sf org display` and called fetch() directly;
// in this environment `sf org ...` subcommands spawned from this long-running
// server process reliably hung indefinitely (reproduced repeatedly - a plain
// `sf data query` from the same process never did). `sf api request rest`
// does not hang the same way and lets the CLI handle auth itself, so this
// shells out to it instead, with the request body written to a scratch file
// (never interpolated into a shell string) to sidestep value-escaping issues
// entirely - safe for free text and JSON containing quotes/newlines.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const execFileAsync = promisify(execFile);
const TARGET_ORG = process.env.SF_TARGET_ORG ?? "h360-lab";
export const API_VERSION = "v68.0";

export class SalesforceRestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SalesforceRestError";
  }
}

interface CliEnvelope {
  status: number;
  result: { statusCode: number; body: unknown };
}

export async function sfRest<T>(path_: string, init?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown }): Promise<T> {
  const method = init?.method ?? "GET";
  const url = `/services/data/${API_VERSION}${path_}`;
  const args = ["api", "request", "rest", url, "-X", method, "--target-org", TARGET_ORG, "--json"];

  let bodyDir: string | null = null;
  if (init?.body !== undefined) {
    bodyDir = await mkdtemp(path.join(tmpdir(), "roadmap-evidence-body-"));
    const bodyPath = path.join(bodyDir, "body.json");
    await writeFile(bodyPath, JSON.stringify(init.body), "utf8");
    args.push("-b", `@${bodyPath}`);
  }

  try {
    const { stdout } = await execFileAsync("sf", args, {
      timeout: 20_000,
      maxBuffer: 10 * 1024 * 1024,
      // execFile's promisified type omits `stdio`, but it's a real, honored
      // option - see adapter.ts for why closing stdin matters here.
      ...({ stdio: ["ignore", "pipe", "pipe"] } as object)
    });
    const parsed = JSON.parse(stdout) as CliEnvelope;
    if (parsed.status !== 0) {
      throw new SalesforceRestError(`Salesforce REST ${method} ${path_} failed via CLI.`);
    }
    const { statusCode, body } = parsed.result;
    if (statusCode >= 400) {
      throw new SalesforceRestError(`Salesforce REST ${method} ${path_} returned ${statusCode}: ${JSON.stringify(body).slice(0, 500)}`);
    }
    return body as T;
  } finally {
    if (bodyDir) await rm(bodyDir, { recursive: true, force: true });
  }
}
