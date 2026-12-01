// Thin wrappers over the server's normalized responses. Errors carry the
// server's message so the UI can say what went wrong.

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return body;
}

export function loadCohort() {
  return Promise.all([
    getJson("/api/dashboard?mode=confirmed-blockers&sort=default"),
    getJson("/api/dashboard?mode=all-mentions&sort=default"),
    getJson("/api/opportunities"),
    getJson("/api/accounts")
  ]).then(([confirmed, mentions, opps, accounts]) => ({ confirmed, mentions, opps, accounts }));
}

export function loadScenario(accountId) {
  const q = new URLSearchParams({ mode: "confirmed-blockers", excludeAccountId: accountId });
  return getJson(`/api/scenario?${q}`);
}

export function loadDraft(feature, excludeAccountId) {
  const q = new URLSearchParams({ feature, mode: "confirmed-blockers" });
  if (excludeAccountId) q.set("excludeAccountId", excludeAccountId);
  return getJson(`/api/discovery-plan/draft?${q}`);
}

export async function approvePlan(payload) {
  const res = await fetch("/api/discovery-plan/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.message || `Save failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return body;
}
