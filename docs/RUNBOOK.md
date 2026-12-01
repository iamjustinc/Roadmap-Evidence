# Roadmap Evidence — Running it locally

## Prerequisites

- Node.js 20+ (built against Node 24)
- Salesforce CLI (`sf`) authenticated, with `h360-lab` as a valid org alias
  - Verify: `sf org display --target-org h360-lab`
- The demo cohort seeded (below) and the `Discovery_Plan__c` object deployed

## Fictional data disclosure

Every Account and Opportunity this app reads is seeded demo data created by
`scripts/apex/seed-roadmap-evidence-v2.apex`, named under the prefix
`H360 Roadmap Demo v2 - ` (100 closed-lost opportunities, 30 accounts, eight
features). No real customer data is used.

## 1. Seed and deploy (once)

```bash
sf apex run --target-org h360-lab --file scripts/apex/seed-roadmap-evidence-v2.apex
sf project deploy start --source-dir force-app/main/default/objects/Discovery_Plan__c --target-org h360-lab
sf project deploy start --source-dir force-app/main/default/permissionsets --target-org h360-lab
sf org assign permset --name Discovery_Plan_Access --target-org h360-lab
```

The permission set grants field-level security on the plan's long-text
fields; without it those fields are invisible to the API.

## 2. Run

```bash
cd app/server
npm install
npm run dev
```

Open `http://127.0.0.1:4000`. The server binds to loopback only and serves
the static client from `app/client/public` (no separate client build).
Override the org alias with `SF_TARGET_ORG=<alias> npm run dev`.

## How Salesforce is reached

| Path | Transport | Notes |
| --- | --- | --- |
| Cohort reads | `sf data query` via `execFile` | Fixed SOQL scoped to the v2 prefix and `Closed Lost`. Cached for 5 minutes (`COHORT_FRESH_MS`); the UI shows the true read time. |
| Approved plan save | One Salesforce REST composite request through `sf api request rest` | Inserts one `Discovery_Plan__c`, then GETs it by ID in the same call (`allOrNone: false`, so the insert commits first) and compares the approved fields. Returns `verified` only on a matching read-back. About 5–6 seconds. |
| Duplicate submissions | `Request_Id__c` (unique external ID) | The client derives the request ID from the reviewed fields. A repeat insert fails on the unique key, the server looks up the existing record, compares it, and returns it with `wasExisting: true`. If the composite call itself fails, the server looks the request up before reporting failure. |
| Source validation | Last successful cohort read | Cited opportunity IDs must come from the cohort; no new query is run for this check. |
| Discovery draft | Deterministic template | No AI model call. Labeled as such in the UI. |
| Headless 360 MCP | Claude Code session only | A live business-record read was demonstrated in-session. The running app does not call MCP. |

No credentials are read, stored, or logged by the server; the CLI holds the
session. For a hosted product, replace the CLI transport with a server-side
OAuth integration and user-level access enforcement.

## Client

`app/client/public` — vanilla ES modules, no framework or build step.

- `index.html` — shell, launch overlay, drawer, data-source popover.
- `js/api.js` — fetch wrappers over the server's normalized responses.
- `js/app.js` — state, routing (`#dashboard`, `#shortlist`, `#table`, `#plan`),
  evidence map, drawer, scenario, discovery workspace, launch sequence.
- `style.css` — tokens and all views, including reduced-motion rules.

The tower art is decorative (`aria-hidden`, `pointer-events: none`). Each
feature bay is a full-height `<button>` on top of it, so transforms and
animation never intercept clicks.
