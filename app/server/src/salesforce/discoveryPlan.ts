// Narrowly-scoped write path: approved discovery plans only, on the
// Discovery_Plan__c object (deployed via force-app/main/default/objects).
// Mutation is kept separate from drafting (see aggregate/brief.ts) per the
// product spec. Every write is followed by a fresh read-back by Id, and the
// read-back fields are compared against what the PM approved before the
// caller reports "verified".
import { API_VERSION, sfRest } from "./restSession.js";

export interface DiscoveryPlanInput {
  requestId: string;
  name: string;
  feature: string;
  scope: string;
  researchQuestion: string;
  decisionCriterion: string;
  scenarioSnapshot: unknown;
  sourceOpportunityIds: string[];
}

export interface DiscoveryPlanRecord {
  id: string;
  name: string;
  feature: string;
  scope: string;
  researchQuestion: string;
  decisionCriterion: string;
  scenarioSnapshot: unknown;
  sourceOpportunityIds: string[];
  requestId: string;
  status: string;
}

interface QueryResult<T> {
  totalSize: number;
  records: T[];
}

interface RawDiscoveryPlan {
  Id: string;
  Name: string;
  Feature__c: string;
  Scope__c: string;
  Research_Question__c: string;
  Decision_Criterion__c: string;
  Scenario_Snapshot__c: string;
  Source_Opportunity_Ids__c: string;
  Request_Id__c: string;
  Status__c: string;
}

const SELECT_FIELDS =
  "Id, Name, Feature__c, Scope__c, Research_Question__c, Decision_Criterion__c, " +
  "Scenario_Snapshot__c, Source_Opportunity_Ids__c, Request_Id__c, Status__c";

function toDomain(raw: RawDiscoveryPlan): DiscoveryPlanRecord {
  return {
    id: raw.Id,
    name: raw.Name,
    feature: raw.Feature__c,
    scope: raw.Scope__c,
    researchQuestion: raw.Research_Question__c,
    decisionCriterion: raw.Decision_Criterion__c,
    scenarioSnapshot: JSON.parse(raw.Scenario_Snapshot__c),
    sourceOpportunityIds: JSON.parse(raw.Source_Opportunity_Ids__c),
    requestId: raw.Request_Id__c,
    status: raw.Status__c
  };
}

function escapeSoqlLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findByRequestId(requestId: string): Promise<DiscoveryPlanRecord | null> {
  const q = `SELECT ${SELECT_FIELDS} FROM Discovery_Plan__c WHERE Request_Id__c = '${escapeSoqlLiteral(requestId)}' LIMIT 1`;
  const result = await sfRest<QueryResult<RawDiscoveryPlan>>(`/query?q=${encodeURIComponent(q)}`);
  const first = result.records[0];
  if (result.totalSize === 0 || !first) return null;
  return toDomain(first);
}

export type ApproveOutcome =
  | { status: "verified"; plan: DiscoveryPlanRecord; wasExisting: boolean }
  | { status: "unverified"; plan: DiscoveryPlanRecord; mismatches: string[] };

function diffMismatches(input: DiscoveryPlanInput, readBack: DiscoveryPlanRecord): string[] {
  const mismatches: string[] = [];
  if (readBack.feature !== input.feature) mismatches.push("feature");
  if (readBack.researchQuestion !== input.researchQuestion) mismatches.push("researchQuestion");
  if (readBack.decisionCriterion !== input.decisionCriterion) mismatches.push("decisionCriterion");
  if (readBack.scope !== input.scope) mismatches.push("scope");
  if (JSON.stringify(readBack.sourceOpportunityIds) !== JSON.stringify(input.sourceOpportunityIds)) {
    mismatches.push("sourceOpportunityIds");
  }
  return mismatches;
}

interface CompositeResult {
  compositeResponse: Array<{ referenceId: string; httpStatusCode: number; body: unknown }>;
}

function outcomeFor(input: DiscoveryPlanInput, readBack: DiscoveryPlanRecord, wasExisting: boolean): ApproveOutcome {
  const mismatches = diffMismatches(input, readBack);
  return mismatches.length > 0 ? { status: "unverified", plan: readBack, mismatches } : { status: "verified", plan: readBack, wasExisting };
}

// Each CLI round trip costs several seconds, so the normal path is a single
// composite request: insert, then GET the new record by Id (allOrNone=false,
// so the insert commits before the read). Request_Id__c is unique, so a
// duplicate submission fails the insert instead of creating a second row;
// only then do we look the existing record up.
export async function approveDiscoveryPlan(input: DiscoveryPlanInput): Promise<ApproveOutcome> {
  let result: CompositeResult;
  try {
    result = await sfRest<CompositeResult>("/composite", {
      method: "POST",
      body: {
        allOrNone: false,
        compositeRequest: [
          {
            method: "POST",
            url: `/services/data/${API_VERSION}/sobjects/Discovery_Plan__c`,
            referenceId: "newPlan",
            body: {
              Name: input.name,
              Feature__c: input.feature,
              Scope__c: input.scope,
              Research_Question__c: input.researchQuestion,
              Decision_Criterion__c: input.decisionCriterion,
              Scenario_Snapshot__c: JSON.stringify(input.scenarioSnapshot),
              Source_Opportunity_Ids__c: JSON.stringify(input.sourceOpportunityIds),
              Request_Id__c: input.requestId,
              Status__c: "Approved"
            }
          },
          {
            method: "GET",
            url: `/services/data/${API_VERSION}/sobjects/Discovery_Plan__c/@{newPlan.id}?fields=${encodeURIComponent(SELECT_FIELDS)}`,
            referenceId: "readBack"
          }
        ]
      }
    });
  } catch (err) {
    // Ambiguous outcome: the write may or may not have landed. Look the
    // request up rather than retrying the insert.
    const maybeWritten = await findByRequestId(input.requestId);
    if (!maybeWritten) throw err;
    return outcomeFor(input, maybeWritten, false);
  }

  const [insert, readBack] = result.compositeResponse;
  if (insert && insert.httpStatusCode === 201 && readBack && readBack.httpStatusCode === 200) {
    return outcomeFor(input, toDomain(readBack.body as RawDiscoveryPlan), false);
  }

  const errors = Array.isArray(insert?.body) ? (insert.body as Array<{ errorCode?: string; message?: string }>) : [];
  const existing = await findByRequestId(input.requestId);
  if (existing) {
    return outcomeFor(input, existing, errors.some((e) => e.errorCode === "DUPLICATE_VALUE"));
  }
  throw new Error(`Discovery plan insert failed: ${errors.map((e) => e.message ?? e.errorCode).join("; ") || "no record was created"}`);
}
