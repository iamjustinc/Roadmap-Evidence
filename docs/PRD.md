# Roadmap Evidence
## Product requirements document

**Product** · A Salesforce-backed workbench for deciding which enterprise feature deserves roadmap discovery based on evidence from closed-lost opportunities.

**Primary user** · A B2B product manager preparing a quarterly roadmap review. Sales Ops supplies deal context. Engineering uses the evidence brief to scope discovery.

**Decision** · Which of SAML SSO, audit log export, and bulk provisioning should the PM investigate next, and what evidence would change that decision?

## Problem and outcome

A closed-lost reason such as “Competitor selected” captures the outcome in a few words. The debrief may explain why the competitor won, or it may reveal that a requested feature had little bearing on the outcome. Combining every mention into a dollar total can give one vocal account or one large deal disproportionate influence.

The PM should be able to move from a ranked theme to the exact evidence, explain why the ranking changes under a stricter evidence filter, and share a short brief with the next discovery action.

## First release

| Priority | Requirement | Acceptance |
| --- | --- | --- |
| P0 | Review themes across the last 90 days of tagged closed-lost opportunities | Show distinct opportunities, distinct accounts, associated opportunity value, and evidence coverage. Show source, date scope, and last successful fetch. |
| P0 | Compare all mentions with confirmed blockers | Filters update the list and totals together. Default ranking is distinct accounts in the selected mode, then distinct opportunities, then theme name. Offer a separately labeled value sort. |
| P0 | Inspect the underlying deal | A keyboard-accessible drawer shows the recorded sales reason, debrief, exact evidence excerpt, evidence level, opportunity amount, and a direct Salesforce link. |
| P0 | Copy a roadmap brief | Include the selected theme, filter scope, evidence counts, up to three linked examples, counterevidence or missing evidence, and a proposed discovery question. Build this from verified records using a template. |
| P0 | Handle incomplete data | Distinguish missing notes, insufficient evidence, a successful empty response, and a connection error. Preserve an explicitly labeled stale result if refresh fails and a previous result exists. |
| P1 | Compare two themes side by side | Keep date and evidence scope visible, with counts and contradictory examples for both themes. |
| P1 | Suggest classifications for PM review | Return a proposed theme, evidence level, and exact quote. Validate the quote against the source note and require review before it affects confirmed counts. |

## Evidence policy and metrics

- **Confirmed blocker** · The debrief explicitly attributes a failed requirement or withdrawal to this gap and states that it affected the buying decision.
- **Mention** · A feature came up, but the notes omit its role or establish that another factor drove the outcome.
- **Unknown** · Notes are missing or too vague to support a theme. Preserve the recorded loss reason even when evidence is unavailable.
- A theme is counted at most once per Opportunity ID. Count accounts by Account ID. Distinct theme rows can overlap once multi-theme support is added. Deduplicate global totals across rows and never sum currencies without a conversion policy.
- Associated opportunity value sums recorded amounts within the current scope. Show missing amount coverage and use the org’s currency for a single-currency demo. The measure represents deal exposure, with no estimate of recoverable revenue.
- Evidence coverage is opportunities with a usable debrief divided by all opportunities in scope. Display the numerator and denominator.
- For v1, use fixed editorial labels for the seed records and validate evidence against the current source text. Do not infer a blocker from keyword presence. If a source note changes and no longer supports its annotation, show it as unverified until reviewed.

## Data and architecture

Use the connected Developer Edition org, alias `h360-lab`, as the source of truth. It is shared with another project. The seed creates tagged Accounts and Opportunities using standard fields. The Description contains a source note and a small, versioned header for recorded reason, reviewed theme, and evidence level. Treat the header as a demo fixture format. Keep domain types separate so a future implementation can read organization-specific fields or notes.

The dashboard has a browser client, a server-side Salesforce data adapter, and a deterministic aggregation layer. For a local portfolio demo, use the existing Salesforce CLI authorization through an explicitly scoped, server-only adapter, with a fixed SOQL query and argument-array process invocation. Bind to loopback. Return only sanitized domain records and errors to the browser. For a hosted product, replace this adapter with a server-side OAuth integration and user-level access enforcement. Keep credentials out of source, browser responses, and logs.

Show Headless 360 in the demo through the already-connected Claude Code client. Have it independently read the seeded opportunities and check the decision using a supported in-session read-only operation. If the org’s tool catalog lacks an appropriate query operation, report the limitation and keep the dashboard’s live Salesforce CLI path explicit. A standalone dashboard and Claude’s MCP session have separate runtime connections.

No Drive, SharePoint, production orgs, write-back, external enrichment, or LLM dependency in the first release.

## Demo and release checks

1. Open the app on all mentions. SAML SSO leads by associated value.
2. Switch to confirmed blockers and sort by distinct accounts. Audit log export leads with four separate accounts. Two large confirmed SSO deals come from one account.
3. Open an SSO opportunity where the debrief says budget drove the decision. Then open an audit log opportunity and quote the explicit security blocker.
4. Copy the brief recommending discovery for audit log export. The proposed next step is to validate required export format, delivery cadence, and evidence retention with two accounts.
5. Refresh from Salesforce and confirm the dashboard’s count and record links. Exercise the missing-note and connection-error states.
6. Check that no browser response contains access tokens and that every demo record is scoped to the seed prefix. Test filtering, deduplication, ties, excerpt validation, and empty results. Include one disclosure that the org contains fictional sales records.

**Success target** · In a five-minute usability test, a PM can identify the most independently corroborated blocker, cite two linked opportunities, and explain why the highest-dollar theme can differ. Treat this as a target until tested.
