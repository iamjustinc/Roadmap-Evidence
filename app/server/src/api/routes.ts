import { randomUUID } from "node:crypto";
import { Router } from "express";
import { getDashboardData, getKnownRecords, ConnectionError } from "../dataService.js";
import { buildDashboardSummary, buildScenario } from "../aggregate/themes.js";
import { buildDraft } from "../aggregate/brief.js";
import { approveDiscoveryPlan } from "../salesforce/discoveryPlan.js";
import { THEMES } from "../domain/types.js";
import type { FilterMode, Theme } from "../domain/types.js";

type SortMode = "default" | "value";

export const router = Router();

function parseMode(value: unknown): FilterMode {
  return value === "confirmed-blockers" ? "confirmed-blockers" : "all-mentions";
}

function parseSort(value: unknown): SortMode {
  return value === "value" ? "value" : "default";
}

function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

function handleDataError(err: unknown, res: import("express").Response): void {
  if (err instanceof ConnectionError) {
    res.status(502).json({ error: "connection-error", message: err.message });
    return;
  }
  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ error: "unexpected", message: "Unexpected server error." });
}

router.get("/dashboard", async (req, res) => {
  try {
    const data = await getDashboardData();
    const mode = parseMode(req.query.mode);
    const sort = parseSort(req.query.sort);
    res.json(buildDashboardSummary(data.records, data.fetchedAt, data.isStale, data.source, mode, sort));
  } catch (err) {
    handleDataError(err, res);
  }
});

router.get("/opportunities", async (_req, res) => {
  try {
    const data = await getDashboardData();
    res.json({ fetchedAt: data.fetchedAt, isStale: data.isStale, records: data.records });
  } catch (err) {
    handleDataError(err, res);
  }
});

router.get("/opportunities/:id", async (req, res) => {
  try {
    const data = await getDashboardData();
    const record = data.records.find((r) => r.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: "not-found" });
      return;
    }
    res.json(record);
  } catch (err) {
    handleDataError(err, res);
  }
});

router.get("/accounts", async (_req, res) => {
  try {
    const data = await getDashboardData();
    const seen = new Map<string, string>();
    for (const r of data.records) seen.set(r.accountId, r.accountName);
    res.json([...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
  } catch (err) {
    handleDataError(err, res);
  }
});

router.get("/scenario", async (req, res) => {
  const excludedAccountId = req.query.excludeAccountId;
  if (typeof excludedAccountId !== "string" || excludedAccountId.length === 0) {
    res.status(400).json({ error: "missing-excludeAccountId" });
    return;
  }
  try {
    const data = await getDashboardData();
    const mode = parseMode(req.query.mode);
    res.json(buildScenario(data.records, mode, excludedAccountId));
  } catch (err) {
    handleDataError(err, res);
  }
});

router.get("/discovery-plan/draft", async (req, res) => {
  const feature = req.query.feature;
  if (!isTheme(feature)) {
    res.status(400).json({ error: "invalid-feature" });
    return;
  }
  try {
    const data = await getDashboardData();
    const mode = parseMode(req.query.mode);
    const excludeAccountId = typeof req.query.excludeAccountId === "string" ? req.query.excludeAccountId : null;
    res.json({ draft: buildDraft(data.records, feature, mode, excludeAccountId), isStale: data.isStale });
  } catch (err) {
    handleDataError(err, res);
  }
});

interface ApproveBody {
  requestId?: unknown;
  name?: unknown;
  feature?: unknown;
  scope?: unknown;
  researchQuestion?: unknown;
  decisionCriterion?: unknown;
  scenarioSnapshot?: unknown;
  sourceOpportunityIds?: unknown;
}

router.post("/discovery-plan/approve", async (req, res) => {
  const body = req.body as ApproveBody;
  const requestId = typeof body.requestId === "string" && body.requestId.length > 0 ? body.requestId : randomUUID();

  if (
    typeof body.name !== "string" ||
    !isTheme(body.feature) ||
    typeof body.scope !== "string" ||
    typeof body.researchQuestion !== "string" ||
    typeof body.decisionCriterion !== "string" ||
    !Array.isArray(body.sourceOpportunityIds) ||
    !body.sourceOpportunityIds.every((id) => typeof id === "string") ||
    body.scenarioSnapshot === undefined
  ) {
    res.status(400).json({ error: "invalid-payload" });
    return;
  }

  try {
    const known = new Set((await getKnownRecords()).map((r) => r.id));
    if (body.sourceOpportunityIds.length === 0 || !body.sourceOpportunityIds.every((id) => known.has(id as string))) {
      res.status(400).json({ error: "unknown-source", message: "Cited sources must be opportunities from the fetched cohort." });
      return;
    }
    const outcome = await approveDiscoveryPlan({
      requestId,
      name: body.name,
      feature: body.feature,
      scope: body.scope,
      researchQuestion: body.researchQuestion,
      decisionCriterion: body.decisionCriterion,
      scenarioSnapshot: body.scenarioSnapshot,
      sourceOpportunityIds: body.sourceOpportunityIds as string[]
    });
    res.json(outcome);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(502).json({ error: "write-failed", message: "Could not save or verify the discovery plan in Salesforce." });
  }
});
