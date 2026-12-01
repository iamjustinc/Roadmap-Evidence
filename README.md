# Roadmap Evidence

**A Salesforce-backed workbench that helps a product manager decide which enterprise feature deserves roadmap discovery, using evidence from closed-lost deals.**

> **Status: local portfolio demo.** It runs on your machine against a Salesforce Developer Edition org through the Salesforce CLI. All Accounts and Opportunities are **fictional seed data** (prefix `H360 Roadmap Demo v2 - `: 30 accounts, 100 closed-lost opportunities). The discovery draft is a deterministic template, not an AI model. There's no hosted version.

## Who it's for

A B2B product manager preparing a quarterly roadmap review, with Sales Ops supplying deal context and engineering using the resulting brief to scope discovery. The demo question: **should we investigate SAML SSO, audit log export or bulk provisioning next, and what evidence would change that decision?**

## The problem

Closed-lost reasons like "Competitor selected" hide the real story, and adding up every feature mention into a dollar total lets one vocal account or one big deal dominate. Roadmap Evidence separates **confirmed blockers** from **mentions**, counts distinct accounts and opportunities instead of raw mentions, and always shows the evidence behind a number.

## What you can do

- **Rank feature themes** from the last 90 days of tagged closed-lost opportunities by distinct accounts, then opportunities. Value sorting is available as a separately labeled option. Each theme shows associated deal value and evidence coverage (numerator and denominator).
- **Switch between "all mentions" and "confirmed blockers"**, and watch the list and totals update together.
- **Open any deal** in a keyboard-accessible drawer: recorded loss reason, debrief, the exact evidence excerpt, evidence level, amount and a direct Salesforce link.
- **Run a scenario** that removes a key account to see whether a theme's ranking still holds.
- **Draft a discovery plan** (research question, decision criterion, scope, cited opportunities) and, after review, **save it to Salesforce** as a `Discovery_Plan__c` record. The save is verified by reading the record back and is protected against duplicate submissions.
- **See data freshness:** the source, date scope and last successful read are always shown, and a stale result is clearly labeled if a refresh fails.

## How it works

| Layer | What it does |
| --- | --- |
| `app/client/public` | Vanilla ES-module front end (no framework or build step): dashboard, shortlist, table, plan views, evidence drawer and scenario controls |
| `app/server` | Express server bound to `127.0.0.1:4000`. It serves the client and a JSON API (`/api/dashboard`, `/api/opportunities`, …) |
| `app/server/src/aggregate` | Deterministic theme aggregation, scenario math and brief/draft templates |
| `app/server/src/salesforce` | Fixed-SOQL reads via `sf data query` and plan writes via a single REST composite call (`sf api request rest`), invoked with argument arrays, never shell strings |
| `force-app/` | `Discovery_Plan__c` custom object (8 fields) and the `Discovery_Plan_Access` permission set |
| `scripts/apex/` | Idempotent seed scripts for the fictional cohort |

The server never reads, stores or logs credentials; the Salesforce CLI holds the session. A hosted version would need server-side OAuth and per-user access enforcement instead.

## Tech stack

TypeScript · Node.js · Express · vanilla JavaScript (ES modules) · Salesforce Platform (custom object, permission set, Apex seed scripts) · Salesforce CLI · Salesforce DX

## Run it locally

Requires Node.js 20+ and the Salesforce CLI authenticated to an org (the default alias is `h360-lab`; override with `SF_TARGET_ORG`). Full steps are in [docs/RUNBOOK.md](docs/RUNBOOK.md).

```bash
# once: seed fictional data, deploy the object and permission set
sf apex run --target-org h360-lab --file scripts/apex/seed-roadmap-evidence-v2.apex
sf project deploy start --source-dir force-app/main/default/objects/Discovery_Plan__c --target-org h360-lab
sf project deploy start --source-dir force-app/main/default/permissionsets --target-org h360-lab
sf org assign permset --name Discovery_Plan_Access --target-org h360-lab

# run
cd app/server
npm install
npm run dev        # http://127.0.0.1:4000
```

## What's mocked or unfinished

- **Fictional data only.** Evidence labels (theme and blocker or mention) are fixed editorial tags in the seeded Opportunity descriptions, not inferred from real notes.
- **No AI.** The discovery draft and brief are templates. AI-suggested classifications are a P1 item in the PRD and are not built.
- **Local only.** It depends on a CLI-authenticated org; there's no OAuth, multi-user access control or deployment.
- **Side-by-side theme comparison** (PRD P1) is not built.
- No automated test files yet (a Vitest config is present).

## Docs

- [docs/PRD.md](docs/PRD.md): product requirements, evidence policy and metrics
- [docs/RUNBOOK.md](docs/RUNBOOK.md): setup, data disclosure, and how Salesforce is reached
