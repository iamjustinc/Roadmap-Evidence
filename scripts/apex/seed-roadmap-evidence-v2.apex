// Roadmap Evidence v2 seed PLAN. NOT YET APPROVED FOR EXECUTION.
// Purely additive: a new prefix ("H360 Roadmap Demo v2 - ") and 30 new
// accounts, so the entire v1 cohort (prefix "H360 Roadmap Demo v1 - ",
// 10 accounts / 20 opportunities) is left completely untouched. Idempotent,
// deterministic (no randomness) — same structure/behavior as the v1 script.
String prefix = 'H360 Roadmap Demo v2 - ';
String closedLostStage = 'Closed Lost';
List<OpportunityStage> eligibleStages = [
    SELECT Id FROM OpportunityStage
    WHERE MasterLabel = :closedLostStage AND IsActive = true
    AND IsClosed = true AND IsWon = false
];
System.assert(!eligibleStages.isEmpty(), 'Select an active closed-lost stage first.');

// 30 fictional accounts, grouped loosely into three segments (enterprise,
// mid-market, public sector) so segment-level comparisons are meaningful.
List<String> fixtureAccounts = new List<String>{
    'Northfield Analytics', 'Vantage Rail', 'Ambercroft Health', 'Solenne Robotics', 'Pathwright Logistics',
    'Cobalt Harbor Finance', 'Greymoor Utilities', 'Thistlewood Retail', 'Kestrel Peak Insurance', 'Varro Dynamics',
    'Millbank Telecom', 'Saltmere Energy', 'Bridgefield Manufacturing', 'Larkspur Media', 'Oakbridge Capital',
    'Cindermoor Logistics', 'Haverton Civic Systems', 'Wrenfield County Services', 'Ashcombe Transit Authority', 'Pellhaven Schools',
    'Nettlewick Biotech', 'Quarrymoor Mining', 'Fenwick Aerospace', 'Ironlatch Security', 'Stonebrook Agritech',
    'Mossgate Publishing', 'Harrowgate Hospitality', 'Driftmere Shipping', 'Corvallen Pharmaceuticals', 'Wyndale Credit Union'
};

