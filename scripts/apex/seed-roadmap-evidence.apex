// Roadmap Evidence v1. Execute against the intended Developer Edition org.
// Use a single run at a time. Existing seed records are preserved.
String prefix = 'H360 Roadmap Demo v1 - ';
String closedLostStage = 'Closed Lost';
List<OpportunityStage> eligibleStages = [
    SELECT Id FROM OpportunityStage
    WHERE MasterLabel = :closedLostStage AND IsActive = true
    AND IsClosed = true AND IsWon = false
];
System.assert(!eligibleStages.isEmpty(), 'Select an active closed-lost stage first.');
List<String> fixtureAccounts = new List<String>{
    'Alderpath Systems',
    'Brindle Harbor',
    'Cairnwell Labs',
    'Dovetail Meridian',
    'Emberwick Grid',
    'Fernbridge Works',
    'Glimmerfield Data',
    'Holloway Orbit',
    'Ironvale Signal',
    'Juniper Crest Ops'
};
List<List<String>> fixtures = new List<List<String>>{
    new List<String>{'Alderpath Systems', 'Enterprise rollout', '480000', 'Competitor selected', 'SAML SSO', 'Confirmed', 'Security rejected the purchase because we could not support SAML SSO. Procurement awarded the contract to a vendor that met that requirement.'},
    new List<String>{'Alderpath Systems', 'Operations division rollout', '310000', 'Product gap', 'SAML SSO', 'Confirmed', 'The division declined to proceed without SAML SSO. It uses the same identity policy as the parent company.'},
    new List<String>{'Brindle Harbor', 'Workspace migration', '145000', 'Budget cut', 'SAML SSO', 'Mention', 'IT asked about SAML SSO in the second call. The CFO froze all migration spending and confirmed that budget was the reason the deal closed.'},
    new List<String>{'Cairnwell Labs', 'Regional pilot', '88000', 'No decision', 'SAML SSO', 'Mention', 'SAML SSO came up in a discovery checklist. The sponsor left and the pilot lost its owner.'},
    new List<String>{'Dovetail Meridian', 'Data operations rollout', '165000', 'Security review', 'Audit log export', 'Confirmed', 'Security blocked the purchase because admins could not export audit logs to their evidence store.'},
    new List<String>{'Emberwick Grid', 'Control center expansion', '142000', 'Product gap', 'Audit log export', 'Confirmed', 'The buyer confirmed that missing audit log export stopped procurement approval. A manual screenshot process did not meet its policy.'},
    new List<String>{'Fernbridge Works', 'Compliance team onboarding', '96000', 'Competitor selected', 'Audit log export', 'Confirmed', 'The security lead said they chose the other vendor because it supported audit log export to their SIEM.'},
    new List<String>{'Glimmerfield Data', 'Multi-region controls', '122000', 'Security review', 'Audit log export', 'Confirmed', 'Risk signed off on the platform except for audit log export. The sponsor said that missing requirement ended the purchase.'},
    new List<String>{'Holloway Orbit', 'Managed services rollout', '75000', 'Timing', 'Audit log export', 'Mention', 'The PM asked whether audit log export was on the roadmap. The team moved the project into next fiscal year during a reorganization.'},
    new List<String>{'Ironvale Signal', 'Partner provisioning', '105000', 'Product gap', 'Bulk provisioning', 'Confirmed', 'The buyer cancelled the rollout because the team could not provision partner users in bulk before its onboarding deadline.'},
    new List<String>{'Juniper Crest Ops', 'Field office migration', '81000', 'No decision', 'Bulk provisioning', 'Mention', 'The admin wanted bulk provisioning to reduce setup work. The steering committee deferred the migration.'},
    new List<String>{'Cairnwell Labs', 'Customer operations pilot', '60000', 'Competitor selected', 'Bulk provisioning', 'Mention', 'Bulk provisioning was requested as a nice-to-have. The rep could not confirm why the customer chose the competitor.'},
    new List<String>{'Emberwick Grid', 'New site rollout', '54000', 'Budget cut', 'Bulk provisioning', 'Mention', 'A bulk user import would have helped the admin. Finance paused the site opening and pulled its software budget.'},
    new List<String>{'Fernbridge Works', 'Team access refresh', '46000', 'Timing', 'Bulk provisioning', 'Mention', 'The admin asked about bulk provisioning but agreed manual invites were fine for the pilot. Their staffing window closed.'},
    new List<String>{'Glimmerfield Data', 'Partner workspace', '52000', 'No decision', 'Bulk provisioning', 'Mention', 'The technical evaluator liked bulk provisioning. The account team never got feedback from the final approver.'},
    new List<String>{'Dovetail Meridian', 'Workspace replacement', '71000', 'Competitor selected', 'None', 'Unknown', 'Selected another vendor. No decision criteria were shared with the account team.'},
    new List<String>{'Ironvale Signal', 'Service desk pilot', '', 'No decision', 'None', 'Unknown', ''},
    new List<String>{'Juniper Crest Ops', 'Back-office upgrade', '38000', 'Budget cut', 'None', 'Unknown', ''},
    new List<String>{'Holloway Orbit', 'Administrative console', '51000', 'Budget cut', 'None', 'Unknown', 'Project budget was removed from the operating plan. The rep did not record any product feedback.'},
    new List<String>{'Brindle Harbor', 'Shared workspace renewal', '43000', 'Timing', 'None', 'Unknown', 'Customer moved off the buying calendar. No feature requirements were discussed.'}
};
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
    for (Account account : missingAccounts) {
        accountIds.put(account.Name, account.Id);
    }
}

Set<String> opportunityNames = new Set<String>();
Integer sequence = 0;
for (List<String> fixture : fixtures) {
    sequence++;
    opportunityNames.add(prefix + String.valueOf(sequence) + ' - ' + fixture[1]);
}
Map<String, Id> accountByOpportunityName = new Map<String, Id>();
for (Opportunity existing : [
    SELECT Name, AccountId FROM Opportunity WHERE Name IN :opportunityNames
]) {
    System.assert(!accountByOpportunityName.containsKey(existing.Name),
        'Duplicate demo opportunity: ' + existing.Name);
    accountByOpportunityName.put(existing.Name, existing.AccountId);
}

List<Opportunity> missingOpportunities = new List<Opportunity>();
sequence = 0;
for (List<String> fixture : fixtures) {
    sequence++;
    String opportunityName = prefix + String.valueOf(sequence) + ' - ' + fixture[1];
    Id accountId = accountIds.get(prefix + fixture[0]);
    if (accountByOpportunityName.containsKey(opportunityName)) {
        System.assertEquals(accountId, accountByOpportunityName.get(opportunityName),
            'Existing demo opportunity is linked to an unexpected account: ' + opportunityName);
        continue;
    }
    String description = 'RoadmapFixture=v1\nRecordedReason=' + fixture[3]
        + '\nReviewedTheme=' + fixture[4] + '\nReviewedEvidence=' + fixture[5]
        + '\n\n' + fixture[6];
    Decimal amount = String.isBlank(fixture[2]) ? null : Decimal.valueOf(fixture[2]);
    missingOpportunities.add(new Opportunity(
        Name = opportunityName,
        AccountId = accountId,
        StageName = closedLostStage,
        CloseDate = Date.today().addDays(-sequence * 4),
        Amount = amount,
        Description = description
    ));
}
if (!missingOpportunities.isEmpty()) {
    insert missingOpportunities;
}
System.debug('Accounts inserted: ' + missingAccounts.size()
    + '. Opportunities inserted: ' + missingOpportunities.size() + '.');