// Eight feature gaps: the three from v1 (so trend lines connect) plus five new ones.
// Q1 = first 90-day window (older), Q2 = most recent 90-day window.
List<List<String>> fixtures = new List<List<String>>{
    // --- SAML SSO (carried over from v1) ---
    new List<String>{'Northfield Analytics', 'Platform consolidation', '610000', 'Competitor selected', 'SAML SSO', 'Confirmed', 'Q2', 'Security required SAML SSO before go-live. The incumbent vendor already supported it, so the deal moved there.'},
    new List<String>{'Vantage Rail', 'Signal ops rollout', '275000', 'Product gap', 'SAML SSO', 'Confirmed', 'Q2', 'IT would not approve the purchase without SAML SSO; it is a hard requirement in their security policy.'},
    new List<String>{'Cobalt Harbor Finance', 'Trading desk refresh', '340000', 'Product gap', 'SAML SSO', 'Confirmed', 'Q1', 'Compliance blocked the rollout because SAML SSO was not available at the time of review.'},
    new List<String>{'Greymoor Utilities', 'Field crew app', '68000', 'Budget cut', 'SAML SSO', 'Mention', 'Q1', 'SAML SSO was discussed as a nice-to-have. The capital budget for the project was cut before a decision was made.'},
    new List<String>{'Thistlewood Retail', 'Store ops pilot', '41000', 'Timing', 'SAML SSO', 'Mention', 'Q2', 'SSO came up in a technical call. The buyer paused the whole evaluation for a fiscal-year freeze.'},

    // --- Audit log export (carried over from v1) ---
    new List<String>{'Ambercroft Health', 'Clinical records platform', '520000', 'Security review', 'Audit log export', 'Confirmed', 'Q2', 'Security review failed because the platform could not export audit logs to their SIEM for HIPAA evidence.'},
    new List<String>{'Kestrel Peak Insurance', 'Claims system replacement', '398000', 'Product gap', 'Audit log export', 'Confirmed', 'Q2', 'The buyer confirmed audit log export was the one open item blocking procurement sign-off.'},
    new List<String>{'Ironlatch Security', 'SOC tooling consolidation', '210000', 'Competitor selected', 'Audit log export', 'Confirmed', 'Q1', 'They chose a competitor specifically because it already supported structured audit log export.'},
    new List<String>{'Corvallen Pharmaceuticals', 'Batch records system', '175000', 'Security review', 'Audit log export', 'Confirmed', 'Q1', 'Quality assurance could not sign off without exportable audit trails for FDA evidence requests.'},
    new List<String>{'Driftmere Shipping', 'Fleet compliance tracker', '58000', 'Timing', 'Audit log export', 'Mention', 'Q2', 'Audit export was raised in discovery. The project lost its executive sponsor before a decision.'},

    // --- Bulk provisioning (carried over from v1) ---
    new List<String>{'Bridgefield Manufacturing', 'Plant-wide rollout', '245000', 'Product gap', 'Bulk provisioning', 'Confirmed', 'Q2', 'The admin team needed bulk provisioning for a 400-person go-live and the manual flow could not meet the date.'},
    new List<String>{'Saltmere Energy', 'Field office onboarding', '132000', 'Product gap', 'Bulk provisioning', 'Confirmed', 'Q1', 'Without CSV-based bulk provisioning, onboarding would have taken weeks longer than the buyer’s window allowed.'},
    new List<String>{'Oakbridge Capital', 'Advisor desktop refresh', '46000', 'Budget cut', 'Bulk provisioning', 'Mention', 'Q2', 'Bulk provisioning was requested for the advisor rollout. Finance pulled the budget before contracting.'},
    new List<String>{'Larkspur Media', 'Newsroom migration', '39000', 'No decision', 'Bulk provisioning', 'Mention', 'Q1', 'The admin liked bulk provisioning for the newsroom move. The project stalled with no clear owner.'},

    // --- SCIM provisioning (new) ---
    new List<String>{'Quarrymoor Mining', 'Identity platform refresh', '287000', 'Product gap', 'SCIM provisioning', 'Confirmed', 'Q2', 'IT required SCIM-based deprovisioning to meet their offboarding SLA; manual deprovisioning was a dealbreaker.'},
    new List<String>{'Fenwick Aerospace', 'Contractor access overhaul', '198000', 'Security review', 'SCIM provisioning', 'Confirmed', 'Q2', 'Security flagged the lack of automated SCIM deprovisioning as a material risk and blocked procurement.'},
    new List<String>{'Stonebrook Agritech', 'Seasonal workforce tooling', '54000', 'Timing', 'SCIM provisioning', 'Mention', 'Q1', 'SCIM was discussed for seasonal worker onboarding. The pilot window closed before legal finished redlines.'},
    new List<String>{'Mossgate Publishing', 'Contributor portal', '33000', 'Competitor selected', 'SCIM provisioning', 'Mention', 'Q2', 'SCIM came up once in a demo. They picked a competitor mainly on price, not on this feature.'},

    // --- Data residency (new) ---
    new List<String>{'Haverton Civic Systems', 'Resident services platform', '410000', 'Security review', 'Data residency', 'Confirmed', 'Q1', 'Legal required data to stay within the country; without a regional data residency option, procurement could not proceed.'},
    new List<String>{'Wrenfield County Services', 'Case management system', '265000', 'Product gap', 'Data residency', 'Confirmed', 'Q2', 'The county’s data governance policy mandated in-region storage, which the platform could not yet offer.'},
    new List<String>{'Ashcombe Transit Authority', 'Fare system backend', '150000', 'Security review', 'Data residency', 'Confirmed', 'Q1', 'Public-sector data residency rules blocked the deal; the data center footprint did not meet the requirement.'},
    new List<String>{'Pellhaven Schools', 'Student records pilot', '29000', 'Budget cut', 'Data residency', 'Mention', 'Q2', 'Residency requirements were raised during review. The district’s technology budget was cut mid-cycle.'},

    // --- Custom roles (new) ---
    new List<String>{'Nettlewick Biotech', 'Lab operations suite', '231000', 'Product gap', 'Custom roles', 'Confirmed', 'Q1', 'Lab compliance required custom, least-privilege roles per function; only coarse default roles were available.'},
    new List<String>{'Harrowgate Hospitality', 'Property management rollout', '96000', 'Product gap', 'Custom roles', 'Confirmed', 'Q2', 'Franchise locations each needed distinct permission sets; the platform only offered fixed role templates.'},
    new List<String>{'Wyndale Credit Union', 'Member services platform', '88000', 'Competitor selected', 'Custom roles', 'Mention', 'Q1', 'Custom roles were mentioned as a gap. The final decision came down to an existing vendor relationship.'},

    // --- API rate limits (new) ---
    new List<String>{'Varro Dynamics', 'Telemetry ingestion pipeline', '302000', 'Product gap', 'API rate limits', 'Confirmed', 'Q2', 'Their ingestion volume exceeded the published API rate limits with no raise-request path, which blocked the integration.'},
    new List<String>{'Millbank Telecom', 'Network ops integration', '176000', 'Product gap', 'API rate limits', 'Confirmed', 'Q1', 'The integration needed sustained throughput above the standard tier; no enterprise rate-limit option existed.'},
    new List<String>{'Cindermoor Logistics', 'Dispatch automation', '61000', 'Timing', 'API rate limits', 'Mention', 'Q2', 'Rate limits were flagged by their engineers. The automation project was deprioritized for the quarter.'},

    // --- Mobile offline mode (new) ---
    new List<String>{'Pathwright Logistics', 'Driver handheld rollout', '184000', 'Product gap', 'Mobile offline mode', 'Confirmed', 'Q1', 'Drivers work in low-connectivity areas; without offline mode, the handheld app was unusable on half their routes.'},
    new List<String>{'Solenne Robotics', 'Field technician app', '112000', 'Product gap', 'Mobile offline mode', 'Confirmed', 'Q2', 'Technicians need full offline capture in signal-dead facilities; sync-only mode did not meet the requirement.'},
    new List<String>{'Corvallen Pharmaceuticals', 'Site audit companion', '45000', 'No decision', 'Mobile offline mode', 'Mention', 'Q1', 'Offline mode was discussed for site audits. The buying committee never reconvened after reorg.'},

    // --- Contradictory evidence: same theme, opposite outcome signals ---
    new List<String>{'Bridgefield Manufacturing', 'Secondary plant rollout', '71000', 'Product gap', 'Bulk provisioning', 'Mention', 'Q2', 'Bulk provisioning was used successfully in a side-by-side trial here, but the deal still closed lost over price — note does not support a blocker claim.'},
    new List<String>{'Haverton Civic Systems', 'Parks department pilot', '22000', 'No decision', 'Data residency', 'Mention', 'Q1', 'This deployment was approved despite residency being out of region; the loss was an unrelated staffing freeze, not a data residency objection.'},

    // --- Losses unrelated to product (reason + note both product-silent) ---
    new List<String>{'Thistlewood Retail', 'POS refresh', '58000', 'Budget cut', 'None', 'Unknown', 'Q1', 'The regional budget was frozen company-wide before the deal could be finalized.'},
    new List<String>{'Oakbridge Capital', 'Reporting dashboard', '34000', 'Timing', 'None', 'Unknown', 'Q2', 'The buyer’s fiscal year ended and the initiative was not renewed in the new budget cycle.'},
    new List<String>{'Greymoor Utilities', 'Asset tracking pilot', '27000', 'No decision', 'None', 'Unknown', 'Q1', ''},
    new List<String>{'Larkspur Media', 'Ad sales tool', '19000', 'Competitor selected', 'None', 'Unknown', 'Q2', 'Chose an existing vendor relationship; no feature gap was recorded.'},
    new List<String>{'Wyndale Credit Union', 'Teller workstation refresh', '41000', 'Budget cut', 'None', 'Unknown', 'Q1', 'Capital spending was paused org-wide for the quarter.'}
    // ... additional filler rows generated below to reach ~100 total.
};

// Deterministic filler: cycles through accounts/themes/reasons in a fixed
// order (no randomness) to round the dataset out to roughly 100 opportunities
// and ensure every one of the 30 accounts appears at least twice.
List<String> themeCycle = new List<String>{
    'SAML SSO', 'Audit log export', 'Bulk provisioning', 'SCIM provisioning',
    'Data residency', 'Custom roles', 'API rate limits', 'Mobile offline mode', 'None'
};
List<String> reasonCycle = new List<String>{'Budget cut', 'Timing', 'No decision', 'Competitor selected', 'Product gap'};
List<String> quarterCycle = new List<String>{'Q1', 'Q2'};
Integer fillerCount = 100 - fixtures.size();
for (Integer i = 0; i < fillerCount; i++) {
    String account = fixtureAccounts[Math.mod(i * 7, fixtureAccounts.size())];
    String theme = themeCycle[Math.mod(i * 3, themeCycle.size())];
    String reason = reasonCycle[Math.mod(i * 5, reasonCycle.size())];
    String quarter = quarterCycle[Math.mod(i, quarterCycle.size())];
    Integer amount = 18000 + Math.mod(i * 4133, 95000);
    String evidence = theme == 'None' ? 'Unknown' : (Math.mod(i, 3) == 0 ? 'Confirmed' : 'Mention');
    String note = theme == 'None'
        ? 'No feature requirement was recorded for this loss.'
        : evidence == 'Confirmed'
            ? ('The buyer explicitly cited ' + theme + ' as the reason the deal did not close.')
            : (theme + ' was mentioned in passing during evaluation.');
    fixtures.add(new List<String>{
        account, 'Filler opportunity ' + String.valueOf(i + 1), String.valueOf(amount),
        reason, theme, evidence, quarter, note
    });
}

Set<String> accountNames = new Set<String>();
for (String fixtureAccount : fixtureAccounts) {
    accountNames.add(prefix + fixtureAccount);
}
Map<String, Id> accountIds = new Map<String, Id>();
for (Account account : [SELECT Id, Name FROM Account WHERE Name IN :accountNames]) {
    System.assert(!accountIds.containsKey(account.Name), 'Duplicate demo account: ' + account.Name);
    accountIds.put(account.Name, account.Id);
}
List<Account> missingAccounts = new List<Account>();
for (String accountName : accountNames) {
    if (!accountIds.containsKey(accountName)) {
        missingAccounts.add(new Account(Name = accountName));
    }
}
if (!missingAccounts.isEmpty()) {
    insert missingAccounts;
    for (Account a : missingAccounts) accountIds.put(a.Name, a.Id);
}

Set<String> opportunityNames = new Set<String>();
Integer sequence = 0;
for (List<String> fixture : fixtures) {
    sequence++;
    opportunityNames.add(prefix + String.valueOf(sequence) + ' - ' + fixture[1]);
}
Map<String, Id> accountByOpportunityName = new Map<String, Id>();
for (Opportunity existing : [SELECT Name, AccountId FROM Opportunity WHERE Name IN :opportunityNames]) {
    accountByOpportunityName.put(existing.Name, existing.AccountId);
}

List<Opportunity> missingOpportunities = new List<Opportunity>();
sequence = 0;
for (List<String> fixture : fixtures) {
    sequence++;
    String opportunityName = prefix + String.valueOf(sequence) + ' - ' + fixture[1];
    if (accountByOpportunityName.containsKey(opportunityName)) continue;
    Id accountId = accountIds.get(prefix + fixture[0]);
    String description = 'RoadmapFixture=v2\nRecordedReason=' + fixture[3]
        + '\nReviewedTheme=' + fixture[4] + '\nReviewedEvidence=' + fixture[5]
        + '\nPeriod=' + fixture[6] + '\n\n' + fixture[7];
    // Q1 = 150-240 days ago, Q2 = 10-140 days ago (two distinct 90-day-scale windows).
    Integer daysAgo = fixture[6] == 'Q1' ? (150 + Math.mod(sequence * 3, 90)) : (10 + Math.mod(sequence * 3, 130));
    missingOpportunities.add(new Opportunity(
        Name = opportunityName,
        AccountId = accountId,
        StageName = closedLostStage,
        CloseDate = Date.today().addDays(-daysAgo),
        Amount = Decimal.valueOf(fixture[2]),
        Description = description
    ));
}
if (!missingOpportunities.isEmpty()) {
    insert missingOpportunities;
}

System.debug('Accounts inserted: ' + missingAccounts.size() + ' (of ' + fixtureAccounts.size() + ' total v2 accounts)');
System.debug('Opportunities inserted: ' + missingOpportunities.size() + ' (of ' + fixtures.size() + ' total fixtures)');
